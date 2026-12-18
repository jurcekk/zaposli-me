import "server-only";
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Database, Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The crawler is a Python program (crawler/) that the app starts on this computer: `uv run crawler run`.
 * Each start is one crawl_runs row with source "run"; the crawler writes its current step there and adds
 * a row per job site and for careers pages. Its output goes to crawler/logs/last-run.log.
 */

export type Company = Database["public"]["Tables"]["companies"]["Row"];
export type CompanyStatus = Database["public"]["Enums"]["company_status"];
export type CrawlRun = Database["public"]["Tables"]["crawl_runs"]["Row"];

export const COMPANY_STATUSES = ["suggested", "approved", "excluded"] as const satisfies readonly CompanyStatus[];
export const JOB_SOURCES = ["helloworld", "infostud", "joberty", "jooble", "careers"] as const;
export const COMPANIES_PAGE_SIZE = 50;
/** Steps the crawler reports, in order (see crawler/src/crawler/__init__.py, _run). */
export const RUN_STEPS = ["start", "helloworld", "infostud", "joberty", "jooble", "careers", "process", "expire", "done"] as const;
export type RunStep = (typeof RUN_STEPS)[number];

const CRAWLER_DIR = path.resolve(process.env.CRAWLER_DIR ?? path.join(process.cwd(), "..", "..", "crawler"));
const LOG_FILE = path.join(CRAWLER_DIR, "logs", "last-run.log");
const RUN_SOURCE = "run";

export type RunStats = { step?: RunStep; pid?: number; target?: string } & Record<string, Json | undefined>;

export function runStats(run: Pick<CrawlRun, "stats">): RunStats {
  return run.stats && typeof run.stats === "object" && !Array.isArray(run.stats) ? (run.stats as RunStats) : {};
}

/** True while the process exists (EPERM: it exists but belongs to someone else). */
function isAlive(pid: number | undefined): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

export type CrawlerState = {
  run: CrawlRun | null;
  /** The process is still running */
  running: boolean;
  /** Per-source rows of the latest run */
  steps: CrawlRun[];
  log: string[];
};

export async function crawlerState(): Promise<CrawlerState> {
  const db = createAdminClient();
  const { data: run, error } = await db
    .from("crawl_runs")
    .select("*")
    .eq("source", RUN_SOURCE)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Failed to load crawler runs: ${error.message}`);
  if (!run) return { run: null, running: false, steps: [], log: [] };

  const { data: steps } = await db
    .from("crawl_runs")
    .select("*")
    .neq("source", RUN_SOURCE)
    .gte("started_at", run.started_at)
    .order("started_at");
  const running = run.status === "running" && isAlive(runStats(run).pid);
  return { run, running, steps: steps ?? [], log: readLogTail(40) };
}

function readLogTail(lines: number): string[] {
  if (!existsSync(LOG_FILE)) return [];
  return readFileSync(LOG_FILE, "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.includes("DependencyWarning") && !line.includes("warnings.warn"))
    .slice(-lines);
}

/** Closes runs whose process is gone (terminal closed, computer restarted). Only one run is ever active. */
async function closeAbandonedRuns(db: ReturnType<typeof createAdminClient>) {
  await db
    .from("crawl_runs")
    .update({ status: "error", error: "interrupted", finished_at: new Date().toISOString() })
    .eq("status", "running");
}

export type StartError = "running" | "no_uv" | "failed";

/** Starts `uv run crawler run` in the background. The crawler reads the desired position itself. */
export async function startCrawler(): Promise<{ error?: StartError }> {
  const db = createAdminClient();
  const state = await crawlerState();
  if (state.running) return { error: "running" };
  await closeAbandonedRuns(db);

  const { data: run, error } = await db
    .from("crawl_runs")
    .insert({ source: RUN_SOURCE, stats: { step: "start" } })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to create a crawler run: ${error.message}`);

  mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  const out = openSync(LOG_FILE, "w");
  try {
    const child = spawn("uv", ["run", "crawler", "run", "--run-id", run.id], {
      cwd: CRAWLER_DIR,
      // Its own process group, so it keeps running on its own and Stop can end uv and Python together
      detached: true,
      stdio: ["ignore", out, out],
      // The app's OpenAI key and models win over crawler/.env, so there is one place to change them
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", reject);
    });
    child.unref();
    await db.from("crawl_runs").update({ stats: { step: "start", pid: child.pid ?? null } }).eq("id", run.id);
    return {};
  } catch (spawnError) {
    const missing = (spawnError as NodeJS.ErrnoException).code === "ENOENT";
    await db
      .from("crawl_runs")
      .update({ status: "error", error: missing ? "uv not found" : String(spawnError), finished_at: new Date().toISOString() })
      .eq("id", run.id);
    return { error: missing ? "no_uv" : "failed" };
  } finally {
    closeSync(out);
  }
}

export async function stopCrawler(): Promise<void> {
  const { run, running } = await crawlerState();
  const pid = run ? runStats(run).pid : undefined;
  if (running && pid) {
    try {
      process.kill(-pid, "SIGTERM"); // the whole process group: uv and the Python process
    } catch {
      // already gone
    }
  }
  const db = createAdminClient();
  await db
    .from("crawl_runs")
    .update({ status: "error", error: "stopped", finished_at: new Date().toISOString() })
    .eq("status", "running");
}

export type CompanyFilters = { status: CompanyStatus; q?: string; page: number };

export function parseCompanyFilters(params: Record<string, string | string[] | undefined>): CompanyFilters {
  const get = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const status = COMPANY_STATUSES.find((s) => s === get("status")) ?? "approved";
  const page = Math.max(1, Number.parseInt(get("page") ?? "1", 10) || 1);
  return { status, q: get("q")?.slice(0, 80), page };
}

export type CompanyRow = Company & { jobs: { count: number }[] };

/** Companies are read with the service client (users can only read approved ones). */
export async function listCompanies(filters: CompanyFilters) {
  const supabase = createAdminClient();
  let query = supabase
    .from("companies")
    .select("*, jobs(count)", { count: "exact" })
    .eq("status", filters.status)
    .eq("jobs.is_active", true)
    .order("name");
  if (filters.q) query = query.ilike("name", `%${filters.q.replace(/[%_\\]/g, "\\$&")}%`);
  const from = (filters.page - 1) * COMPANIES_PAGE_SIZE;
  const { data, count, error } = await query.range(from, from + COMPANIES_PAGE_SIZE - 1);
  if (error) throw new Error(`Failed to load companies: ${error.message}`);
  return { companies: (data ?? []) as CompanyRow[], total: count ?? 0, counts: await companyCounts() };
}

export async function companyCounts(): Promise<Record<CompanyStatus, number>> {
  const supabase = createAdminClient();
  return Object.fromEntries(
    await Promise.all(
      COMPANY_STATUSES.map(async (status) => {
        const res = await supabase.from("companies").select("id", { count: "exact", head: true }).eq("status", status);
        return [status, res.count ?? 0] as const;
      }),
    ),
  ) as Record<CompanyStatus, number>;
}

export async function jobCounts() {
  const supabase = createAdminClient();
  const bySource = await Promise.all(
    JOB_SOURCES.map(async (source) => {
      const res = await supabase
        .from("job_links")
        .select("id, jobs!inner(is_active)", { count: "exact", head: true })
        .eq("source", source)
        .eq("jobs.is_active", true);
      return { source, count: res.count ?? 0 };
    }),
  );
  const active = await supabase.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true);
  return { active: active.count ?? 0, bySource };
}
