import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres, { type Sql } from "postgres";
import { connectionOptions } from "./connection";
import { applyMigrations } from "./migrate";

export type TestDatabase = {
  readonly sql: Sql;
  readonly migrationNames: readonly string[];
  readonly close: () => Promise<void>;
};

/**
 * PGlite (WebAssembly Postgres) behind a TCP socket, with the real migration files applied, reached
 * through the same postgres.js driver and options the app uses with Supabase's pooler. Tests only.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const url = `postgres://postgres@${server.getServerConn()}/postgres`;
  const sql = postgres(url, connectionOptions(url));
  const directory = new URL("../../../db/migrations/", import.meta.url);
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  await applyMigrations(sql, await Promise.all(names.map(async (name) => ({ name, sql: await readFile(new URL(name, directory), "utf8") }))));
  return {
    sql,
    migrationNames: names,
    close: async () => {
      await sql.end({ timeout: 2 });
      await server.stop();
      await db.close();
    },
  };
}
