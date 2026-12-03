"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { isDictationSupported, startDictation, type Dictation, type DictationHandlers } from "@/lib/client/dictation";

const LANG = "ko-KR";

export type SessionEvents = Omit<DictationHandlers, "lang">;

export type DictationSession = {
  readonly supported: boolean;
  /** True while a listening has started and not yet ended. */
  readonly running: () => boolean;
  /** Starts listening, silencing an earlier session first. Call it from the tap itself. */
  readonly start: (events: SessionEvents) => void;
  /** Asks the recogniser to finish; the words heard so far still arrive. */
  readonly stop: () => void;
  /** Ends listening and drops everything. No event is delivered afterwards. */
  readonly cancel: () => void;
};

/**
 * One microphone session at a time, for a form that fills a draft. It is cancelled when the page is hidden
 * (`onHidden` lets the form's draft know) and when the screen goes away.
 */
export function useDictationSession(onHidden: () => void): DictationSession {
  const [supported] = useState(isDictationSupported);
  const current = useRef<Dictation | null>(null);

  const session = useMemo<DictationSession>(
    () => ({
      supported,
      running: () => current.current !== null,
      start: (events) => {
        current.current?.cancel();
        // The tap handler calls this directly: Safari refuses to start speech from anywhere else.
        current.current = startDictation({
          lang: LANG,
          ...events,
          onEnd: () => {
            current.current = null;
            events.onEnd();
          },
        });
      },
      stop: () => current.current?.stop(),
      cancel: () => {
        current.current?.cancel();
        current.current = null;
      },
    }),
    [supported],
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      session.cancel();
      onHidden();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      session.cancel();
    };
  }, [session, onHidden]);

  return session;
}
