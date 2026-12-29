import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR } from "@/lib/paths";
import { adoptOldDatabase, fold, migrate, openDatabase, type Database } from "./sqlite";

const open = () => openDatabase(":memory:", MIGRATIONS_DIR);

function addJob(db: Database, values: Record<string, unknown> = {}) {
  return db.insert("jobs", { slug: `job-${crypto.randomUUID()}`, title: "Java Developer", company_name: "Acme", fingerprint: "acme java", ...values });
}

describe("openDatabase", () => {
  let dir: string | null = null;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = null;
  });

  it("creates the file with the schema and the one profile row, and opens it again without migrating twice", () => {
    dir = mkdtempSync(path.join(tmpdir(), "zaposli-me-db-"));
    const file = path.join(dir, "data", "zaposli-me.db");
    const first = openDatabase(file, MIGRATIONS_DIR);
    expect(first.get<{ user_version: number }>("pragma user_version")!.user_version).toBeGreaterThanOrEqual(1);
    expect(first.get<{ journal_mode: string }>("pragma journal_mode")!.journal_mode).toBe("wal");
    first.sqlite.close();

    const again = openDatabase(file, MIGRATIONS_DIR);
    migrate(again.sqlite, MIGRATIONS_DIR);
    expect(again.all("select id from profile")).toEqual([{ id: 1 }]);
    again.sqlite.close();
  });

  it("takes over the database under its old name, with what is still in its -wal file", () => {
    dir = mkdtempSync(path.join(tmpdir(), "zaposli-me-db-"));
    const [oldFile, file] = [path.join(dir, "rezime.db"), path.join(dir, "zaposli-me.db")];
    const old = openDatabase(oldFile, MIGRATIONS_DIR);
    old.insert("companies", { name: "Acme", slug: "acme" });
    adoptOldDatabase(file, oldFile); // while it is open, so the -wal file still holds the insert
    expect([existsSync(oldFile), existsSync(file), existsSync(`${file}-wal`)]).toEqual([false, true, true]);
    old.sqlite.close();

    const taken = openDatabase(file, MIGRATIONS_DIR);
    expect(taken.all("select name from companies")).toEqual([{ name: "Acme" }]);
    taken.sqlite.close();
    openDatabase(oldFile, MIGRATIONS_DIR).sqlite.close();
    adoptOldDatabase(file, oldFile); // the new one exists: nothing is replaced
    expect([existsSync(oldFile), existsSync(file)]).toEqual([true, true]);
  });
});

describe("Database", () => {
  it("makes UUID ids and ISO times by default", () => {
    const db = open();
    const job = db.get<{ id: string; first_seen_at: string }>("select id, first_seen_at from jobs where id = ?", addJob(db).id)!;
    expect(job.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Date(job.first_seen_at).toISOString()).toBe(job.first_seen_at);
  });

  it("stores lists, booleans and vectors and reads them back as JavaScript values", () => {
    const db = open();
    const vector = Float32Array.from([0.25, -1, 3.5]);
    const { id } = addJob(db, { technologies: ["Java", "Spring"], cities: [], remote_abroad: true, embedding: vector });
    const job = db.get<{ technologies: string[]; cities: string[]; remote_abroad: boolean; is_hidden: boolean; embedding: Float32Array }>(
      "select technologies, cities, remote_abroad, is_hidden, embedding from jobs where id = ?",
      id,
    )!;
    expect(job.technologies).toEqual(["Java", "Spring"]);
    expect(job.cities).toEqual([]);
    expect(job.remote_abroad).toBe(true);
    expect(job.is_hidden).toBe(false);
    expect(Array.from(job.embedding)).toEqual([0.25, -1, 3.5]);
  });

  it("finds rows by a list of ids passed as JSON", () => {
    const db = open();
    const a = addJob(db).id;
    addJob(db);
    const c = addJob(db).id;
    const found = db.all<{ id: string }>("select id from jobs where id in (select value from json_each(?)) order by id", [a, c]);
    expect(found.map((row) => row.id)).toEqual([a, c].sort());
  });

  it("updates updated_at on every change unless the change sets it", () => {
    const db = open();
    const { id } = db.insert("applications", { title: "Dev", company_name: "Acme", updated_at: "2020-01-01T00:00:00.000Z" });
    db.update("applications", { notes: "Called back" }, "id = ?", id);
    const changed = db.get<{ updated_at: string }>("select updated_at from applications where id = ?", id)!.updated_at;
    expect(changed > "2020-01-01T00:00:00.000Z").toBe(true);
    db.update("applications", { notes: "Again", updated_at: "2021-01-01T00:00:00.000Z" }, "id = ?", id);
    expect(db.get<{ updated_at: string }>("select updated_at from applications where id = ?", id)!.updated_at).toBe("2021-01-01T00:00:00.000Z");
  });

  it("deletes a CV's reviews and matches with it and keeps its letters", () => {
    const db = open();
    const resume = db.insert("resumes", { data: {} }).id;
    const job = addJob(db).id;
    db.insert("resume_reviews", { resume_id: resume, overall: 4, categories: [], suggestions: [] });
    db.insert("matches", { resume_id: resume, job_id: job, score: 80 });
    const letter = db.insert("cover_letters", { resume_id: resume, job_id: job, content: "Hello" }).id;
    db.run("delete from resumes where id = ?", resume);
    expect(db.get<{ n: number }>("select count(*) as n from resume_reviews")!.n).toBe(0);
    expect(db.get<{ n: number }>("select count(*) as n from matches")!.n).toBe(0);
    expect(db.get<{ resume_id: string | null }>("select resume_id from cover_letters where id = ?", letter)!.resume_id).toBeNull();
  });

  it("rolls a failed transaction back", () => {
    const db = open();
    expect(() =>
      db.transaction(() => {
        addJob(db);
        throw new Error("stop");
      }),
    ).toThrow("stop");
    expect(db.get<{ n: number }>("select count(*) as n from jobs")!.n).toBe(0);
  });

  it("has the regexp and fold functions the job and company searches use", () => {
    const db = open();
    expect(db.get<{ hit: number }>("select 'java developer' regexp '(^|[^a-z0-9])java([^a-z0-9]|$)' as hit")!.hit).toBe(1);
    expect(db.get<{ hit: number }>("select 'javascript developer' regexp '(^|[^a-z0-9])java([^a-z0-9]|$)' as hit")!.hit).toBe(0);
    expect(db.get<{ name: string }>("select fold('Čačak Đurđevo') as name")!.name).toBe("cacak durdevo");
    expect(fold("ŠABAC")).toBe("sabac");
  });
});
