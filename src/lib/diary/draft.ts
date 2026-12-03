import type { DictationProblem } from "@/lib/client/dictation";
import { normalizeText } from "@/lib/reading/text";
import { isDiaryTextValid } from "./rules";

/** The diary box. Speech is added to the end of what is there, so it never replaces what was typed. */
export type DiaryDraft = {
  readonly text: string;
  readonly listening: boolean;
  /** Words heard so far that are not final yet. Shown after the text while listening. */
  readonly interim: string;
  readonly problem: DictationProblem | null;
  /** Words that were heard but did not fit under the limit and were left out. Cleared by the next start or edit. */
  readonly cutOff: boolean;
};

export type DiaryDraftAction =
  | { readonly type: "start" }
  | { readonly type: "interim"; readonly text: string }
  | { readonly type: "final"; readonly text: string }
  | { readonly type: "stop" }
  | { readonly type: "problem"; readonly problem: DictationProblem }
  | { readonly type: "edit"; readonly text: string }
  /** The saved text changed under the box: the box follows it only if the box still shows the old saved text. */
  | { readonly type: "saved"; readonly previous: string; readonly saved: string };

export const initialDraft = (saved: string): DiaryDraft => ({ text: saved, listening: false, interim: "", problem: null, cutOff: false });

/** `text` followed by `heard` with one space between, whichever of them is empty. */
const joined = (text: string, heard: string): string => normalizeText(`${text} ${heard}`);

/** Adds what was heard, or leaves the text alone and says so when it would not fit. */
function appended(state: DiaryDraft, heard: string): DiaryDraft {
  const words = normalizeText(heard);
  if (words === "") return state;
  const text = joined(state.text, words);
  return isDiaryTextValid(text) ? { ...state, text, cutOff: false } : { ...state, cutOff: true };
}

export function diaryDraftReducer(state: DiaryDraft, action: DiaryDraftAction): DiaryDraft {
  switch (action.type) {
    case "start":
      return { ...state, listening: true, interim: "", problem: null, cutOff: false };
    case "interim":
      return state.listening ? { ...state, interim: action.text } : state;
    case "final":
      return state.listening ? { ...appended(state, action.text), interim: "" } : state;
    case "stop":
      // Some recognisers end without a final result. Words already on screen must not vanish.
      return { ...appended(state, state.listening ? state.interim : ""), listening: false, interim: "" };
    case "problem":
      // A problem in the middle of a sentence keeps the words already on screen, like a stop does.
      return { ...appended(state, state.listening ? state.interim : ""), listening: false, interim: "", problem: action.problem };
    case "edit":
      // The box belongs to the microphone until listening ends.
      return state.listening ? state : { ...state, text: action.text, problem: null, cutOff: false };
    case "saved":
      return !state.listening && normalizeText(state.text) === action.previous ? { ...state, text: action.saved } : state;
  }
}

/** What the box shows: the text, with the live words after it while listening. */
export const shownText = (state: DiaryDraft): string =>
  state.listening && state.interim !== "" ? joined(state.text, state.interim) : state.text;

/** The draft differs from what is saved, once spaces are tidied the way saving does. */
export const isDirty = (draft: DiaryDraft, saved: string): boolean => normalizeText(draft.text) !== saved;

/** Listening has ended, the text is inside the limit, and it differs from what is saved. Erasing counts: empty text is fine. */
export const canSave = (draft: DiaryDraft, saved: string): boolean =>
  !draft.listening && isDiaryTextValid(normalizeText(draft.text)) && isDirty(draft, saved);
