import { describe, expect, it } from "vitest";
import { connectionOptions } from "./connection";

describe("connectionOptions", () => {
  it("풀러에는 한 번에 한 문장만 보낸다", () => {
    const sut = connectionOptions("postgres://user:pw@db.example.com:6543/postgres");

    expect(sut).toMatchObject({ prepare: false, max: 1, max_pipeline: 1, ssl: "require" });
  });

  it("내 컴퓨터의 DB에는 TLS를 쓰지 않는다", () => {
    const sut = connectionOptions("postgres://user:pw@localhost:5432/postgres");

    expect(sut.ssl).toBe(false);
  });
});
