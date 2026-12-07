/**
 * The pure parts of `pnpm drive:setup`, the one-time loopback sign-in a parent runs on a laptop to get the
 * refresh token and the Drive folder. The script itself (scripts/drive-setup.ts) only does the I/O around these.
 */

/** With this scope the app sees only the files and folders it made itself, which is why the app makes the folder. */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export const FOLDER_NAME = "루틴 보드 일기";
export const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";

/** Offline access with a forced consent screen: only then does Google hand out a refresh token every time. */
export function authUrlOptions(state: string) {
  return { access_type: "offline" as const, prompt: "consent select_account" as const, scope: [DRIVE_SCOPE], state };
}

export type CallbackResult = { readonly ok: true; readonly code: string } | { readonly ok: false; readonly reason: string };

/** Reads the browser's return to `http://127.0.0.1:<port>/?code=...&state=...`. A stray request (favicon) is not an answer. */
export function parseCallback(requestUrl: string, expectedState: string): CallbackResult | null {
  const url = new URL(requestUrl, "http://127.0.0.1");
  const error = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  if (!error && !code) return null;
  if (url.searchParams.get("state") !== expectedState) return { ok: false, reason: "the answer did not match this sign-in (state)" };
  if (error || !code) return { ok: false, reason: `Google said: ${error ?? "no code"}` };
  return { ok: true, code };
}

/** The two lines to paste into the environment. Printed to the terminal only, never written to a file. */
export function envLines(refreshToken: string, folderId: string): string {
  return `GOOGLE_DRIVE_REFRESH_TOKEN=${refreshToken}\nGOOGLE_DRIVE_FOLDER_ID=${folderId}`;
}
