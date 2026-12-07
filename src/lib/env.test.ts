import { describe, expect, it } from "vitest";
import { EnvError, loadAuthEnv, loadDbEnv, loadDriveEnv, loadGoogleEnv, loadPictureEnv } from "./env";
import { fakeAuthEnv, fakeDatabaseUrl } from "./testEnv";

describe("loadAuthEnv", () => {
  it("returns the passphrase and secret when both are valid", () => {
    const source = fakeAuthEnv();
    expect(loadAuthEnv(source)).toEqual({ passphrase: source.BOARD_PASSPHRASE, sessionSecret: source.SESSION_SECRET });
  });

  it("names the missing variables without echoing any value", () => {
    const source = fakeAuthEnv();
    delete source.SESSION_SECRET;
    const failure = (() => {
      try {
        loadAuthEnv(source);
      } catch (error) {
        return error;
      }
    })();
    expect(failure).toBeInstanceOf(EnvError);
    expect((failure as EnvError).variables).toEqual(["SESSION_SECRET"]);
    expect((failure as EnvError).message).not.toContain(source.BOARD_PASSPHRASE);
  });

  it("accepts a passphrase of eight characters", () => {
    const source = fakeAuthEnv({ BOARD_PASSPHRASE: "Ab3dEf7h" });
    expect(loadAuthEnv(source).passphrase).toBe("Ab3dEf7h");
  });

  it("rejects a passphrase that is too short and says which variable", () => {
    const source = fakeAuthEnv({ BOARD_PASSPHRASE: "short" });
    expect(() => loadAuthEnv(source)).toThrowError(/BOARD_PASSPHRASE/);
    expect(() => loadAuthEnv(source)).not.toThrowError(/"short"/);
  });

  it("rejects a session secret that is too short", () => {
    expect(() => loadAuthEnv(fakeAuthEnv({ SESSION_SECRET: "tiny" }))).toThrowError(/SESSION_SECRET/);
  });
});

describe("loadDbEnv", () => {
  it("requires a connection string", () => {
    expect(() => loadDbEnv({})).toThrowError(/DATABASE_URL/);
    const url = fakeDatabaseUrl();
    expect(loadDbEnv({ DATABASE_URL: url }).databaseUrl).toBe(url);
  });
});

describe("loadGoogleEnv", () => {
  const key = JSON.stringify({ client_email: "board@project.iam.example", private_key: "-----BEGIN-----\nfake\n-----END-----\n" });

  it("parses the service account JSON and the calendar id", () => {
    const env = loadGoogleEnv({ GOOGLE_SERVICE_ACCOUNT_KEY: key, GOOGLE_CALENDAR_ID: "cal-id" });
    expect(env.calendarIds).toEqual(["cal-id"]);
    expect(env.serviceAccount.client_email).toBe("board@project.iam.example");
  });

  it("names the variable when the key is not JSON, without echoing it", () => {
    const run = () => loadGoogleEnv({ GOOGLE_SERVICE_ACCOUNT_KEY: "not json at all", GOOGLE_CALENDAR_ID: "c" });
    expect(run).toThrowError(/GOOGLE_SERVICE_ACCOUNT_KEY/);
    expect(run).not.toThrowError(/not json at all/);
  });

  it("names the variable when the JSON lacks the account fields", () => {
    const run = () => loadGoogleEnv({ GOOGLE_SERVICE_ACCOUNT_KEY: "{}", GOOGLE_CALENDAR_ID: "c" });
    expect(run).toThrowError(/GOOGLE_SERVICE_ACCOUNT_KEY/);
  });

  it("reads several calendar ids separated by commas, without blanks or repeats", () => {
    const env = loadGoogleEnv({ GOOGLE_SERVICE_ACCOUNT_KEY: key, GOOGLE_CALENDAR_ID: " a@example.test, b@example.test ,,a@example.test " });
    expect(env.calendarIds).toEqual(["a@example.test", "b@example.test"]);
  });

  it("names the calendar id when it holds only commas and blanks", () => {
    expect(() => loadGoogleEnv({ GOOGLE_SERVICE_ACCOUNT_KEY: key, GOOGLE_CALENDAR_ID: " , " })).toThrowError(/GOOGLE_CALENDAR_ID/);
  });

  it("names the calendar id when missing", () => {
    expect(() => loadGoogleEnv({ GOOGLE_SERVICE_ACCOUNT_KEY: key })).toThrowError(/GOOGLE_CALENDAR_ID/);
  });
});

describe("loadDriveEnv", () => {
  const set = {
    GOOGLE_DRIVE_CLIENT_ID: "fake-client",
    GOOGLE_DRIVE_CLIENT_SECRET: "fake-secret",
    GOOGLE_DRIVE_REFRESH_TOKEN: "fake-refresh",
    GOOGLE_DRIVE_FOLDER_ID: "fake-folder",
  };

  it("is null when none of the four is set, blank values included", () => {
    expect(loadDriveEnv({})).toBeNull();
    expect(loadDriveEnv({ ...set, GOOGLE_DRIVE_CLIENT_ID: "", GOOGLE_DRIVE_CLIENT_SECRET: " ", GOOGLE_DRIVE_REFRESH_TOKEN: "", GOOGLE_DRIVE_FOLDER_ID: "" })).toBeNull();
  });

  it("returns all four when all are set", () => {
    expect(loadDriveEnv(set)).toEqual({ clientId: "fake-client", clientSecret: "fake-secret", refreshToken: "fake-refresh", folderId: "fake-folder" });
  });

  it("throws with the names of the missing ones, never a value, when only some are set", () => {
    const failure = (() => {
      try {
        loadDriveEnv({ GOOGLE_DRIVE_CLIENT_ID: "fake-client" });
      } catch (error) {
        return error;
      }
    })();
    expect(failure).toBeInstanceOf(EnvError);
    expect((failure as EnvError).variables).toEqual(["GOOGLE_DRIVE_CLIENT_SECRET", "GOOGLE_DRIVE_REFRESH_TOKEN", "GOOGLE_DRIVE_FOLDER_ID"]);
    expect((failure as EnvError).message).not.toContain("fake-client");
  });
});

describe("loadPictureEnv", () => {
  it("is null when the key is unset or blank", () => {
    expect(loadPictureEnv({})).toBeNull();
    expect(loadPictureEnv({ ANTHROPIC_API_KEY: "  " })).toBeNull();
  });

  it("returns the key, trimmed, when it is set", () => {
    expect(loadPictureEnv({ ANTHROPIC_API_KEY: " fake-key " })).toEqual({ apiKey: "fake-key" });
  });
});
