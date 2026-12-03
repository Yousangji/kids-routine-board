import type { Options } from "postgres";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Options for Supabase's transaction-mode pooler: no prepared statements (the pooler hands each
 * statement to any server connection), one connection per serverless instance, TLS everywhere but localhost.
 * One statement on the wire at a time: statements sent together over the pooler stall, and two requests
 * served by the same instance (the calendar reads the records and the diary at once) would send them together.
 */
export function connectionOptions(databaseUrl: string): Options<Record<string, never>> {
  const isLocal = LOCAL_HOSTS.has(new URL(databaseUrl).hostname);
  return { prepare: false, max: 1, max_pipeline: 1, idle_timeout: 20, connect_timeout: 10, ssl: isLocal ? false : "require" };
}
