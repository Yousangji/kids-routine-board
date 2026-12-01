import { LINE_MAX, TITLE_MAX } from "@/lib/reading/text";
import type { DictationProblem } from "@/lib/reading/types";
import type { DraftField } from "@/lib/reading/draft";

/** What the form says when the microphone does not give words. One sentence for each problem. */
export const PROBLEM_TEXT: Readonly<Record<DictationProblem, string>> = {
  unsupported: "이 기기에서는 말하기를 쓸 수 없어요. 상자를 눌러서 써 주세요.",
  denied: "마이크를 쓸 수 없어요. 설정에서 마이크를 허용해 주세요.",
  "no-speech": "목소리가 들리지 않았어요. 마이크를 다시 눌러서 말해 주세요.",
  network: "인터넷이 불안정해서 듣지 못했어요. 잠시 뒤에 다시 해 주세요.",
  failed: "잘 듣지 못했어요. 마이크를 다시 눌러 주세요.",
};

export const KEYBOARD_NOTE = "상자를 누르고 키보드의 마이크를 눌러서 말해도 돼요.";

const TITLE_PLACEHOLDER = "어떤 책을 읽었나요?";

/** Shown once today has a book, so it is clear that more can be added. */
export const ANOTHER_TITLE_PLACEHOLDER = "또 어떤 책을 읽었나요?";
export const ANOTHER_BOOK_NOTE = "한 권 더 읽었으면 또 남겨 주세요.";

export const bookCount = (count: number): string => `${count}권`;

export const FIELD_WORDS: Readonly<
  Record<DraftField, { readonly label: string; readonly placeholder: string; readonly max: number }>
> = {
  title: { label: "책 제목", placeholder: TITLE_PLACEHOLDER, max: TITLE_MAX },
  line: { label: "한 줄 이야기", placeholder: "한 줄로 말해 주세요", max: LINE_MAX },
};
