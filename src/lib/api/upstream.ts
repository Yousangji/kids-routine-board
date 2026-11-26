/** A failure of Google or the weather service. `code` is safe to send to the device; nothing else is. */
export class UpstreamError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "UpstreamError";
    this.code = code;
  }
}
