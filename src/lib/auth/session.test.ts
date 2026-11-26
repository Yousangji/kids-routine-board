import { describe, expect, it } from "vitest";
import { loadAuthEnv } from "@/lib/env";
import { fakeAuthEnv } from "@/lib/testEnv";
import { createSessionToken, isPassphraseValid, SESSION_MAX_AGE_SECONDS, verifySessionToken } from "./session";

const NOW = new Date("2026-11-25T07:30:00+09:00");

function envOf(overrides: Record<string, string> = {}) {
  const source = fakeAuthEnv(overrides);
  return { source, env: loadAuthEnv(source) };
}

describe("isPassphraseValid", () => {
  it("accepts the configured passphrase", () => {
    const { source, env } = envOf();
    expect(isPassphraseValid(source.BOARD_PASSPHRASE!, env)).toBe(true);
  });

  it("rejects a different passphrase of the same length", () => {
    const { source, env } = envOf();
    const wrong = source.BOARD_PASSPHRASE!.replace(/.$/, (c) => (c === "a" ? "b" : "a"));
    expect(isPassphraseValid(wrong, env)).toBe(false);
  });

  it("rejects a shorter, a longer and an empty input", () => {
    const { source, env } = envOf();
    expect(isPassphraseValid(source.BOARD_PASSPHRASE!.slice(0, -1), env)).toBe(false);
    expect(isPassphraseValid(`${source.BOARD_PASSPHRASE}x`, env)).toBe(false);
    expect(isPassphraseValid("", env)).toBe(false);
  });
});

describe("session tokens", () => {
  it("verifies a token it just created", () => {
    const { env } = envOf();
    expect(verifySessionToken(createSessionToken(NOW, env), NOW, env)).toBe(true);
  });

  it("is still valid one day before the 400-day lifetime ends", () => {
    const { env } = envOf();
    const token = createSessionToken(NOW, env);
    const later = new Date(NOW.getTime() + (SESSION_MAX_AGE_SECONDS - 86_400) * 1000);
    expect(verifySessionToken(token, later, env)).toBe(true);
  });

  it("rejects an expired token", () => {
    const { env } = envOf();
    const token = createSessionToken(NOW, env);
    const later = new Date(NOW.getTime() + (SESSION_MAX_AGE_SECONDS + 1) * 1000);
    expect(verifySessionToken(token, later, env)).toBe(false);
  });

  it("rejects a token whose expiry was edited", () => {
    const { env } = envOf();
    const [version, , signature] = createSessionToken(NOW, env).split(".");
    const forged = `${version}.${NOW.getTime() + 10 ** 12}.${signature}`;
    expect(verifySessionToken(forged, NOW, env)).toBe(false);
  });

  it("rejects a token whose signature was edited", () => {
    const { env } = envOf();
    const token = createSessionToken(NOW, env);
    const flipped = token.slice(0, -1) + (token.endsWith("0") ? "1" : "0");
    expect(verifySessionToken(flipped, NOW, env)).toBe(false);
  });

  it("rejects a token signed with another secret (secret rotation logs everyone out)", () => {
    const { env: oldEnv } = envOf();
    const { env: newEnv } = envOf();
    expect(verifySessionToken(createSessionToken(NOW, oldEnv), NOW, newEnv)).toBe(false);
  });

  it("rejects malformed values", () => {
    const { env } = envOf();
    for (const bad of ["", "abc", "v1.123", "v2.1.2", "v1..", undefined]) {
      expect(verifySessionToken(bad, NOW, env)).toBe(false);
    }
  });
});
