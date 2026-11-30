import postgres, { type Sql } from "postgres";
import { loadDbEnv } from "@/lib/env";
import { connectionOptions } from "./connection";

let shared: Sql | undefined;

/**
 * The one postgres client of this instance, built from DATABASE_URL on first use. The pooler allows
 * a single connection per instance, so every repository must take its `Sql` from here.
 */
export function getSql(): Sql {
  if (!shared) {
    const { databaseUrl } = loadDbEnv();
    shared = postgres(databaseUrl, connectionOptions(databaseUrl));
  }
  return shared;
}
