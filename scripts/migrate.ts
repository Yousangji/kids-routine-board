import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { applyMigrations } from "../src/lib/db/migrate";
import { loadDbEnv } from "../src/lib/env";
import { connectionOptions } from "../src/lib/db/connection";

const directory = fileURLToPath(new URL("../db/migrations/", import.meta.url));

async function main(): Promise<void> {
  const { databaseUrl } = loadDbEnv();
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql"));
  const files = await Promise.all(names.map(async (name) => ({ name, sql: await readFile(`${directory}${name}`, "utf8") })));
  const sql = postgres(databaseUrl, connectionOptions(databaseUrl));
  try {
    const applied = await applyMigrations(sql, files);
    process.stdout.write(applied.length ? `applied: ${applied.join(", ")}\n` : "nothing to apply\n");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`migration failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exitCode = 1;
});
