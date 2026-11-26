import { EnvError } from "@/lib/env";
import { failure } from "./response";
import { UpstreamError } from "./upstream";

/** 502 for a failed upstream call. The body carries a reason code only; the real error goes to the server log. */
export function upstreamFailure(error: unknown, fallbackCode: string): Response {
  const code = error instanceof UpstreamError ? error.code : error instanceof EnvError ? "not_configured" : fallbackCode;
  return failure(502, code, error);
}
