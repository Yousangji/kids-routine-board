"use client";

import type { FlashcardsApi } from "@/hooks/useFlashcards";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { comesBackText } from "@/lib/flashcards/dueText";
import { FlashcardPicture } from "./FlashcardPicture";
import { LANG_LABEL } from "./flashcardWords";

type Props = {
  readonly flashcards: Pick<FlashcardsApi, "status" | "deck" | "remove">;
  readonly today: RoutineDay;
};

/** Every card that stands, with its picture, the day it comes back, and a way to take it away. It scrolls inside its card. */
export function FlashcardList({ flashcards, today }: Props) {
  return (
    <section className="flash-list stamp-card" aria-label="모든 카드">
      {flashcards.status === "failed" ? (
        <p className="history__note" role="status">
          서버에서 단어를 가져오지 못했어요. 이 기기에서 남긴 것만 보여요.
        </p>
      ) : null}
      {flashcards.deck.length === 0 && flashcards.status !== "loading" ? <p className="flash-list__empty">아직 넣은 단어가 없어요.</p> : null}
      <ul className="flash-list__scroll" data-testid="flash-list">
        {flashcards.deck.map(({ card, dueDay, status }) => (
          <li className="flash-item" key={card.id} data-testid="flash-item" data-status={status}>
            <FlashcardPicture cardId={card.id} picture={card.picture} size="thumb" />
            <div className="flash-item__text">
              <strong className="flash-item__word" lang={card.lang}>
                {card.word}
              </strong>
              <span className="flash-item__meta">
                {LANG_LABEL[card.lang]}
                {card.meaning ? ` · ${card.meaning}` : ""}
              </span>
              <span className="flash-item__due">만나는 날 · {comesBackText(dueDay, today)}</span>
            </div>
            <button type="button" className="flash-item__remove" aria-label={`${card.word} 지우기`} onClick={() => flashcards.remove(card)}>
              지우기
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
