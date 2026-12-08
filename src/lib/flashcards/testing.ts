import { asRoutineDay } from "@/lib/day/seoulDay";
import type { FlashcardCard, FlashcardRemove, FlashcardReview, ReviewResult } from "./types";

/** Builders for tests. Not imported by app code. */
let counter = 0;

const minuteToIso = (minute: number): string => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
const uuid = (series: number | string): string => {
  counter += 1;
  return `00000000-0000-4000-${series}000-${String(counter).padStart(12, "0")}`;
};

export function koCard(day: string, minute = 0, word = "사과", id?: string): FlashcardCard {
  return { id: id ?? uuid(8), day: asRoutineDay(day), kind: "card", lang: "ko", word, meaning: null, picture: "drawn", occurredAt: minuteToIso(minute) };
}

export function enCard(day: string, minute = 0, word = "apple", meaning = "사과", id?: string): FlashcardCard {
  return { id: id ?? uuid(8), day: asRoutineDay(day), kind: "card", lang: "en", word, meaning, picture: "drawn", occurredAt: minuteToIso(minute) };
}

export function photoCard(day: string, minute = 0, word = "사과", id?: string): FlashcardCard {
  return { ...koCard(day, minute, word, id), picture: "photo" };
}

export function review(card: FlashcardCard, day: string, result: ReviewResult, minute = 0): FlashcardReview {
  return { id: uuid(9), day: asRoutineDay(day), kind: "review", cardId: card.id, result, occurredAt: minuteToIso(minute) };
}

export function removal(card: FlashcardCard, day: string, minute = 0): FlashcardRemove {
  return { id: uuid("a"), day: asRoutineDay(day), kind: "remove", cardId: card.id, occurredAt: minuteToIso(minute) };
}
