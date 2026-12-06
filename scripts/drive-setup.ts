/**
 * One-time sign-in for the diary's voices and videos: a loopback OAuth flow for a "Desktop app" OAuth client.
 * Reads GOOGLE_DRIVE_CLIENT_ID and GOOGLE_DRIVE_CLIENT_SECRET from .env.local, opens the consent page, receives the
 * code on http://127.0.0.1, makes the Drive folder, and prints the two values to put in the environment.
 * Run: pnpm drive:setup. Nothing is written to a file.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { OAuth2Client } from "google-auth-library";
import { authUrlOptions, envLines, FOLDER_MIME_TYPE, FOLDER_NAME, parseCallback } from "../src/lib/drive/driveSetup";

const WAIT_MS = 5 * 60 * 1000;
const OPENERS: Readonly<Record<string, readonly [string, ...string[]]>> = { darwin: ["open"], win32: ["cmd", "/c", "start", ""], linux: ["xdg-open"] };

/** Best effort: if no browser opens, the URL printed above still works. */
function openBrowser(url: string): void {
  const [command, ...args] = OPENERS[process.platform] ?? OPENERS.linux ?? ["xdg-open"];
  spawn(command, [...args, url], { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}

/** Resolves with the code once the browser comes back to the loopback address. */
function waitForCode(server: Server, state: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("no answer within 5 minutes")), WAIT_MS);
    server.on("request", (request, response) => {
      const result = parseCallback(request.url ?? "/", state);
      if (!result) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" }).end(result.ok ? "됐어요. 터미널로 돌아가 주세요." : "잘 안 됐어요. 터미널을 확인해 주세요.");
      clearTimeout(timer);
      if (result.ok) resolve(result.code);
      else reject(new Error(result.reason));
    });
  });
}

async function main(): Promise<void> {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("set GOOGLE_DRIVE_CLIENT_ID and GOOGLE_DRIVE_CLIENT_SECRET in .env.local first");

  const server = createServer();
  try {
    const port = await listen(server);
    const client = new OAuth2Client({ clientId, clientSecret, redirectUri: `http://127.0.0.1:${port}` });
    const state = randomBytes(16).toString("hex");
    const consentUrl = client.generateAuthUrl(authUrlOptions(state));
    process.stdout.write(`Open this address and allow access:\n\n${consentUrl}\n\n`);
    openBrowser(consentUrl);

    const code = await waitForCode(server, state);
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      throw new Error("Google gave no refresh token. Remove this app at myaccount.google.com/permissions and run the setup again");
    }
    client.setCredentials(tokens);
    const folder = await client.request<{ id?: string }>({
      url: "https://www.googleapis.com/drive/v3/files?fields=id",
      method: "POST",
      data: { name: FOLDER_NAME, mimeType: FOLDER_MIME_TYPE },
    });
    if (!folder.data.id) throw new Error("Drive did not return the folder id");
    process.stdout.write(`The folder "${FOLDER_NAME}" is in your Drive. Put these two values in the environment (Vercel and .env.local):\n\n${envLines(tokens.refresh_token, folder.data.id)}\n`);
  } finally {
    server.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`drive setup failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exitCode = 1;
});
