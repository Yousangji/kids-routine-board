import { DIARY_MAX } from "@/lib/diary/rules";

/** What the diary box in the day sheet says. */
export const DIARY_WORDS = {
  /** The heading, which is also the text box's label. */
  heading: { today: "오늘의 일기", past: "이날의 일기" },
  placeholder: "있었던 일을 말하거나 써 주세요",
  mic: "일기 말하기",
  save: "남기기",
  saved: "남겼어요",
  limit: `${DIARY_MAX}자까지 쓸 수 있어요`,
} as const;

/** What a screen reader adds to a day that has a diary. */
export const DIARY_SPOKEN = "일기 있음";
