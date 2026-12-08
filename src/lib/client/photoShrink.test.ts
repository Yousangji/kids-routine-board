import { describe, expect, it, vi } from "vitest";
import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE } from "@/lib/flashcards/photo";
import { encodeUnderLimit, JPEG_QUALITIES, scaledSize } from "./photoShrink";

describe("scaledSize", () => {
  it("shrinks a landscape photo so its longest side is the limit, keeping the proportions", () => {
    expect(scaledSize(4000, 3000, PHOTO_MAX_SIDE)).toEqual({ width: 800, height: 600 });
  });

  it("shrinks a portrait photo by its height", () => {
    expect(scaledSize(3000, 4000, PHOTO_MAX_SIDE)).toEqual({ width: 600, height: 800 });
  });

  it("never enlarges a photo that is already small", () => {
    expect(scaledSize(320, 200, PHOTO_MAX_SIDE)).toEqual({ width: 320, height: 200 });
  });

  it("keeps at least one pixel on the short side of a very thin photo", () => {
    expect(scaledSize(10_000, 3, PHOTO_MAX_SIDE)).toEqual({ width: 800, height: 1 });
  });
});

const blobOf = (size: number): Blob => new Blob([new Uint8Array(size)], { type: "image/jpeg" });

describe("encodeUnderLimit", () => {
  it("takes the first quality, 0.8, when the result already fits", async () => {
    const encode = vi.fn(async () => blobOf(PHOTO_MAX_BYTES));
    const result = await encodeUnderLimit(encode, PHOTO_MAX_BYTES);
    expect(result?.size).toBe(PHOTO_MAX_BYTES);
    expect(encode.mock.calls).toEqual([[0.8]]);
  });

  it("lowers the quality step by step until the result fits", async () => {
    const encode = vi.fn(async (quality: number) => blobOf(quality > 0.65 ? PHOTO_MAX_BYTES + 1 : 1000));
    const result = await encodeUnderLimit(encode, PHOTO_MAX_BYTES);
    expect(result?.size).toBe(1000);
    expect(encode.mock.calls.map(([quality]) => quality)).toEqual(JPEG_QUALITIES.slice(0, 3));
  });

  it("gives up with null when even the lowest quality is too big", async () => {
    const encode = vi.fn(async () => blobOf(PHOTO_MAX_BYTES + 1));
    expect(await encodeUnderLimit(encode, PHOTO_MAX_BYTES)).toBeNull();
    expect(encode).toHaveBeenCalledTimes(JPEG_QUALITIES.length);
  });

  it("gives up with null when the browser cannot encode", async () => {
    expect(await encodeUnderLimit(async () => null, PHOTO_MAX_BYTES)).toBeNull();
  });
});
