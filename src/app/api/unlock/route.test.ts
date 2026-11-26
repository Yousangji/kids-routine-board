import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAuthEnv } from "@/lib/testEnv";
import { POST } from "./route";

let source: Record<string, string>;

beforeEach(() => {
  vi.useFakeTimers();
  source = fakeAuthEnv();
  for (const [name, value] of Object.entries(source)) vi.stubEnv(name, value);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const post = (body: unknown, url = "http://localhost/api/unlock") =>
  POST(new Request(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

describe("POST /api/unlock", () => {
  it("sets an HttpOnly, SameSite=Lax cookie that lasts 400 days when the passphrase is right", async () => {
    const response = await post({ passphrase: source.BOARD_PASSPHRASE });
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(response.status).toBe(200);
    expect(cookie).toContain("board_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
    expect(cookie).not.toContain("Secure");
  });

  it("adds Secure on https", async () => {
    const response = await post({ passphrase: source.BOARD_PASSPHRASE }, "https://board.example/api/unlock");
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("answers a wrong passphrase with 401 only after one second and sets no cookie", async () => {
    const pending = post({ passphrase: "definitely-not-it" });
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(900);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    const response = await pending;
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect((await response.json()).error.code).toBe("wrong_passphrase");
  });

  it("answers 400 for a body that is not the expected shape", async () => {
    expect((await post({ nope: 1 })).status).toBe(400);
    const notJson = await POST(new Request("http://localhost/api/unlock", { method: "POST", body: "{" }));
    expect(notJson.status).toBe(400);
  });

  it("answers 500 with a code only when the server has no passphrase configured", async () => {
    vi.stubEnv("BOARD_PASSPHRASE", "");
    const response = await post({ passphrase: "anything" });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, data: null, error: { code: "server_misconfigured" } });
  });
});
