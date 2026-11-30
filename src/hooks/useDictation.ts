"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { isDictationSupported, startDictation, type Dictation } from "@/lib/client/dictation";
import { draftReducer, EMPTY_DRAFT, type DraftField, type DraftState } from "@/lib/reading/draft";

const LANG = "ko-KR";

export type DictationApi = {
  readonly supported: boolean;
  readonly draft: DraftState;
  /** Starts listening for the field, or finishes listening if it already is. Call it from the tap itself. */
  readonly toggle: (field: DraftField) => void;
  readonly edit: (field: DraftField, text: string) => void;
  /** Empties the form and stops any listening. */
  readonly clear: () => void;
};

/** The reading form's state, with the microphone wired to it. Listening ends when the screen goes away or is hidden. */
export function useDictation(): DictationApi {
  const [draft, dispatch] = useReducer(draftReducer, EMPTY_DRAFT);
  const [supported] = useState(isDictationSupported);
  const session = useRef<Dictation | null>(null);

  const cancel = useCallback(() => {
    session.current?.cancel();
    session.current = null;
    dispatch({ type: "stop" });
  }, []);

  const toggle = useCallback(
    (field: DraftField) => {
      if (draft.listening === field && session.current) {
        session.current.stop();
        return;
      }
      session.current?.cancel();
      dispatch({ type: "start", field });
      // The tap handler calls this directly: Safari refuses to start speech from anywhere else.
      session.current = startDictation({
        lang: LANG,
        onInterim: (text) => dispatch({ type: "interim", text }),
        onFinal: (text) => dispatch({ type: "final", text }),
        onProblem: (problem) => dispatch({ type: "problem", problem }),
        onEnd: () => {
          session.current = null;
          dispatch({ type: "stop" });
        },
      });
    },
    [draft.listening],
  );

  const edit = useCallback((field: DraftField, text: string) => dispatch({ type: "edit", field, text }), []);

  const clear = useCallback(() => {
    cancel();
    dispatch({ type: "clear" });
  }, [cancel]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") cancel();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      session.current?.cancel();
      session.current = null;
    };
  }, [cancel]);

  return { supported, draft, toggle, edit, clear };
}
