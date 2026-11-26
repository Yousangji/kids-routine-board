import { randomBytes } from "node:crypto";

/** Fake secrets generated at runtime for tests. Nothing here is committed as a credential-looking value. */
export function fakeAuthEnv(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    BOARD_PASSPHRASE: randomBytes(18).toString("hex"),
    SESSION_SECRET: randomBytes(32).toString("hex"),
    ...overrides,
  };
}
