import { describe, expect, it } from "vitest";
import { AUDIO_MAX_BYTES, VIDEO_MAX_BYTES } from "@/lib/diary/media";
import { startMediaBodySchema } from "./mediaSchemas";

const good = { id: "00000000-0000-4000-8000-000000000001", day: "2026-11-24", kind: "audio", mimeType: "audio/mp4", bytes: 1000 };

describe("startMediaBodySchema", () => {
  it("accepts a well-formed body", () => {
    expect(startMediaBodySchema.safeParse(good).success).toBe(true);
  });

  it.each([
    ["a type from the other kind", { ...good, mimeType: "video/mp4" }],
    ["an unknown type", { ...good, mimeType: "application/zip" }],
    ["no bytes", { ...good, bytes: 0 }],
    ["a fraction of a byte", { ...good, bytes: 1.5 }],
    ["an audio over its limit", { ...good, bytes: AUDIO_MAX_BYTES + 1 }],
    ["a video over its limit", { ...good, kind: "video", mimeType: "video/mp4", bytes: VIDEO_MAX_BYTES + 1 }],
    ["a bad id", { ...good, id: "not-a-uuid" }],
    ["a day that is not real", { ...good, day: "2026-02-31" }],
    ["an unknown kind", { ...good, kind: "image" }],
  ])("refuses %s", (_name, body) => {
    expect(startMediaBodySchema.safeParse(body).success).toBe(false);
  });

  it("lets a video be larger than an audio may be", () => {
    expect(startMediaBodySchema.safeParse({ ...good, kind: "video", mimeType: "video/mp4", bytes: AUDIO_MAX_BYTES + 1 }).success).toBe(true);
  });
});
