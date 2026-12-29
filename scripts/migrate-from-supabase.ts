/**
 * One-time move from the Supabase database (the app, then called rezime, before it switched to SQLite)
 * to data/zaposli-me.db.
 * Stop the app and the crawler first: an existing database file is moved aside and replaced.
 *
 *   npm run migrate:supabase                # Docker running, the old Supabase containers still there
 *   npm run migrate:supabase -- --force     # replace a data/zaposli-me.db that already has data (kept as a .bak copy)
 *   npm run migrate:supabase -- --skip-if-filled   # what setup.sh runs: do nothing if data/zaposli-me.db has data
 *
 * Reads the old database with `docker exec <database container> psql` and the uploaded CV files with
 * `docker cp` from the storage container, and writes them into a new SQLite database with the schema in
 * db/migrations. Starts the old database container if it is stopped, and stops it again at the end.
 * Afterwards the containers and volumes can go: `npx supabase stop --no-backup` in a checkout that still
 * has the supabase/ folder, or `docker rm` and `docker volume rm` for the supabase_*_rezime ones.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { adoptOldDatabase, openDatabase, type Database } from "../apps/web/src/lib/db/sqlite.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA_DIR = path.resolve(process.env.ZAPOSLI_ME_DATA_DIR || process.env.REZIME_DATA_DIR || path.join(ROOT, "data"));
const DATABASE_FILE = path.join(DATA_DIR, "zaposli-me.db");
adoptOldDatabase(DATABASE_FILE, path.join(DATA_DIR, "rezime.db")); // its name when the app was called rezime
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const MIGRATIONS_DIR = path.join(ROOT, "db", "migrations");

const args = process.argv.slice(2);
const force = args.includes("--force");
const skipIfFilled = args.includes("--skip-if-filled");
const project = args.find((arg) => arg.startsWith("--project="))?.split("=")[1] ?? "rezime"; // supabase/config project_id, from when the app was called rezime
const DB_CONTAINER = `supabase_db_${project}`;
const STORAGE_CONTAINER = `supabase_storage_${project}`;
// Where Supabase Storage (file backend) keeps objects: <mount>/<tenant>/<project>/<bucket>/<name>/<version>
const STORAGE_ROOT = "/mnt/stub/stub";

function docker(...command: string[]): string {
  return execFileSync("docker", command, { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] });
}

function query<T>(sql: string): T[] {
  const out = docker(
    "exec", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1",
    "-c", `select coalesce(json_agg(t), '[]'::json) from (${sql}) t`,
  );
  return JSON.parse(out) as T[];
}

type Table = {
  name: string;
  from?: string;
  columns: string[];
  times?: string[];
  vectors?: string[];
  order?: string;
};

// In the order foreign keys need. Times become "2026-12-20T10:00:00.000Z" (UTC), vectors float32 BLOBs.
const TABLES: Table[] = [
  {
    name: "companies",
    columns: [
      "id", "name", "slug", "website", "careers_url", "careers_url_source", "source", "source_url", "status", "careers_hash",
      "careers_checked_at", "careers_searched_at", "careers_error", "profile_checked_at", "notes", "created_at", "updated_at",
    ],
    times: ["careers_checked_at", "careers_searched_at", "profile_checked_at", "created_at", "updated_at"],
  },
  {
    name: "jobs",
    columns: [
      "id", "slug", "title", "company_id", "company_name", "category", "seniority", "technologies", "cities", "work_mode",
      "remote_abroad", "salary_min", "salary_max", "salary_currency", "salary_period", "salary_type", "language", "summary",
      "requirements", "nice_to_have", "responsibilities", "benefits", "posted_at", "valid_through", "first_seen_at",
      "last_seen_at", "is_active", "is_hidden", "missed_runs", "fingerprint", "search_text", "embedding", "created_at", "updated_at",
    ],
    times: ["posted_at", "valid_through", "first_seen_at", "last_seen_at", "created_at", "updated_at"],
    vectors: ["embedding"],
  },
  {
    name: "job_links",
    columns: ["id", "job_id", "source", "url", "external_id", "first_seen_at", "last_seen_at"],
    times: ["first_seen_at", "last_seen_at"],
  },
  {
    name: "raw_postings",
    columns: [
      "id", "source", "url", "external_id", "company_name", "title", "meta", "content_text", "content_markdown", "content_hash",
      "fetched_at", "processed_at", "process_error", "job_id",
    ],
    times: ["fetched_at", "processed_at"],
    order: "fetched_at",
  },
  {
    name: "crawl_runs",
    columns: ["id", "source", "started_at", "finished_at", "status", "stats", "error"],
    times: ["started_at", "finished_at"],
    order: "started_at",
  },
  {
    name: "resumes",
    columns: [
      "id", "title", "source", "file_path", "file_type", "language", "raw_text", "data", "template", "is_primary",
      "role_category", "seniority", "file_facts", "embedding", "created_at", "updated_at",
    ],
    times: ["created_at", "updated_at"],
    vectors: ["embedding"],
    order: "created_at",
  },
  {
    name: "resume_versions",
    columns: ["id", "resume_id", "job_id", "job_title", "data", "changes", "language", "template", "created_at", "updated_at"],
    times: ["created_at", "updated_at"],
  },
  {
    name: "resume_reviews",
    columns: ["id", "resume_id", "overall", "categories", "suggestions", "strengths", "checks", "model", "locale", "created_at"],
    times: ["created_at"],
  },
  {
    name: "matches",
    columns: ["id", "resume_id", "job_id", "score", "similarity", "explanation", "created_at"],
    times: ["created_at"],
  },
  {
    name: "cover_letters",
    columns: ["id", "resume_id", "job_id", "job_title", "company_name", "language", "tone", "length", "content", "created_at", "updated_at"],
    times: ["created_at", "updated_at"],
  },
  {
    name: "applications",
    columns: [
      "id", "job_id", "title", "company_name", "url", "status", "position", "notes", "applied_at", "remind_at",
      "resume_version_id", "cover_letter_id", "created_at", "updated_at",
    ],
    times: ["applied_at", "remind_at", "created_at", "updated_at"],
  },
  {
    name: "ats_checks",
    columns: ["id", "resume_id", "source_url", "job_title", "company_name", "job_text", "score", "result", "created_at"],
    times: ["created_at"],
  },
  { name: "usage_events", columns: ["kind", "created_at"], times: ["created_at"], order: "id" },
];

function selectSql(table: Table): string {
  const columns = table.columns.map((column) =>
    table.times?.includes(column)
      ? `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as ${column}`
      : table.vectors?.includes(column)
        ? `${column}::text as ${column}`
        : column,
  );
  return `select ${columns.join(", ")} from public.${table.from ?? table.name}${table.order ? ` order by ${table.order}` : ""}`;
}

function toVector(value: unknown): Float32Array | null {
  return typeof value === "string" ? Float32Array.from(JSON.parse(value) as number[]) : null;
}

function hasData(db: Database): boolean {
  return ["companies", "jobs", "resumes", "applications"].some(
    (table) => db.get<{ n: number }>(`select count(*) as n from ${table}`)!.n > 0,
  );
}

/** The CV file behind a Supabase path ("<user id>/<uuid>.pdf"), copied to data/uploads as "<uuid>.pdf". */
function copyUpload(storagePath: string, versions: Map<string, string>): string | null {
  const version = versions.get(storagePath);
  const name = path.basename(storagePath);
  if (!version || !/^[0-9a-f-]{36}\.(pdf|docx)$/.test(name)) return null;
  try {
    docker("cp", `${STORAGE_CONTAINER}:${STORAGE_ROOT}/resumes/${storagePath}/${version}`, path.join(UPLOADS_DIR, name));
    return name;
  } catch (error) {
    console.warn(`  Could not copy ${storagePath}: ${(error as Error).message.split("\n")[0]}`);
    return null;
  }
}

function main() {
  try {
    docker("inspect", DB_CONTAINER);
  } catch {
    console.error(`No container ${DB_CONTAINER}: there is no old Supabase database to move (is Docker running?).`);
    process.exit(1);
  }

  if (existsSync(DATABASE_FILE)) {
    const existing = openDatabase(DATABASE_FILE, MIGRATIONS_DIR);
    const filled = hasData(existing);
    existing.sqlite.close();
    if (filled && !force && skipIfFilled) {
      console.log(`${DATABASE_FILE} already has data: nothing to move.`);
      return;
    }
    if (filled && !force) {
      console.error(`${DATABASE_FILE} already has data. Run again with --force to replace it (it is kept as a .bak copy).`);
      process.exit(1);
    }
    const backup = `${DATABASE_FILE}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    for (const suffix of ["", "-wal", "-shm"]) {
      if (existsSync(DATABASE_FILE + suffix)) renameSync(DATABASE_FILE + suffix, backup + suffix);
    }
    console.log(`Kept the existing database as ${backup}`);
  }

  const wasRunning = docker("inspect", "-f", "{{.State.Running}}", DB_CONTAINER).trim() === "true";
  if (!wasRunning) {
    console.log(`Starting ${DB_CONTAINER}…`);
    docker("start", DB_CONTAINER);
  }
  try {
    for (let i = 0; ; i++) {
      try {
        docker("exec", DB_CONTAINER, "pg_isready", "-U", "postgres", "-q");
        break;
      } catch (error) {
        if (i > 60) throw error;
        execFileSync("sleep", ["1"]);
      }
    }

    mkdirSync(UPLOADS_DIR, { recursive: true });
    const db = openDatabase(DATABASE_FILE, MIGRATIONS_DIR);
    const versions = new Map(
      query<{ name: string; version: string }>("select name, version from storage.objects where bucket_id = 'resumes'").map(
        (object) => [object.name, object.version] as const,
      ),
    );

    db.transaction(() => {
      for (const table of TABLES) {
        const rows = query<Record<string, unknown>>(selectSql(table));
        for (const row of rows) {
          for (const column of table.vectors ?? []) row[column] = toVector(row[column]);
          if (table.name === "resumes" && typeof row.file_path === "string") row.file_path = copyUpload(row.file_path, versions);
          db.insert(table.name, row);
        }
        console.log(`  ${table.name}: ${rows.length}`);
      }

      // The person's settings (the old database had one profile per sign-in; the app had one)
      const [profile] = query<Record<string, unknown>>(
        `select target_role, target_categories, target_seniority, target_embedding::text as target_embedding,
                preferred_cities, preferred_work_modes, open_to_remote_abroad,
                to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
                to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated_at
         from public.profiles order by created_at limit 1`,
      );
      if (profile) {
        db.update("profile", { ...profile, target_embedding: toVector(profile.target_embedding) }, "id = 1");
        console.log("  profile: 1");
      }

      // One primary CV, as the app expects
      const primaries = db.get<{ n: number }>("select count(*) as n from resumes where is_primary = 1")!.n;
      if (primaries !== 1) {
        db.run("update resumes set is_primary = 0");
        db.run("update resumes set is_primary = 1 where id = (select id from resumes order by created_at desc limit 1)");
      }
    });
    db.sqlite.exec("pragma wal_checkpoint(truncate)");
    db.sqlite.close();
    console.log(`Done: ${DATABASE_FILE}`);
  } finally {
    if (!wasRunning) {
      console.log(`Stopping ${DB_CONTAINER}…`);
      docker("stop", DB_CONTAINER);
    }
  }
}

main();
