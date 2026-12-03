import { LINE_MAX, TITLE_MAX } from "@/lib/reading/text";
import type { DraftField } from "@/lib/reading/draft";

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
