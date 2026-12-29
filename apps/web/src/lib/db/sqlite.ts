import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";

/**
 * A thin layer over Node's built-in SQLite driver. Values are stored the way db/migrations/0001_init.sql
 * describes (JSON text, 0/1, float32 BLOBs): they are converted on the way in by their JavaScript type
 * and on the way out by their column name, so rows come back the way the app uses them.
 * Table and column names in insert() and update() come from the code, never from input.
 */

export type Row = Record<string, unknown>;

// A column name means the same thing in every table, so the conversion goes by name
const JSON_COLUMNS = new Set([
  "technologies", "cities", "requirements", "nice_to_have", "responsibilities", "benefits", "meta", "stats",
  "target_categories", "preferred_cities", "preferred_work_modes", "data", "file_facts", "changes",
  "categories", "suggestions", "strengths", "checks", "explanation", "result", "crawl_sources",
]);
const BOOLEAN_COLUMNS = new Set(["is_active", "is_hidden", "remote_abroad", "is_primary", "open_to_remote_abroad"]);
const VECTOR_COLUMNS = new Set(["embedding", "target_embedding"]);

/** A value as SQLite stores it. Lists and objects become JSON, vectors their float32 bytes. */
export function encode(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Float32Array) return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
  if (value instanceof Uint8Array) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return value as SQLInputValue;
}

function decodeValue(column: string, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (JSON_COLUMNS.has(column) && typeof value === "string") return JSON.parse(value);
  if (BOOLEAN_COLUMNS.has(column)) return Number(value) === 1;
  // Copied, so the vector doesn't depend on the alignment of the driver's buffer
  if (VECTOR_COLUMNS.has(column) && value instanceof Uint8Array) return new Float32Array(value.slice().buffer);
  return value;
}

function decodeRow(row: Row): Row {
  const out: Row = {};
  for (const [column, value] of Object.entries(row)) out[column] = decodeValue(column, value);
  return out;
}

export class Database {
  readonly sqlite: DatabaseSync;
  private readonly statements = new Map<string, StatementSync>();
  private transactionDepth = 0;

  // No parameter property: scripts/migrate-from-supabase.ts loads this file with Node's type stripping
  constructor(sqlite: DatabaseSync) {
    this.sqlite = sqlite;
  }

  private statement(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) {
      statement = this.sqlite.prepare(sql);
      this.statements.set(sql, statement);
    }
    return statement;
  }

  all<T = Row>(sql: string, ...params: unknown[]): T[] {
    return this.statement(sql)
      .all(...params.map(encode))
      .map((row) => decodeRow(row as Row) as T);
  }

  get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
    const row = this.statement(sql).get(...params.map(encode));
    return row ? (decodeRow(row as Row) as T) : undefined;
  }

  /** Runs a statement; returns how many rows it changed. */
  run(sql: string, ...params: unknown[]): number {
    return Number(this.statement(sql).run(...params.map(encode)).changes);
  }

  /** Inserts one row (undefined values are left to the column default) and returns `returning`. */
  insert<T = { id: string }>(table: string, values: Row, returning = "id"): T {
    const columns = Object.keys(values).filter((column) => values[column] !== undefined);
    const sql = columns.length
      ? `insert into ${table} (${columns.join(", ")}) values (${columns.map(() => "?").join(", ")}) returning ${returning}`
      : `insert into ${table} default values returning ${returning}`;
    return this.get<T>(sql, ...columns.map((column) => values[column]))!;
  }

  /** Sets the given columns (undefined ones are skipped) on the rows matching `where`; returns how many changed. */
  update(table: string, values: Row, where: string, ...params: unknown[]): number {
    const columns = Object.keys(values).filter((column) => values[column] !== undefined);
    if (!columns.length) return 0;
    const sql = `update ${table} set ${columns.map((column) => `${column} = ?`).join(", ")} where ${where}`;
    return this.run(sql, ...columns.map((column) => values[column]), ...params);
  }

  /** Runs `work` in one transaction (nested calls join the outer one). */
  transaction<T>(work: () => T): T {
    if (this.transactionDepth > 0) return work();
    this.sqlite.exec("begin immediate");
    this.transactionDepth++;
    try {
      const result = work();
      this.sqlite.exec("commit");
      return result;
    } catch (error) {
      this.sqlite.exec("rollback");
      throw error;
    } finally {
      this.transactionDepth--;
    }
  }
}

const regexCache = new Map<string, RegExp>();

/** SQLite's REGEXP operator (`value regexp pattern`), which it leaves to the application. */
function regexp(pattern: unknown, value: unknown): number {
  if (typeof pattern !== "string" || typeof value !== "string") return 0;
  let regex = regexCache.get(pattern);
  if (!regex) {
    if (regexCache.size > 200) regexCache.clear();
    regex = new RegExp(pattern);
    regexCache.set(pattern, regex);
  }
  return regex.test(value) ? 1 : 0;
}

/** Lowercase without diacritics ("Čačak" → "cacak"); SQL's lower() only knows ASCII. Also the fold() SQL function. */
export function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const MIGRATION_FILE = /^(\d+)_.+\.sql$/;

/**
 * Applies the migrations the database doesn't have yet. Each runs in its own transaction with the
 * write lock held, so the app and the crawler starting together apply it once.
 */
export function migrate(sqlite: DatabaseSync, directory: string): void {
  const migrations = readdirSync(directory)
    .map((file) => ({ file, version: Number(MIGRATION_FILE.exec(file)?.[1]) }))
    .filter((migration) => migration.version > 0)
    .sort((a, b) => a.version - b.version);
  const userVersion = () => Number((sqlite.prepare("pragma user_version").get() as { user_version: number }).user_version);
  if (userVersion() >= (migrations.at(-1)?.version ?? 0)) return;

  for (const { file, version } of migrations) {
    sqlite.exec("begin immediate");
    try {
      if (userVersion() < version) {
        sqlite.exec(readFileSync(path.join(directory, file), "utf8"));
        sqlite.exec(`pragma user_version = ${version}`);
      }
      sqlite.exec("commit");
    } catch (error) {
      sqlite.exec("rollback");
      throw new Error(`Database migration ${file} failed`, { cause: error });
    }
  }
}

/** Opens (and creates, the first time) the database file and brings its schema up to date. */
/**
 * Takes over the database under its old name (the app was called rezime): renames it with its -wal and
 * -shm files, those first, so whoever opens the new name finds it whole. Nothing to do once the new file
 * exists. The crawler does the same (crawler/src/crawler/db.py, adopt_old_database).
 */
export function adoptOldDatabase(file: string, oldFile: string): void {
  if (existsSync(file) || !existsSync(oldFile)) return;
  for (const suffix of ["-wal", "-shm", ""]) {
    try {
      renameSync(oldFile + suffix, file + suffix);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; // no such file, or taken over meanwhile
    }
  }
}

export function openDatabase(file: string, migrationsDir: string): Database {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  // WAL lets the app read while the crawler writes; busy_timeout waits for the other's write lock
  sqlite.exec("pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 10000; pragma foreign_keys = on;");
  sqlite.function("regexp", { deterministic: true }, regexp);
  sqlite.function("fold", { deterministic: true }, (value: unknown) => (typeof value === "string" ? fold(value) : value) as SQLInputValue);
  migrate(sqlite, migrationsDir);
  return new Database(sqlite);
}
