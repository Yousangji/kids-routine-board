import type { RoutineDay } from "@/lib/day/seoulDay";

export type FlashcardLang = "ko" | "en";

/** Where a card's picture comes from: the model draws it, or the parent attached a photo. */
export type CardPicture = "drawn" | "photo";

/** A word to learn, added on a day. Made on a device, so its id is a uuid. A Korean word has no meaning; an English one has its Korean meaning. */
export type FlashcardCard = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: "card";
  readonly lang: FlashcardLang;
  readonly word: string;
  readonly meaning: string | null;
  readonly picture: CardPicture;
  readonly occurredAt: string;
};

export type ReviewResult = "knew" | "missed";

/** One time the child saw a card's back and said whether the word came to mind. `day` is the day of the review. */
export type FlashcardReview = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: "review";
  readonly cardId: string;
  readonly result: ReviewResult;
  readonly occurredAt: string;
};

/** Takes a card back. `day` is the day it was removed. */
export type FlashcardRemove = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: "remove";
  readonly cardId: string;
  readonly occurredAt: string;
};

/** The flashcard log is append-only, like reading. The deck on screen is derived from it. */
export type FlashcardEntry = FlashcardCard | FlashcardReview | FlashcardRemove;

/** Whether a card is to be shown today, or is waiting for its next day. */
export type CardStatus = "due" | "waiting";

/** A standing card with where it is in the schedule. */
export type DeckCard = {
  readonly card: FlashcardCard;
  /** Index into `REVIEW_INTERVAL_DAYS`. */
  readonly step: number;
  readonly dueDay: RoutineDay;
  readonly status: CardStatus;
};
