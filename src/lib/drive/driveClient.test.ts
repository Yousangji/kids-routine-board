import { describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { createUploadSession, driveTokenProvider, generateFileId, isUploadComplete, openFile, trashFile, type DriveDeps } from "./driveClient";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

type Fake = ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;

function deps(fetchImpl: Fake, overrides: Partial<DriveDeps> = {}): DriveDeps {
  return { fetchImpl: fetchImpl as unknown as typeof fetch, getAccessToken: async () => "fake-access", folderId: "folder-1", ...overrides };
}
const calls = (fake: Fake) => fake.mock.calls.map(([url, init]) => ({ url, init, headers: new Headers(init.headers) }));
const failsWith = (promise: Promise<unknown>, code: string) => expect(promise).rejects.toMatchObject({ name: "UpstreamError", code });

const SESSION = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=fake-session";

describe("generateFileId", () => {
  it("asks Drive for one id with the bearer token and returns it", async () => {
    const fake: Fake = vi.fn(async () => json({ ids: ["id-1"] }));
    expect(await generateFileId(deps(fake))).toBe("id-1");
    const [call] = calls(fake);
    expect(call?.url).toBe("https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive");
    expect(call?.headers.get("Authorization")).toBe("Bearer fake-access");
  });

  it("fails as a bad shape when no id comes back", async () => {
    await failsWith(generateFileId(deps(vi.fn(async () => json({ ids: [] })))), "drive_shape");
    await failsWith(generateFileId(deps(vi.fn(async () => json("nope")))), "drive_shape");
  });
});

describe("createUploadSession", () => {
  const input = { fileId: "id-1", name: "2026-11-24-audio-x.m4a", mimeType: "audio/mp4", bytes: 2048, origin: "https://board.example.test" };

  it("sends the pre-generated id, the folder, the content headers and the page's origin, and returns the session URL", async () => {
    const fake: Fake = vi.fn(async () => new Response(null, { status: 200, headers: { Location: SESSION } }));
    expect(await createUploadSession(deps(fake), input)).toBe(SESSION);
    const [call] = calls(fake);
    expect(call?.url).toBe("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable");
    expect(call?.init.method).toBe("POST");
    expect(JSON.parse(String(call?.init.body))).toEqual({ id: "id-1", name: "2026-11-24-audio-x.m4a", parents: ["folder-1"] });
    expect(call?.headers.get("Origin")).toBe("https://board.example.test");
    expect(call?.headers.get("X-Upload-Content-Type")).toBe("audio/mp4");
    expect(call?.headers.get("X-Upload-Content-Length")).toBe("2048");
    expect(call?.headers.get("Content-Type")).toContain("application/json");
  });

  it("refuses a session URL that does not point at Google", async () => {
    const fake: Fake = vi.fn(async () => new Response(null, { headers: { Location: "https://elsewhere.example.test/upload" } }));
    await failsWith(createUploadSession(deps(fake), input), "drive_shape");
    await failsWith(createUploadSession(deps(vi.fn(async () => new Response(null))), input), "drive_shape");
  });
});

describe("isUploadComplete", () => {
  const answer = (file: unknown, status = 200) => deps(vi.fn(async () => json(file, status)));

  it("is true for a file that exists with bytes, asking only for id, size and trashed", async () => {
    const fake: Fake = vi.fn(async () => json({ id: "id-1", size: "2048", trashed: false }));
    expect(await isUploadComplete(deps(fake), "id-1")).toBe(true);
    expect(calls(fake)[0]?.url).toBe("https://www.googleapis.com/drive/v3/files/id-1?fields=id,size,trashed");
  });

  it.each([
    ["a missing file", { error: {} }, 404],
    ["an empty file", { id: "id-1", size: "0", trashed: false }, 200],
    ["a file without a size", { id: "id-1" }, 200],
    ["a trashed file", { id: "id-1", size: "10", trashed: true }, 200],
  ])("is false for %s", async (_name, file, status) => {
    expect(await isUploadComplete(answer(file, status), "id-1")).toBe(false);
  });

  it("fails on other Drive errors instead of saying the upload is unfinished", async () => {
    await failsWith(isUploadComplete(answer({}, 500), "id-1"), "drive_http");
    await failsWith(isUploadComplete(answer({}, 403), "id-1"), "drive_denied");
    await failsWith(isUploadComplete(answer("nope"), "id-1"), "drive_shape");
  });
});

describe("openFile", () => {
  it("forwards the Range header and passes a 206 through with its headers and unread body", async () => {
    const fake: Fake = vi.fn(async () => new Response("abc", { status: 206, headers: { "Content-Range": "bytes 0-2/10", "Content-Length": "3" } }));
    const response = await openFile(deps(fake), "id-1", { range: "bytes=0-2" });
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Range")).toBe("bytes 0-2/10");
    expect(await response.text()).toBe("abc");
    const [call] = calls(fake);
    expect(call?.url).toBe("https://www.googleapis.com/drive/v3/files/id-1?alt=media");
    expect(call?.headers.get("Range")).toBe("bytes=0-2");
    expect(call?.headers.get("Accept-Encoding")).toBe("identity");
  });

  it("sends no Range header when the browser sent none, and passes 416 through", async () => {
    const fake: Fake = vi.fn(async () => new Response(null, { status: 416 }));
    expect((await openFile(deps(fake), "id-1")).status).toBe(416);
    expect(calls(fake)[0]?.headers.has("Range")).toBe(false);
  });

  it("maps a missing file and other failures to reason codes", async () => {
    await failsWith(openFile(deps(vi.fn(async () => new Response(null, { status: 404 }))), "id-1"), "drive_not_found");
    await failsWith(openFile(deps(vi.fn(async () => new Response(null, { status: 500 }))), "id-1"), "drive_http");
  });

  it("gives up when the headers never arrive, and stops when the browser leaves", async () => {
    const hang = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          if (init.signal?.aborted) reject(new Error("aborted"));
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    await failsWith(openFile(deps(hang as unknown as Fake, { timeoutMs: 20 }), "id-1"), "drive_network");
    const leaving = new AbortController();
    const pending = openFile(deps(hang as unknown as Fake, { timeoutMs: 60_000 }), "id-1", { signal: leaving.signal });
    leaving.abort();
    await failsWith(pending, "drive_network");
  });
});

describe("trashFile", () => {
  it("moves the file to the trash and never deletes it", async () => {
    const fake: Fake = vi.fn(async () => json({ id: "id-1" }));
    await trashFile(deps(fake), "id-1");
    const [call] = calls(fake);
    expect(call?.init.method).toBe("PATCH");
    expect(call?.url).toBe("https://www.googleapis.com/drive/v3/files/id-1?fields=id");
    expect(JSON.parse(String(call?.init.body))).toEqual({ trashed: true });
  });

  it("treats a file that is already gone as trashed, and fails on other errors", async () => {
    await expect(trashFile(deps(vi.fn(async () => json({}, 404))), "id-1")).resolves.toBeUndefined();
    await failsWith(trashFile(deps(vi.fn(async () => json({}, 500))), "id-1"), "drive_http");
  });
});

describe("failures of the call itself", () => {
  it("reports a token that cannot be had as drive_auth, without calling Drive", async () => {
    const fake: Fake = vi.fn(async () => json({}));
    await failsWith(generateFileId(deps(fake, { getAccessToken: async () => Promise.reject(new Error("secret detail")) })), "drive_auth");
    expect(fake).not.toHaveBeenCalled();
  });

  it("reports a network failure without its text", async () => {
    const error = await generateFileId(deps(vi.fn(async () => Promise.reject(new TypeError("fetch failed https://x?token=secret"))))).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).message).toBe("drive_network");
  });
});

describe("driveTokenProvider", () => {
  it("returns the same provider for the same refresh token", () => {
    const env = { clientId: "id", clientSecret: "secret", refreshToken: "refresh" };
    expect(driveTokenProvider(env)).toBe(driveTokenProvider({ ...env }));
    expect(driveTokenProvider({ ...env, clientId: "other" })).not.toBe(driveTokenProvider(env));
  });

  it("returns another provider for another refresh token, even one of the same length", () => {
    const env = { clientId: "id", clientSecret: "secret", refreshToken: "refresh-aaa" };
    const first = driveTokenProvider(env);
    expect(driveTokenProvider({ ...env, refreshToken: "refresh-bbb" })).not.toBe(first);
  });
});
