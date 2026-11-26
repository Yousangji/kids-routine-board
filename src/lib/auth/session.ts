import { createHmac, timingSafeEqual } from "node:crypto";
import { loadAuthEnv, type AuthEnv } from "@/lib/env";

export const SESSION_COOKIE = "board_session";
/** 400 days, the longest lifetime browsers accept for a cookie. */
export const SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

const VERSION = "v1";

function sign(secret: string, payload: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

function toMs(now: Date | number): number {
  return typeof now === "number" ? now : now.getTime();
}

/** Compares HMACs of both sides, so the time taken does not depend on length or on where they differ. */
export function isPassphraseValid(input: string, env: AuthEnv = loadAuthEnv()): boolean {
  const expected = sign(env.sessionSecret, env.passphrase);
  const actual = sign(env.sessionSecret, input);
  return timingSafeEqual(expected, actual);
}

export function createSessionToken(now: Date | number, env: AuthEnv = loadAuthEnv()): string {
  const expiresAt = toMs(now) + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = `${VERSION}.${expiresAt}`;
  return `${payload}.${sign(env.sessionSecret, payload).toString("hex")}`;
}

export function verifySessionToken(token: string | undefined, now: Date | number, env: AuthEnv = loadAuthEnv()): boolean {
  const parts = token?.split(".");
  if (parts?.length !== 3) return false;
  const [version, expiresText, signatureHex] = parts as [string, string, string];
  if (version !== VERSION || !/^\d+$/.test(expiresText) || !/^[0-9a-f]{64}$/.test(signatureHex)) return false;
  const expected = sign(env.sessionSecret, `${version}.${expiresText}`);
  const signatureMatches = timingSafeEqual(expected, Buffer.from(signatureHex, "hex"));
  return signatureMatches && Number(expiresText) > toMs(now);
}
