import { randomBytes } from "node:crypto";

/** Fake secrets generated at runtime for tests. Nothing here is committed as a credential-looking value. */
export function fakeAuthEnv(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    BOARD_PASSPHRASE: randomBytes(18).toString("hex"),
    SESSION_SECRET: randomBytes(32).toString("hex"),
    ...overrides,
  };
}

/** A connection string built at runtime, with a random password, for tests only. */
export function fakeDatabaseUrl(): string {
  return `postgres://app:${randomBytes(9).toString("hex")}@db.invalid:6543/app`;
}
