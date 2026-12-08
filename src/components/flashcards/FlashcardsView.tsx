"use client";

import type { FlashcardsApi } from "@/hooks/useFlashcards";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { FlashcardForm } from "./FlashcardForm";
import { FlashcardList } from "./FlashcardList";
import { FlashcardStage } from "./FlashcardStage";
import "../history/history.css";
import "./flashcards.css";
import "./flashcardsParent.css";
import "./flashcardsPhoto.css";

type Props = {
  readonly flashcards: FlashcardsApi;
  readonly today: RoutineDay;
};

/** The 단어 tab: today's cards for the child, and the parent's form and list beside or below them. */
export function FlashcardsView({ flashcards, today }: Props) {
  return (
    <section className="flashcards" aria-label="단어">
      <FlashcardStage flashcards={flashcards} today={today} />
      <div className="flashcards__parent">
        <FlashcardForm onAdd={flashcards.add} />
        {flashcards.unsaved > 0 ? (
          <p className="history__note" role="status">
            이 기기에 아직 저장하지 못한 기록이 {flashcards.unsaved}개 있어요. 다시 해 볼게요.
          </p>
        ) : null}
        <FlashcardList flashcards={flashcards} today={today} />
      </div>
    </section>
  );
}
