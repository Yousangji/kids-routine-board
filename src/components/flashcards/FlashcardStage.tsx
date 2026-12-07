"use client";

import { useState } from "react";
import type { FlashcardsApi } from "@/hooks/useFlashcards";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { comesBackText, nextDueDay } from "@/lib/flashcards/dueText";
import type { FlashcardCard, ReviewResult } from "@/lib/flashcards/types";
import { FlashcardCardView } from "./FlashcardCardView";
import { cardsLeft, DONE_TITLE, nextCardText, NO_CARDS_HINT, NO_CARDS_TITLE } from "./flashcardWords";

type Props = {
  readonly flashcards: Pick<FlashcardsApi, "status" | "deck" | "session" | "answer">;
  readonly today: RoutineDay;
};

/** Today's session: the card to show, how many are left, and when the next one comes back once all are done. */
export function FlashcardStage({ flashcards, today }: Props) {
  // Counts the answers given, so the same card shown again (missed, and the only one left) starts on its picture.
  const [round, setRound] = useState(0);
  const current = flashcards.session[0];

  const answer = (card: FlashcardCard, result: ReviewResult) => {
    flashcards.answer(card, result);
    setRound((count) => count + 1);
  };

  if (!current) {
    const next = nextDueDay(flashcards.deck);
    const loading = flashcards.status === "loading" && flashcards.deck.length === 0;
    return (
      <section className="flash-stage flash-empty" aria-label="오늘의 카드" data-testid="flash-empty">
        {loading ? (
          <p className="flash-empty__title" role="status">
            불러오는 중…
          </p>
        ) : flashcards.deck.length === 0 ? (
          <>
            <p className="flash-empty__title">{NO_CARDS_TITLE}</p>
            <p className="flash-empty__line">{NO_CARDS_HINT}</p>
          </>
        ) : (
          <>
            <p className="flash-empty__title">{DONE_TITLE}</p>
            {next ? <p className="flash-empty__line">{nextCardText(comesBackText(next, today))}</p> : null}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="flash-stage" aria-label="오늘의 카드">
      <p className="flash-stage__left" role="status" data-testid="flash-left">
        {cardsLeft(flashcards.session.length)}
      </p>
      <FlashcardCardView key={`${current.card.id}-${round}`} card={current.card} onAnswer={(result) => answer(current.card, result)} />
    </section>
  );
}
