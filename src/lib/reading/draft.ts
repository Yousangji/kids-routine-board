import { cleanTranscript, isLineValid, isTitleValid, normalizeText } from "./text";
import type { DictationProblem } from "@/lib/client/dictation";

export type DraftField = "title" | "line";

/** The form for one note. `listening` names the field the microphone is feeding, if any. */
export type DraftState = {
  readonly title: string;
  readonly line: string;
  readonly listening: DraftField | null;
  /** Words heard so far that are not final yet. Shown in the listening field. */
  readonly interim: string;
  readonly problem: DictationProblem | null;
};

export type DraftAction =
  | { readonly type: "start"; readonly field: DraftField }
  | { readonly type: "interim"; readonly text: string }
  | { readonly type: "final"; readonly text: string }
  | { readonly type: "stop" }
  | { readonly type: "problem"; readonly problem: DictationProblem }
  | { readonly type: "edit"; readonly field: DraftField; readonly text: string }
  | { readonly type: "clear" };

export const EMPTY_DRAFT: DraftState = { title: "", line: "", listening: null, interim: "", problem: null };

export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  switch (action.type) {
    case "start":
      return { ...state, listening: action.field, interim: "", problem: null };
    case "interim":
      return state.listening ? { ...state, interim: action.text } : state;
    case "final": {
      if (!state.listening) return state;
      const text = cleanTranscript(action.text);
      // An empty result keeps what the field had.
      return { ...state, [state.listening]: text === "" ? state[state.listening] : text, interim: "" };
    }
    case "stop": {
      // Some recognisers end without a final result. Words already on screen must not vanish.
      const heard = cleanTranscript(state.interim);
      const kept = state.listening && heard !== "" ? { [state.listening]: heard } : {};
      return { ...state, ...kept, listening: null, interim: "" };
    }
    case "problem":
      return { ...state, listening: null, interim: "", problem: action.problem };
    case "edit":
      // The field being dictated belongs to the microphone until listening ends.
      return state.listening === action.field ? state : { ...state, [action.field]: action.text, problem: null };
    case "clear":
      return EMPTY_DRAFT;
  }
}

/** The text a field shows: the live words while it is being dictated, otherwise what it holds. */
export function shownText(state: DraftState, field: DraftField): string {
  return state.listening === field && state.interim !== "" ? state.interim : state[field];
}

/** Listening has ended, and both fields are filled and inside their limits once trimmed. */
export function canSave(state: DraftState): boolean {
  return state.listening === null && isTitleValid(normalizeText(state.title)) && isLineValid(normalizeText(state.line));
}

/** The field whose microphone should look primary: the first empty one. */
export function nextField(state: DraftState): DraftField {
  return normalizeText(state.title) === "" ? "title" : "line";
}
