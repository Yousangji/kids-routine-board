import { describe, expect, it } from "vitest";
import { createTtlCache } from "./ttlCache";

describe("createTtlCache", () => {
  it("returns a stored value until the time to live has passed", () => {
    let now = 1_000;
    const cache = createTtlCache<string>(30 * 60_000, () => now);
    cache.set("2026-11-25", "sunny");
    now += 30 * 60_000 - 1;
    expect(cache.get("2026-11-25")).toBe("sunny");
    now += 1;
    expect(cache.get("2026-11-25")).toBeUndefined();
  });

  it("keeps keys apart", () => {
    const cache = createTtlCache<number>(1000, () => 0);
    cache.set("a", 1);
    expect(cache.get("b")).toBeUndefined();
  });

  it("holds one entry per key and replaces older ones", () => {
    const cache = createTtlCache<number>(1000, () => 0);
    cache.set("a", 1);
    cache.set("a", 2);
    expect(cache.get("a")).toBe(2);
  });
});
