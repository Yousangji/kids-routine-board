import { AUDIO_MAX_SECONDS, VIDEO_MAX_BYTES, type MediaRefusal } from "@/lib/diary/media";
import type { FailReason, UploadStep } from "@/lib/diary/mediaFlow";
import type { RecordProblem } from "@/lib/client/audioRecorder";

const MEGABYTE = 1024 * 1024;

/** What the voice and video area of the day sheet says. */
export const MEDIA_WORDS = {
  area: "목소리와 영상",
  voice: "목소리 남기기",
  video: "영상 남기기",
  stop: "다 했어요",
  cancel: "그만두기",
  retry: "다시 올리기",
  dismiss: "그만두기",
  remove: "지우기",
  confirmRemove: { audio: "이 목소리를 지울까요?", video: "이 영상을 지울까요?" },
  confirmYes: "지울래요",
  confirmNo: "그만두기",
  removeFailed: "지우지 못했어요. 잠시 뒤에 다시 해 보세요.",
  busyElsewhere: "다른 날의 목소리나 영상을 올리는 중이에요.",
  recordingLimit: `${AUDIO_MAX_SECONDS / 60}분까지 녹음할 수 있어요.`,
  kind: { audio: "목소리", video: "영상" },
  play: { audio: "듣기", video: "보기" },
  close: "닫기",
} as const;

/** "모두 6개", shown above a list of two or more. */
export const countText = (count: number): string => `모두 ${count}개`;

const pad = (n: number): string => String(n).padStart(2, "0");

/** 72 seconds is "1:12". */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;

export const recordingText = (seconds: number): string => `녹음하는 중이에요 ${clock(seconds)}`;

const UPLOADING: Readonly<Record<UploadStep, (percent: number) => string>> = {
  start: () => "올릴 준비를 하고 있어요",
  put: (percent) => `올리는 중이에요 ${percent}%`,
  complete: () => "잘 올라갔는지 보는 중이에요",
};

export const uploadingText = (step: UploadStep, progress: number): string => UPLOADING[step](Math.round(progress * 100));

/** Why an upload stopped, said so a parent knows what to do. */
export const FAIL_TEXT: Readonly<Record<FailReason, string>> = {
  offline: "인터넷이 끊겨서 올리지 못했어요.",
  server: "올리지 못했어요. 잠시 뒤에 다시 해 보세요.",
  refused: "이 파일은 올릴 수 없어요.",
  incomplete: "아직 다 올라가지 않았어요.",
  unauthorized: "잠금을 다시 풀어 주세요.",
};

/** A refused upload will be refused again, so it only offers to be given up. */
export const CAN_RETRY: Readonly<Record<FailReason, boolean>> = { offline: true, server: true, incomplete: true, refused: false, unauthorized: true };

export const RECORD_PROBLEM_TEXT: Readonly<Record<RecordProblem, string>> = {
  denied: "마이크를 쓸 수 없어요. 설정에서 마이크를 허용해 주세요.",
  failed: "녹음을 시작하지 못했어요.",
};

export const REFUSAL_TEXT: Readonly<Record<MediaRefusal, string>> = {
  too_big: `영상이 너무 커요. ${VIDEO_MAX_BYTES / MEGABYTE}MB보다 작은 영상을 골라 주세요.`,
  type: "이 영상은 올릴 수 없어요. 다른 영상을 골라 주세요.",
  empty: "비어 있는 영상이에요. 다른 영상을 골라 주세요.",
};

const timeFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit", hour12: true });

/** "오후 3:20", the time a voice or video was left. */
export const leftAt = (instant: string): string => timeFormat.format(new Date(instant));
