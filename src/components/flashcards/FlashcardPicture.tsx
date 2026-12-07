"use client";

import { useState, type MouseEvent } from "react";
import { pictureUrl } from "./flashcardWords";

type Props = {
  readonly cardId: string;
  /** A thumbnail is small and silent: no words and no retry button on it. */
  readonly size: "card" | "thumb";
};

type State = "loading" | "ready" | "failed";

/**
 * The picture of a card, shown only through an <img>, so a drawing can never run in the page. While it is drawn the
 * place is held by a calm placeholder; if it cannot be drawn the placeholder stays, with a way to ask again. The
 * card can be flipped and answered either way, so nothing here blocks the child.
 */
export function FlashcardPicture({ cardId, size }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>("loading");

  const retry = (event: MouseEvent) => {
    // The card is flipped by a tap on it; asking again is not a flip.
    event.stopPropagation();
    setState("loading");
    setAttempt((current) => current + 1);
  };

  return (
    <div className="flash-picture" data-size={size} data-state={state}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        // A new attempt is a new element, so a failed image is not kept.
        key={attempt}
        ref={(image) => {
          // An image the browser already holds is complete before React listens for it.
          if (image?.complete && image.naturalWidth > 0) setState("ready");
        }}
        src={pictureUrl(cardId, attempt)}
        alt=""
        draggable={false}
        onLoad={() => setState("ready")}
        onError={() => setState("failed")}
      />
      {size === "card" && state !== "ready" ? (
        <div className="flash-picture__wait" role="status">
          <span className="flash-picture__say">{state === "failed" ? "그림이 아직 없어요" : "그림을 그리는 중…"}</span>
          {state === "failed" ? (
            <button type="button" className="flash-picture__retry" onClick={retry}>
              다시 그려 줘요
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
