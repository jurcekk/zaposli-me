import "server-only";
import { io } from "next/cache";
import { DATABASE_FILE, MIGRATIONS_DIR, OLD_DATABASE_FILE } from "@/lib/paths";
import { adoptOldDatabase, openDatabase, type Database } from "./sqlite";

export { fold, type Database, type Row } from "./sqlite";

// One connection per server process; kept on globalThis so reloading modules in development reuses it
const shared = globalThis as typeof globalThis & { zaposliMeDatabase?: Database };

/**
 * The database (data/zaposli-me.db), opened and brought up to date on first use. Queries are synchronous,
 * so this awaits io() first: outside "use cache" that keeps them out of prerendering and runs them per
 * request; inside a cached function it resolves at once.
 */
export async function getDb(): Promise<Database> {
  await io();
  if (!shared.zaposliMeDatabase) {
    adoptOldDatabase(DATABASE_FILE, OLD_DATABASE_FILE);
    shared.zaposliMeDatabase = openDatabase(DATABASE_FILE, MIGRATIONS_DIR);
  }
  return shared.zaposliMeDatabase;
}
