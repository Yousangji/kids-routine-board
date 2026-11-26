import type { Sql } from "postgres";

export type MigrationFile = { readonly name: string; readonly sql: string };

/**
 * Applies each migration once, in name order, each in its own transaction, and records its name.
 * Returns the names applied by this call.
 */
export async function applyMigrations(sql: Sql, files: readonly MigrationFile[]): Promise<readonly string[]> {
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((row) => row.name));
  const pending = [...files].filter((file) => !done.has(file.name)).sort((a, b) => a.name.localeCompare(b.name));
  for (const file of pending) {
    await sql.begin(async (tx) => {
      await tx.unsafe(file.sql);
      await tx`insert into schema_migrations (name) values (${file.name})`;
    });
  }
  return pending.map((file) => file.name);
}
