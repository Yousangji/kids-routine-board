"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { KEYBOARD_NOTE, PROBLEM_TEXT } from "@/components/dictation/dictationWords";
import { useDiaryDraft } from "@/hooks/useDiaryDraft";
import { canSave, diaryDraftReducer, shownText } from "@/lib/diary/draft";
import { isDiaryTextValid } from "@/lib/diary/rules";
import { normalizeText } from "@/lib/reading/text";
import { DIARY_WORDS } from "./diaryWords";
import "../reading/reading.css";

type Props = {
  readonly when: "today" | "past";
  /** The day's saved diary, empty when it has none. The box opens on it. */
  readonly saved: string;
  /** Writes the day's diary. Returns false when the text is not acceptable. */
  readonly onWrite: (text: string) => boolean;
};

/**
 * The diary box of the day sheet: a text box with a microphone, and a button that leaves the diary. Speech is
 * added after what is written, and every listening starts from a tap on the microphone. A diary that was changed
 * and not left is left when the box goes away, so closing the sheet never loses words.
 */
export function DayDiary({ when, saved, onWrite }: Props) {
  const { draft, supported, toggle, edit } = useDiaryDraft(saved);
  const [notice, setNotice] = useState(false);
  const inputId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const hintId = `${inputId}-hint`;

  const tooLong = !isDiaryTextValid(normalizeText(draft.text));
  const showLimit = tooLong || draft.cutOff;
  const savable = canSave(draft, saved);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!savable || !onWrite(draft.text)) return;
    setNotice(true);
    // The button turns itself off once the text is left: the focus goes back to the box, not out of the sheet.
    input.current?.focus();
  };

  // What to leave when the box goes away: the words so far, once listening has ended, if they are worth leaving.
  const leaving = useRef<{ readonly text: string | null; readonly write: Props["onWrite"] }>({ text: null, write: onWrite });
  useEffect(() => {
    const settled = diaryDraftReducer(draft, { type: "stop" });
    leaving.current = { text: canSave(settled, saved) ? settled.text : null, write: onWrite };
  });
  useEffect(
    () => () => {
      const { text, write } = leaving.current;
      if (text !== null) write(text);
    },
    [],
  );

  return (
    <form className="day-diary" onSubmit={submit} data-testid="day-diary">
      <div className="reading-row day-diary__row" data-listening={draft.listening} data-primary={supported && normalizeText(draft.text) === ""}>
        <div className="reading-row__field">
          <h3 className="day-diary__title">
            <label htmlFor={inputId}>{DIARY_WORDS.heading[when]}</label>
          </h3>
          <textarea
            id={inputId}
            ref={input}
            className="reading-row__input day-diary__input"
            rows={3}
            placeholder={DIARY_WORDS.placeholder}
            value={shownText(draft)}
            readOnly={draft.listening}
            aria-invalid={tooLong}
            aria-describedby={showLimit ? hintId : undefined}
            onChange={(event) => {
              setNotice(false);
              edit(event.target.value);
            }}
          />
          {showLimit ? (
            <p className="reading-row__hint" id={hintId}>
              {DIARY_WORDS.limit}
            </p>
          ) : null}
        </div>
        {supported ? (
          <button
            type="button"
            className="reading-row__mic"
            aria-pressed={draft.listening}
            aria-label={DIARY_WORDS.mic}
            onClick={() => {
              setNotice(false);
              toggle();
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pictures/mic.svg" alt="" width={40} height={40} draggable={false} />
            <span className="reading-row__mic-word" aria-hidden="true">
              {draft.listening ? "듣는 중" : "말하기"}
            </span>
          </button>
        ) : null}
      </div>
      <div className="reading-form__foot">
        <div className="reading-form__says">
          <p className="reading-form__problem" role="status" data-problem={draft.problem ?? undefined}>
            {draft.problem ? PROBLEM_TEXT[draft.problem] : null}
          </p>
          <p className="day-diary__saved" role="status">
            {notice && !savable ? DIARY_WORDS.saved : null}
          </p>
          {!supported ? <p className="reading-form__note">{KEYBOARD_NOTE}</p> : null}
        </div>
        <button type="submit" className="reading-form__save day-diary__save" disabled={!savable}>
          {DIARY_WORDS.save}
        </button>
      </div>
    </form>
  );
}
