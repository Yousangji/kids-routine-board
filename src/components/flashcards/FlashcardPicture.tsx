"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useLocalPhoto } from "@/hooks/useLocalPhoto";
import type { CardPicture } from "@/lib/flashcards/types";
import { PICTURE_WORDS, pictureUrl } from "./flashcardWords";

type Props = {
  readonly cardId: string;
  readonly picture: CardPicture;
  /** A thumbnail is small and silent: no words and no retry button on it. */
  readonly size: "card" | "thumb";
};

type State = "loading" | "ready" | "failed";

/**
 * A picture that does not come is asked for again by itself after these waits, before the card says it has none.
 * A word added a moment ago is the usual case: its picture is asked for before the server has the word.
 */
const AUTO_RETRY_DELAYS_MS = [1500, 4000] as const;

/**
 * The picture of a card, shown only through an <img>, so a drawing can never run in the page. While it is drawn the
 * place is held by a calm placeholder; if it cannot be drawn the placeholder stays, with a way to ask again. The
 * card can be flipped and answered either way, so nothing here blocks the child. A parent's photo still held on this
 * device is shown from here and not asked for; once it is gone from the device the server's copy is shown.
 */
export function FlashcardPicture({ cardId, picture, size }: Props) {
  const local = useLocalPhoto(cardId, picture);
  const words = PICTURE_WORDS[picture];
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>("loading");

  const autoTries = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const retry = (event: MouseEvent) => {
    // The card is flipped by a tap on it; asking again is not a flip.
    event.stopPropagation();
    autoTries.current = 0;
    setState("loading");
    setAttempt((current) => current + 1);
  };

  const onError = () => {
    const delay = AUTO_RETRY_DELAYS_MS[autoTries.current];
    if (delay === undefined) return setState("failed");
    autoTries.current += 1;
    timer.current = setTimeout(() => setAttempt((current) => current + 1), delay);
  };

  return (
    <div className="flash-picture" data-size={size} data-state={state} data-source={picture}>
      {local === undefined ? null : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          loading={size === "thumb" ? "lazy" : "eager"}
          // A new attempt is a new element, so a failed image is not kept.
          key={attempt}
          ref={(image) => {
            // An image the browser already holds is complete before React listens for it.
            if (image?.complete && image.naturalWidth > 0) setState("ready");
          }}
          src={local ?? pictureUrl(cardId, attempt)}
          alt=""
          draggable={false}
          onLoad={() => setState("ready")}
          onError={onError}
        />
      )}
      {size === "card" && state !== "ready" ? (
        <div className="flash-picture__wait" role="status">
          <span className="flash-picture__say">{state === "failed" ? words.failed : words.waiting}</span>
          {state === "failed" ? (
            <button type="button" className="flash-picture__retry" onClick={retry}>
              {words.retry}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
