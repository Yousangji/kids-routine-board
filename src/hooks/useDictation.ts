"use client";

import { useCallback, useReducer } from "react";
import { draftReducer, EMPTY_DRAFT, type DraftField, type DraftState } from "@/lib/reading/draft";
import { useDictationSession } from "./useDictationSession";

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
  const stopped = useCallback(() => dispatch({ type: "stop" }), []);
  const session = useDictationSession(stopped);

  const toggle = useCallback(
    (field: DraftField) => {
      if (draft.listening === field && session.running()) {
        session.stop();
        return;
      }
      dispatch({ type: "start", field });
      session.start({
        onInterim: (text) => dispatch({ type: "interim", text }),
        onFinal: (text) => dispatch({ type: "final", text }),
        onProblem: (problem) => dispatch({ type: "problem", problem }),
        onEnd: stopped,
      });
    },
    [draft.listening, session, stopped],
  );

  const edit = useCallback((field: DraftField, text: string) => dispatch({ type: "edit", field, text }), []);

  const clear = useCallback(() => {
    session.cancel();
    dispatch({ type: "clear" });
  }, [session]);

  return { supported: session.supported, draft, toggle, edit, clear };
}
