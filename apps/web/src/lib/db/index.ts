import "server-only";
import { io } from "next/cache";
import { DATABASE_FILE, MIGRATIONS_DIR } from "@/lib/paths";
import { openDatabase, type Database } from "./sqlite";

export { fold, type Database, type Row } from "./sqlite";

// One connection per server process; kept on globalThis so reloading modules in development reuses it
const shared = globalThis as typeof globalThis & { rezimeDatabase?: Database };

/**
 * The database (data/rezime.db), opened and brought up to date on first use. Queries are synchronous,
 * so this awaits io() first: outside "use cache" that keeps them out of prerendering and runs them per
 * request; inside a cached function it resolves at once.
 */
export async function getDb(): Promise<Database> {
  await io();
  shared.rezimeDatabase ??= openDatabase(DATABASE_FILE, MIGRATIONS_DIR);
  return shared.rezimeDatabase;
}
