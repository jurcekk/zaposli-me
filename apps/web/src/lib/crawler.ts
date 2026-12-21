import "server-only";
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { fold, getDb, type Database } from "@/lib/db";
import type { CompanyRow as Company, CompanyStatus, CrawlRunRow, Json, ProfileRow } from "@/lib/db/types";
import { CRAWLER_DIR } from "@/lib/paths";

/**
 * The crawler is a Python program (crawler/) that the app starts on this computer: `uv run crawler run`.
 * Each start is one crawl_runs row with source "run"; the crawler writes its current step there and adds
 * a row per job site and for careers pages. Its output goes to crawler/logs/last-run.log.
 */

export type { Company, CompanyStatus };
export type CrawlRun = CrawlRunRow;

export const COMPANY_STATUSES = ["suggested", "approved", "excluded"] as const satisfies readonly CompanyStatus[];
export const JOB_SOURCES = ["helloworld", "infostud", "joberty", "jooble", "careers"] as const;
export type JobSource = (typeof JOB_SOURCES)[number];
export const COMPANIES_PAGE_SIZE = 50;
/** What the crawler reports as its current step: "start", each source it reads, these two, "done" (see _run there). */
export type RunStep = "start" | JobSource | "process" | "expire" | "done";

const LOG_FILE = path.join(CRAWLER_DIR, "logs", "last-run.log");
const RUN_SOURCE = "run";

export type RunStats = { step?: RunStep; pid?: number; target?: string; sources?: JobSource[] } & Record<string, Json | undefined>;

export function runStats(run: Pick<CrawlRun, "stats">): RunStats {
  return run.stats && typeof run.stats === "object" && !Array.isArray(run.stats) ? (run.stats as RunStats) : {};
}

/** The sources this computer can read. Jooble needs a key, in the app's environment or in crawler/.env. */
function availableSources(): JobSource[] {
  return JOB_SOURCES.filter((source) => source !== "jooble" || hasJoobleKey());
}

function hasJoobleKey(): boolean {
  if (process.env.JOOBLE_API_KEY) return true;
  try {
    return !!parseEnv(readFileSync(path.join(CRAWLER_DIR, ".env"), "utf8")).JOOBLE_API_KEY;
  } catch {
    return false; // no crawler/.env
  }
}

/** The sources to choose from, and the ones the person chose last time (all of them until then). */
export async function sourceChoice(): Promise<{ available: JobSource[]; chosen: JobSource[] }> {
  const saved = (await getDb()).get<Pick<ProfileRow, "crawl_sources">>("select crawl_sources from profile where id = 1")?.crawl_sources;
  const available = availableSources();
  const chosen = available.filter((source) => saved?.includes(source));
  return { available, chosen: chosen.length ? chosen : available };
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
  const db = await getDb();
  const run = db.get<CrawlRun>("select * from crawl_runs where source = ? order by started_at desc limit 1", RUN_SOURCE);
  if (!run) return { run: null, running: false, steps: [], log: [] };

  const steps = db.all<CrawlRun>(
    "select * from crawl_runs where source <> ? and started_at >= ? order by started_at",
    RUN_SOURCE,
    run.started_at,
  );
  const running = run.status === "running" && isAlive(runStats(run).pid);
  return { run, running, steps, log: readLogTail(40) };
}

function readLogTail(lines: number): string[] {
  if (!existsSync(LOG_FILE)) return [];
  return readFileSync(LOG_FILE, "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.includes("DependencyWarning") && !line.includes("warnings.warn"))
    .slice(-lines);
}

/** Closes runs whose process is gone (terminal closed, computer restarted). Only one run is ever active. */
function closeRunning(db: Database, error: string) {
  db.run(
    "update crawl_runs set status = 'error', error = ?, finished_at = ? where status = 'running'",
    error,
    new Date().toISOString(),
  );
}

export type StartError = "running" | "no_sources" | "no_uv" | "failed";

/**
 * Starts `uv run crawler run` in the background for the chosen sources, which are remembered for the next
 * time. The crawler reads the desired position itself.
 */
export async function startCrawler(chosen: readonly JobSource[]): Promise<{ error?: StartError }> {
  const state = await crawlerState();
  if (state.running) return { error: "running" };
  const sources = availableSources().filter((source) => chosen.includes(source));
  if (!sources.length) return { error: "no_sources" };
  const db = await getDb();
  closeRunning(db, "interrupted");
  db.update("profile", { crawl_sources: sources }, "id = 1");
  const run = db.insert("crawl_runs", { source: RUN_SOURCE, stats: { step: "start", sources } });

  mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  const out = openSync(LOG_FILE, "w");
  try {
    const child = spawn("uv", ["run", "crawler", "run", "--run-id", run.id, "--sources", ...sources], {
      cwd: CRAWLER_DIR,
      // Its own process group, so it keeps running on its own and Stop can end uv and Python together
      detached: true,
      stdio: ["ignore", out, out],
      // The app's OpenAI key, models and data folder win over crawler/.env, so there is one place to change them
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", reject);
    });
    child.unref();
    db.run("update crawl_runs set stats = json_patch(stats, ?) where id = ?", { pid: child.pid ?? null }, run.id);
    return {};
  } catch (spawnError) {
    const missing = (spawnError as NodeJS.ErrnoException).code === "ENOENT";
    db.update(
      "crawl_runs",
      { status: "error", error: missing ? "uv not found" : String(spawnError), finished_at: new Date().toISOString() },
      "id = ?",
      run.id,
    );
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
  closeRunning(await getDb(), "stopped");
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

export type CompanyRow = Company & { job_count: number };

export async function listCompanies(filters: CompanyFilters) {
  const db = await getDb();
  const where = ["c.status = ?"];
  const params: unknown[] = [filters.status];
  if (filters.q) {
    // Case and diacritics don't matter ("cacak" finds "Čačak")
    where.push("instr(fold(c.name), ?) > 0");
    params.push(fold(filters.q));
  }
  const clause = where.join(" and ");
  const { total } = db.get<{ total: number }>(`select count(*) as total from companies c where ${clause}`, ...params)!;
  const companies = db.all<CompanyRow>(
    `select c.*, (select count(*) from jobs j where j.company_id = c.id and j.is_active = 1) as job_count
     from companies c where ${clause}
     order by fold(c.name), c.name limit ? offset ?`,
    ...params,
    COMPANIES_PAGE_SIZE,
    (filters.page - 1) * COMPANIES_PAGE_SIZE,
  );
  return { companies, total, counts: await companyCounts() };
}

export async function companyCounts(): Promise<Record<CompanyStatus, number>> {
  const db = await getDb();
  const rows = db.all<{ status: CompanyStatus; count: number }>("select status, count(*) as count from companies group by status");
  const counts = Object.fromEntries(COMPANY_STATUSES.map((status) => [status, 0])) as Record<CompanyStatus, number>;
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

export async function jobCounts() {
  const db = await getDb();
  const rows = db.all<{ source: string; count: number }>(
    `select l.source, count(*) as count from job_links l join jobs j on j.id = l.job_id
     where j.is_active = 1 group by l.source`,
  );
  const bySource = JOB_SOURCES.map((source) => ({ source, count: rows.find((row) => row.source === source)?.count ?? 0 }));
  const { active } = db.get<{ active: number }>("select count(*) as active from jobs where is_active = 1")!;
  return { active, bySource };
}
