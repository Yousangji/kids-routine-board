import type { FlashcardLang } from "@/lib/flashcards/types";
import { MEANING_MAX, WORD_MAX } from "@/lib/flashcards/text";

/** The picture of a card. `attempt` is added only after a failure, so a retry is a new request and not the failed one again. */
export const pictureUrl = (cardId: string, attempt = 0): string =>
  attempt === 0 ? `/api/flashcards/${cardId}/picture` : `/api/flashcards/${cardId}/picture?attempt=${attempt}`;

export const LANG_LABEL: Readonly<Record<FlashcardLang, string>> = { ko: "한글", en: "English" };

export const cardsLeft = (count: number): string => `오늘 남은 카드 ${count}장`;

export const DONE_TITLE = "오늘 카드는 다 했어요";
export const NO_CARDS_TITLE = "아직 카드가 없어요";
export const NO_CARDS_HINT = "아래에서 단어를 넣어 주세요.";
export const nextCardText = (when: string): string => `다음 카드는 ${when} 만나요.`;

export const FIELD_WORDS = {
  word: { label: "단어", placeholder: "예: 사과, apple", max: WORD_MAX },
  meaning: { label: "한글 뜻", placeholder: "예: 사과", max: MEANING_MAX },
} as const;
