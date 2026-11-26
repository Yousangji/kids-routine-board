/** One envelope for every server function: `{ ok, data, error }`. Error bodies carry a reason code only. */

export type ErrorBody = {
  readonly code: string;
  /** Ids of the presses a 400 is about, so the device can set those aside. */
  readonly eventIds?: readonly string[];
};

export type ApiEnvelope<T> =
  | { readonly ok: true; readonly data: T; readonly error: null }
  | { readonly ok: false; readonly data: null; readonly error: ErrorBody };

export function okEnvelope<T>(data: T): ApiEnvelope<T> {
  return { ok: true, data, error: null };
}

export function errorEnvelope(error: ErrorBody): ApiEnvelope<never> {
  return { ok: false, data: null, error };
}

export function jsonOk<T>(data: T, init?: ResponseInit): Response {
  return Response.json(okEnvelope(data), { status: 200, ...init, headers: noStore(init?.headers) });
}

export function jsonError(status: number, error: ErrorBody, init?: ResponseInit): Response {
  return Response.json(errorEnvelope(error), { ...init, status, headers: noStore(init?.headers) });
}

function noStore(headers?: HeadersInit): Headers {
  const merged = new Headers(headers);
  merged.set("Cache-Control", "private, no-store");
  return merged;
}

/** Logs the real reason on the server and returns only a code to the caller. */
export function failure(status: number, code: string, cause: unknown): Response {
  console.error(`[api] ${code}`, cause instanceof Error ? cause.message : "non-error thrown");
  return jsonError(status, { code });
}
