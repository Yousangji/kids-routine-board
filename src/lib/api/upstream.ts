/**
 * How long a call to Google or the weather service may take before it is abandoned. A hung upstream
 * otherwise holds the server function until the platform kills it. A timeout counts as a network failure.
 */
export const UPSTREAM_TIMEOUT_MS = 8_000;

/** A failure of Google or the weather service. `code` is safe to send to the device; nothing else is. */
export class UpstreamError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "UpstreamError";
    this.code = code;
  }
}
