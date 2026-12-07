import { describe, expect, it } from "vitest";
import { authUrlOptions, DRIVE_SCOPE, envLines, parseCallback } from "./driveSetup";

describe("authUrlOptions", () => {
  it("asks for offline access with a forced consent and only the drive.file scope", () => {
    expect(authUrlOptions("s1")).toEqual({ access_type: "offline", prompt: "consent select_account", scope: ["https://www.googleapis.com/auth/drive.file"], state: "s1" });
    expect(DRIVE_SCOPE).toBe("https://www.googleapis.com/auth/drive.file");
  });
});

describe("parseCallback", () => {
  it("takes the code of an answer with the right state", () => {
    expect(parseCallback("/?code=fake-code&state=s1&scope=x", "s1")).toEqual({ ok: true, code: "fake-code" });
  });

  it("ignores a request that carries neither a code nor an error", () => {
    expect(parseCallback("/favicon.ico", "s1")).toBeNull();
  });

  it("refuses an answer with another state, whatever else it carries", () => {
    expect(parseCallback("/?code=fake-code&state=other", "s1")).toMatchObject({ ok: false });
    expect(parseCallback("/?code=fake-code", "s1")).toMatchObject({ ok: false });
  });

  it("reports the error Google gave, such as a refused consent", () => {
    expect(parseCallback("/?error=access_denied&state=s1", "s1")).toEqual({ ok: false, reason: "Google said: access_denied" });
  });
});

describe("envLines", () => {
  it("is two assignments, the token and the folder", () => {
    expect(envLines("fake-refresh", "fake-folder")).toBe("GOOGLE_DRIVE_REFRESH_TOKEN=fake-refresh\nGOOGLE_DRIVE_FOLDER_ID=fake-folder");
  });
});
