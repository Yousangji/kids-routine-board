import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fetchEnvelope } from "./fetchEnvelope";

const schema = z.object({ value: z.number() });

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

afterEach(() => {
  vi.useRealTimers();
});

describe("fetchEnvelope", () => {
  it("returns the data of a good reply", async () => {
    const result = await fetchEnvelope("/x", schema, { fetchImpl: reply(200, { ok: true, data: { value: 3 }, error: null }) });
    expect(result).toEqual({ ok: true, data: { value: 3 } });
  });

  it("flags 401 as unauthorized", async () => {
    const result = await fetchEnvelope("/x", schema, { fetchImpl: reply(401, { ok: false, data: null, error: { code: "unauthorized" } }) });
    expect(result).toEqual({ ok: false, code: "unauthorized", unauthorized: true });
  });

  it("passes the reason code of a failed reply on", async () => {
    const result = await fetchEnvelope("/x", schema, { fetchImpl: reply(502, { ok: false, data: null, error: { code: "google_http" } }) });
    expect(result).toEqual({ ok: false, code: "google_http", unauthorized: false });
  });

  it("reports a missing network as 'network'", async () => {
    const offline = (async () => {
      throw new TypeError("Load failed");
    }) as unknown as typeof fetch;
    expect(await fetchEnvelope("/x", schema, { fetchImpl: offline })).toEqual({ ok: false, code: "network", unauthorized: false });
  });

  it("reports a reply of the wrong shape as 'bad_response'", async () => {
    const result = await fetchEnvelope("/x", schema, { fetchImpl: reply(200, { ok: true, data: { value: "three" }, error: null }) });
    expect(result).toEqual({ ok: false, code: "bad_response", unauthorized: false });
  });

  it("reports a reply that is not JSON as 'bad_response'", async () => {
    const html = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    expect(await fetchEnvelope("/x", schema, { fetchImpl: html })).toEqual({ ok: false, code: "bad_response", unauthorized: false });
  });

  it("gives up after the timeout so the screen can show a failure state", async () => {
    vi.useFakeTimers();
    const hang = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as unknown as typeof fetch;
    const pending = fetchEnvelope("/x", schema, { fetchImpl: hang, timeoutMs: 5000 });
    await vi.advanceTimersByTimeAsync(5001);
    expect(await pending).toEqual({ ok: false, code: "timeout", unauthorized: false });
  });

  it("sends a POST with a JSON body and parses the answer", async () => {
    const seen = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true, data: { value: 1 }, error: null })));
    const result = await fetchEnvelope("/x", schema, { fetchImpl: seen, method: "POST", body: { id: "a" } });
    expect(result).toEqual({ ok: true, data: { value: 1 } });
    const init = seen.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"id":"a"}');
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  });

  it("sends a DELETE without a body", async () => {
    const seen = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true, data: { value: 1 }, error: null })));
    await fetchEnvelope("/x", schema, { fetchImpl: seen, method: "DELETE" });
    expect(seen.mock.calls[0]?.[1]).toMatchObject({ method: "DELETE" });
    expect(seen.mock.calls[0]?.[1]?.body).toBeUndefined();
  });
});
