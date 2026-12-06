import { canWriteDiaryOn } from "./rules";
import type { RoutineDay } from "@/lib/day/seoulDay";

export type DiaryMediaKind = "audio" | "video";

/** What the device is told about one voice or video of a day. The Drive file id never leaves the server. */
export type DiaryMedia = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: DiaryMediaKind;
  readonly mimeType: string;
  readonly occurredAt: string;
};

const MEGABYTE = 1024 * 1024;

export const AUDIO_MAX_BYTES = 30 * MEGABYTE;
export const VIDEO_MAX_BYTES = 500 * MEGABYTE;
/** A voice recorded in the app stops by itself here. */
export const AUDIO_MAX_SECONDS = 5 * 60;

type KindRules = {
  readonly maxBytes: number;
  /** The mime types a file of this kind may have, each with the extension its Drive file name gets. */
  readonly extensions: Readonly<Record<string, string>>;
};

/** One entry per kind: the limit and the allowed types. Every check and the file name read this table. */
export const MEDIA_KINDS = {
  audio: {
    maxBytes: AUDIO_MAX_BYTES,
    extensions: { "audio/mp4": "m4a", "audio/webm": "webm", "audio/aac": "aac", "audio/mpeg": "mp3" },
  },
  video: {
    maxBytes: VIDEO_MAX_BYTES,
    extensions: { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" },
  },
} as const satisfies Readonly<Record<DiaryMediaKind, KindRules>>;


/** "audio/webm;codecs=opus" is "audio/webm". Recorders add the codec; the allow-list does not care. */
export const baseMimeType = (mimeType: string): string => (mimeType.split(";")[0] ?? "").trim().toLowerCase();

/** The extension of an allowed type, or undefined when the kind does not take it. */
export function extensionFor(kind: DiaryMediaKind, mimeType: string): string | undefined {
  const extensions: Readonly<Record<string, string>> = MEDIA_KINDS[kind].extensions;
  return extensions[baseMimeType(mimeType)];
}

export const isMediaTypeAllowed = (kind: DiaryMediaKind, mimeType: string): boolean => extensionFor(kind, mimeType) !== undefined;

export const isMediaSizeAllowed = (kind: DiaryMediaKind, bytes: number): boolean =>
  Number.isSafeInteger(bytes) && bytes > 0 && bytes <= MEDIA_KINDS[kind].maxBytes;

export type MediaRefusal = "empty" | "too_big" | "type";

/** Why a file cannot be left for a day, or null when it can. Checked on the device before anything is sent. */
export function refuseMedia(kind: DiaryMediaKind, file: { readonly size: number; readonly type: string }): MediaRefusal | null {
  if (file.size <= 0) return "empty";
  if (!isMediaTypeAllowed(kind, file.type)) return "type";
  return isMediaSizeAllowed(kind, file.size) ? null : "too_big";
}

/** A voice or video follows the text diary's rule for which days take one. */
export const canAddMediaOn = canWriteDiaryOn;

/** The Drive file name: the day, the kind and the id say what it is when the parent opens the folder. */
export function mediaFileName(day: RoutineDay, kind: DiaryMediaKind, id: string, mimeType: string): string {
  return `${day}-${kind}-${id}.${extensionFor(kind, mimeType) ?? "bin"}`;
}
