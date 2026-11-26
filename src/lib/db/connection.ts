import type { Options } from "postgres";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Options for Supabase's transaction-mode pooler: no prepared statements (the pooler hands each
 * statement to any server connection), one connection per serverless instance, TLS everywhere but localhost.
 */
export function connectionOptions(databaseUrl: string): Options<Record<string, never>> {
  const isLocal = LOCAL_HOSTS.has(new URL(databaseUrl).hostname);
  return { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 10, ssl: isLocal ? false : "require" };
}
