import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/auth/session";
import { loadAuthEnv } from "@/lib/env";
import { fakeAuthEnv } from "@/lib/testEnv";
import { proxy } from "./proxy";

let source: Record<string, string>;

beforeEach(() => {
  source = fakeAuthEnv();
  for (const [name, value] of Object.entries(source)) vi.stubEnv(name, value);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function request(path: string, cookie?: string) {
  return new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} });
}

describe("proxy", () => {
  it("answers 401 with the error envelope when there is no cookie", async () => {
    const response = proxy(request("/api/events"));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, data: null, error: { code: "unauthorized" } });
  });

  it("keeps the special days behind the cookie too", () => {
    expect(proxy(request("/api/days?from=2026-12-01&to=2026-12-31")).status).toBe(401);
    const token = createSessionToken(Date.now(), loadAuthEnv(source));
    expect(proxy(request("/api/days?from=2026-12-01&to=2026-12-31", token)).headers.get("x-middleware-next")).toBe("1");
  });

  it("keeps the diary behind the cookie too", () => {
    expect(proxy(request("/api/diary?from=2026-12-01&to=2026-12-31")).status).toBe(401);
    expect(proxy(request("/api/diary", undefined)).status).toBe(401);
    const token = createSessionToken(Date.now(), loadAuthEnv(source));
    expect(proxy(request("/api/diary?from=2026-12-01&to=2026-12-31", token)).headers.get("x-middleware-next")).toBe("1");
  });

  it("answers 401 for a forged cookie", () => {
    expect(proxy(request("/api/calendar", "v1.9999999999999.".padEnd(80, "0"))).status).toBe(401);
  });

  it("lets a request with a valid cookie through", () => {
    const token = createSessionToken(Date.now(), loadAuthEnv(source));
    const response = proxy(request("/api/events", token));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("never asks for a cookie on /api/unlock", () => {
    expect(proxy(request("/api/unlock")).headers.get("x-middleware-next")).toBe("1");
  });

  it("answers 500 with a code only when the server is missing its secret", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    const response = proxy(request("/api/events"));
    expect(response.status).toBe(500);
    expect((await response.json()).error).toEqual({ code: "server_misconfigured" });
  });
});
