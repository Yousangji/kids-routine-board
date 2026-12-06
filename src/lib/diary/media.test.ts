import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { AUDIO_MAX_BYTES, baseMimeType, canAddMediaOn, extensionFor, mediaFileName, refuseMedia, VIDEO_MAX_BYTES } from "./media";

describe("refuseMedia", () => {
  it("accepts an allowed type up to its limit", () => {
    expect(refuseMedia("audio", { size: AUDIO_MAX_BYTES, type: "audio/mp4" })).toBeNull();
    expect(refuseMedia("video", { size: VIDEO_MAX_BYTES, type: "video/quicktime" })).toBeNull();
  });

  it("refuses one byte over the limit of its own kind", () => {
    expect(refuseMedia("audio", { size: AUDIO_MAX_BYTES + 1, type: "audio/mp4" })).toBe("too_big");
    expect(refuseMedia("video", { size: VIDEO_MAX_BYTES + 1, type: "video/mp4" })).toBe("too_big");
    expect(refuseMedia("video", { size: AUDIO_MAX_BYTES + 1, type: "video/mp4" })).toBeNull();
  });

  it("refuses an empty file and a type the kind does not take", () => {
    expect(refuseMedia("audio", { size: 0, type: "audio/mp4" })).toBe("empty");
    expect(refuseMedia("video", { size: 10, type: "audio/mp4" })).toBe("type");
    expect(refuseMedia("video", { size: 10, type: "" })).toBe("type");
  });

  it("ignores the codec a recorder adds to the type", () => {
    expect(baseMimeType("Audio/WebM;codecs=opus")).toBe("audio/webm");
    expect(refuseMedia("audio", { size: 10, type: "audio/webm;codecs=opus" })).toBeNull();
  });
});

describe("file names", () => {
  it("names the Drive file after the day, kind and id, with the extension of its type", () => {
    const day = asRoutineDay("2026-11-24");
    expect(mediaFileName(day, "audio", "abc", "audio/webm;codecs=opus")).toBe("2026-11-24-audio-abc.webm");
    expect(mediaFileName(day, "video", "abc", "video/quicktime")).toBe("2026-11-24-video-abc.mov");
    expect(extensionFor("video", "audio/mp4")).toBeUndefined();
  });
});

describe("canAddMediaOn", () => {
  it("follows the text diary: today and past days, not days to come", () => {
    const today = asRoutineDay("2026-11-25");
    expect(canAddMediaOn(today, today)).toBe(true);
    expect(canAddMediaOn(asRoutineDay("2026-11-26"), today)).toBe(false);
  });
});
