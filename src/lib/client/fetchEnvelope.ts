import { z } from "zod";

export type FetchOutcome<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: string; readonly unauthorized: boolean };

type Options = {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  /** Defaults to GET. */
  readonly method?: "GET" | "POST" | "DELETE";
  /** Sent as JSON. */
  readonly body?: unknown;
};

const DEFAULT_TIMEOUT_MS = 5000;

const envelopeSchema = z.union([
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.object({ code: z.string() }) }),
]);

const failed = (code: string, unauthorized = false): FetchOutcome<never> => ({ ok: false, code, unauthorized });

/**
 * Calls a server function (GET unless told otherwise) and parse its `{ ok, data, error }` envelope. Never throws: a network error,
 * a timeout or a reply of the wrong shape all come back as `{ ok: false, code }`.
 */
export async function fetchEnvelope<T>(url: string, dataSchema: z.ZodType<T>, options: Options = {}): Promise<FetchOutcome<T>> {
  const { fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS, method = "GET", body } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await (fetchImpl ?? fetch)(url, {
      method,
      signal: controller.signal,
      credentials: "same-origin",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const envelope = envelopeSchema.safeParse(await response.json().catch(() => null));
    if (!envelope.success) return failed(response.status === 401 ? "unauthorized" : "bad_response", response.status === 401);
    if (!envelope.data.ok) return failed(envelope.data.error.code, response.status === 401);
    const data = dataSchema.safeParse(envelope.data.data);
    return data.success ? { ok: true, data: data.data } : failed("bad_response");
  } catch (cause) {
    return failed(cause instanceof DOMException && cause.name === "AbortError" ? "timeout" : "network");
  } finally {
    clearTimeout(timer);
  }
}
