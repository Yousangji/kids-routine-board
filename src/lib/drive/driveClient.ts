import { createHash } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { UPSTREAM_TIMEOUT_MS, UpstreamError } from "@/lib/api/upstream";
import type { DriveEnv } from "@/lib/env";

/**
 * The few Drive calls the diary's voices and videos need, each behind one small function. Every call takes its
 * fetch and its access token as dependencies, so tests never reach Google. A failure throws UpstreamError with a
 * reason code only: no token, file id or file name is ever put in an error.
 */
export type DriveDeps = {
  readonly fetchImpl?: typeof fetch;
  readonly getAccessToken: () => Promise<string>;
  /** The folder the app made with `drive:setup`. With the drive.file scope it is the only place the app can see. */
  readonly folderId: string;
  readonly timeoutMs?: number;
};

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable";
/** A session URL we hand to the browser must point at Google, never at anything else a reply might name. */
const SESSION_URL_PREFIX = "https://www.googleapis.com/upload/drive/v3/files";

let tokenProvider: { readonly key: string; readonly get: () => Promise<string> } | undefined;

/** One OAuth client per refresh token, so its access token is reused until it expires. */
export function driveTokenProvider(env: Pick<DriveEnv, "clientId" | "clientSecret" | "refreshToken">): () => Promise<string> {
  const key = `${env.clientId}:${createHash("sha256").update(env.refreshToken).digest("hex")}`;
  if (tokenProvider?.key !== key) {
    const client = new OAuth2Client({ clientId: env.clientId, clientSecret: env.clientSecret });
    client.setCredentials({ refresh_token: env.refreshToken });
    tokenProvider = {
      key,
      get: async () => {
        const { token } = await client.getAccessToken();
        if (!token) throw new Error("no token");
        return token;
      },
    };
  }
  return tokenProvider.get;
}

function codeOf(status: number): string {
  if (status === 401 || status === 403) return "drive_denied";
  return status === 404 ? "drive_not_found" : "drive_http";
}

type Call = {
  readonly method: string;
  readonly url: string;
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
  /** Set for a body that is passed on unread: the timeout then covers only the wait for the headers, and `signal` ends the rest. */
  readonly stream?: { readonly signal?: AbortSignal };
};

/** One authorised call. `accept` lists the statuses that are answers (not failures); the rest throw by status. */
async function call(deps: DriveDeps, request: Call, accept: readonly number[] = [200]): Promise<Response> {
  let token: string;
  try {
    token = await deps.getAccessToken();
  } catch {
    throw new UpstreamError("drive_auth");
  }
  const timeoutMs = deps.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const controller = new AbortController();
  const waiting = request.stream ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
  const leaving = request.stream?.signal;
  if (leaving?.aborted) controller.abort();
  else leaving?.addEventListener("abort", () => controller.abort(), { once: true });
  let response: Response;
  try {
    response = await (deps.fetchImpl ?? fetch)(request.url, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(request.body === undefined ? {} : { "Content-Type": "application/json; charset=UTF-8" }),
        ...request.headers,
      },
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal: request.stream ? controller.signal : AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new UpstreamError("drive_network");
  } finally {
    clearTimeout(waiting);
  }
  if (!accept.includes(response.status)) throw new UpstreamError(codeOf(response.status));
  return response;
}

const idsSchema = z.object({ ids: z.array(z.string().min(1)).min(1) });
const fileSchema = z.object({ size: z.string().optional(), trashed: z.boolean().optional() });

/** A file id Drive will accept for a new file, so the row can be saved before the bytes exist. */
export async function generateFileId(deps: DriveDeps): Promise<string> {
  const response = await call(deps, { method: "GET", url: `${API}/files/generateIds?count=1&space=drive` });
  const reply = idsSchema.safeParse(await response.json().catch(() => null));
  const [id] = reply.success ? reply.data.ids : [];
  if (!id) throw new UpstreamError("drive_shape");
  return id;
}

export type UploadSessionInput = {
  readonly fileId: string;
  readonly name: string;
  readonly mimeType: string;
  readonly bytes: number;
  /** The page's origin. Drive allows the browser's cross-origin PUT to the session URL only for the origin named here. */
  readonly origin: string;
};

/** Opens a resumable upload session in the app's folder and returns the URL the browser sends the bytes to. */
export async function createUploadSession(deps: DriveDeps, input: UploadSessionInput): Promise<string> {
  const response = await call(deps, {
    method: "POST",
    url: UPLOAD,
    headers: { "X-Upload-Content-Type": input.mimeType, "X-Upload-Content-Length": String(input.bytes), Origin: input.origin },
    body: { id: input.fileId, name: input.name, parents: [deps.folderId] },
  });
  const location = response.headers.get("Location");
  if (!location?.startsWith(SESSION_URL_PREFIX)) throw new UpstreamError("drive_shape");
  return location;
}

/** True when the file exists, is not in the trash and has bytes: the browser's upload reached its end. */
export async function isUploadComplete(deps: DriveDeps, fileId: string): Promise<boolean> {
  let response: Response;
  try {
    response = await call(deps, { method: "GET", url: `${API}/files/${encodeURIComponent(fileId)}?fields=id,size,trashed` });
  } catch (error) {
    // A resumable upload makes no file until its last byte arrives, so "not found" means "not finished".
    if (error instanceof UpstreamError && error.code === "drive_not_found") return false;
    throw error;
  }
  const file = fileSchema.safeParse(await response.json().catch(() => null));
  if (!file.success) throw new UpstreamError("drive_shape");
  return file.data.trashed !== true && Number(file.data.size ?? 0) > 0;
}

/** Statuses of a file read that are answers: the whole file, a part of it, or a range that does not fit. */
const FILE_ANSWERS = [200, 206, 416] as const;

/**
 * Opens the file for the browser. The `Range` header is forwarded, so iOS can seek and play video; the answer
 * is the upstream response itself, its body unread, to be handed on as a stream.
 */
export function openFile(deps: DriveDeps, fileId: string, options: { readonly range?: string | null; readonly signal?: AbortSignal } = {}): Promise<Response> {
  return call(
    deps,
    {
      method: "GET",
      url: `${API}/files/${encodeURIComponent(fileId)}?alt=media`,
      // identity: the bytes and the Content-Length we pass on must be the same bytes.
      headers: { "Accept-Encoding": "identity", ...(options.range ? { Range: options.range } : {}) },
      stream: { signal: options.signal },
    },
    FILE_ANSWERS,
  );
}

/** Moves the file to the Drive trash (kept 30 days, recoverable). A file already gone counts as removed. */
export async function trashFile(deps: DriveDeps, fileId: string): Promise<void> {
  try {
    await call(deps, { method: "PATCH", url: `${API}/files/${encodeURIComponent(fileId)}?fields=id`, body: { trashed: true } });
  } catch (error) {
    if (error instanceof UpstreamError && error.code === "drive_not_found") return;
    throw error;
  }
}
