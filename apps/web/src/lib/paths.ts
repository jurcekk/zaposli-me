import path from "node:path";

/**
 * Where zaposli-me keeps things on this computer. The app runs from apps/web (npm --prefix apps/web), so the
 * repository is two folders up; ZAPOSLI_ME_DATA_DIR moves the data elsewhere (the crawler reads it too;
 * REZIME_DATA_DIR, its name from when the app was called rezime, still works).
 * These are runtime paths, not files the build should bundle or trace: hence turbopackIgnore.
 */
export const ROOT_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..", "..");
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.ZAPOSLI_ME_DATA_DIR || process.env.REZIME_DATA_DIR || path.join(ROOT_DIR, "data"));
/** The SQLite database the app and the crawler share. */
export const DATABASE_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, "zaposli-me.db");
/** The database's name from when the app was called rezime: taken over on first open (adoptOldDatabase). */
export const OLD_DATABASE_FILE = path.join(/*turbopackIgnore: true*/ DATA_DIR, "rezime.db");
/** Uploaded CV files, named "<uuid>.<pdf|docx>". */
export const UPLOADS_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, "uploads");
/** Schema changes, applied in order by the app and the crawler (see the header of 0001_init.sql). */
export const MIGRATIONS_DIR = path.join(/*turbopackIgnore: true*/ ROOT_DIR, "db", "migrations");
export const CRAWLER_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.CRAWLER_DIR || path.join(ROOT_DIR, "crawler"));
