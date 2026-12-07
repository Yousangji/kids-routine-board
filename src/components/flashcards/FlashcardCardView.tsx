"use client";

import { useEffect, useState } from "react";
import { speakWord, stopSpeaking } from "@/lib/client/speakWord";
import type { FlashcardCard, ReviewResult } from "@/lib/flashcards/types";
import { FlashcardPicture } from "./FlashcardPicture";

type Props = {
  readonly card: FlashcardCard;
  readonly onAnswer: (result: ReviewResult) => void;
};

/**
 * One card in play: the picture alone, then, after a tap, the word (read aloud) and the two answers. The parent
 * keys this by card and round, so every showing starts on the picture.
 */
export function FlashcardCardView({ card, onAnswer }: Props) {
  const [flipped, setFlipped] = useState(false);

  // Leaving a card, by an answer or by the day changing, silences its word.
  useEffect(() => stopSpeaking, []);

  const flip = () => {
    const next = !flipped;
    setFlipped(next);
    // Speech starts from the tap itself: iOS speaks only inside a user gesture.
    if (next) speakWord(card.word, card.lang);
    else stopSpeaking();
  };

  return (
    <div className="flash-play" data-testid="flash-play">
      {/* The whole card takes the tap, for small hands. The real controls are the buttons under it. */}
      <div className="flash-card" data-flipped={flipped} data-testid="flash-card" onClick={flip}>
        <div className="flash-card__inner">
          <div className="flash-card__face flash-card__face--front" aria-hidden={flipped}>
            <FlashcardPicture cardId={card.id} size="card" />
          </div>
          <div className="flash-card__face flash-card__face--back" aria-hidden={!flipped} data-testid="flash-back">
            <strong className="flash-card__word" lang={card.lang}>
              {card.word}
            </strong>
            {card.meaning ? <span className="flash-card__meaning">{card.meaning}</span> : null}
            <button
              type="button"
              className="flash-card__listen"
              tabIndex={flipped ? 0 : -1}
              onClick={(event) => {
                event.stopPropagation();
                speakWord(card.word, card.lang);
              }}
            >
              다시 듣기
            </button>
          </div>
        </div>
      </div>
      {flipped ? (
        <div className="flash-answers">
          <button type="button" className="flash-answer" data-result="knew" onClick={() => onAnswer("knew")}>
            알았어요
          </button>
          <button type="button" className="flash-answer" data-result="missed" onClick={() => onAnswer("missed")}>
            다시 볼래요
          </button>
        </div>
      ) : (
        <div className="flash-answers">
          <button type="button" className="flash-flip" onClick={flip}>
            뒤집어 볼래요
          </button>
        </div>
      )}
    </div>
  );
}
