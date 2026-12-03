"use client";

import type { FormEvent } from "react";
import { useDictation } from "@/hooks/useDictation";
import { canSave, nextField, shownText, type DraftField, type DraftState } from "@/lib/reading/draft";
import { normalizeText, textLength } from "@/lib/reading/text";
import { KEYBOARD_NOTE, PROBLEM_TEXT } from "@/components/dictation/dictationWords";
import { ANOTHER_BOOK_NOTE, ANOTHER_TITLE_PLACEHOLDER, bookCount, FIELD_WORDS } from "./readingWords";

type Props = {
  /** Saves a note. Returns false when the text is not acceptable. */
  readonly onSave: (title: string, line: string) => boolean;
  /** Books already left for today. */
  readonly todayCount: number;
};

type RowProps = {
  readonly field: DraftField;
  readonly draft: DraftState;
  readonly supported: boolean;
  readonly placeholder: string;
  readonly onEdit: (field: DraftField, text: string) => void;
  readonly onMic: (field: DraftField) => void;
};

function ReadingRow({ field, draft, supported, placeholder, onEdit, onMic }: RowProps) {
  const words = FIELD_WORDS[field];
  const listening = draft.listening === field;
  const tooLong = textLength(normalizeText(draft[field])) > words.max;
  const inputId = `reading-${field}`;
  return (
    <div className="reading-row" data-field={field} data-listening={listening} data-primary={supported && nextField(draft) === field}>
      <div className="reading-row__field">
        <label className="reading-row__label" htmlFor={inputId}>
          {words.label}
        </label>
        <input
          id={inputId}
          className="reading-row__input"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={placeholder}
          value={shownText(draft, field)}
          readOnly={listening}
          aria-invalid={tooLong}
          aria-describedby={tooLong ? `${inputId}-hint` : undefined}
          onChange={(event) => onEdit(field, event.target.value)}
        />
        {tooLong ? (
          <p className="reading-row__hint" id={`${inputId}-hint`}>
            {words.max}자까지 쓸 수 있어요
          </p>
        ) : null}
      </div>
      {supported ? (
        <button
          type="button"
          className="reading-row__mic"
          aria-pressed={listening}
          aria-label={`${words.label} 말하기`}
          onClick={() => onMic(field)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pictures/mic.svg" alt="" width={40} height={40} draggable={false} />
          <span className="reading-row__mic-word" aria-hidden="true">
            {listening ? "듣는 중" : "말하기"}
          </span>
        </button>
      ) : null}
    </div>
  );
}

/** "오늘 읽은 책": two rows, each a real text box with its own microphone. Every listening starts from a tap on its microphone. */
export function ReadingForm({ onSave, todayCount }: Props) {
  const dictation = useDictation();
  const { draft, supported } = dictation;

  const more = todayCount > 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSave(draft) && onSave(draft.title, draft.line)) dictation.clear();
  };

  return (
    <form className="reading-form stamp-card" onSubmit={submit} aria-labelledby="reading-form-title">
      <div className="reading-form__head">
        <h2 className="stamp-card__title" id="reading-form-title">
          오늘 읽은 책
        </h2>
        {more ? (
          <>
            {/* The tally is the part that changes, so it is the live region; the hint is plain text. */}
            <span className="reading-form__count" role="status" data-testid="reading-count">
              {bookCount(todayCount)}
            </span>
            <p className="reading-form__more">{ANOTHER_BOOK_NOTE}</p>
          </>
        ) : null}
      </div>
      <ReadingRow
        field="title"
        draft={draft}
        supported={supported}
        placeholder={more ? ANOTHER_TITLE_PLACEHOLDER : FIELD_WORDS.title.placeholder}
        onEdit={dictation.edit}
        onMic={dictation.toggle}
      />
      <ReadingRow
        field="line"
        draft={draft}
        supported={supported}
        placeholder={FIELD_WORDS.line.placeholder}
        onEdit={dictation.edit}
        onMic={dictation.toggle}
      />
      <div className="reading-form__foot">
        <div className="reading-form__says">
          <p className="reading-form__problem" role="status" data-problem={draft.problem ?? undefined}>
            {draft.problem ? PROBLEM_TEXT[draft.problem] : null}
          </p>
          {!supported ? <p className="reading-form__note">{KEYBOARD_NOTE}</p> : null}
        </div>
        <button type="submit" className="reading-form__save" disabled={!canSave(draft)}>
          남기기
        </button>
      </div>
    </form>
  );
}
