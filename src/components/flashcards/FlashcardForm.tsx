"use client";

import { useState, type FormEvent } from "react";
import { MEANING_MAX, normalizeText, textLength, WORD_MAX } from "@/lib/flashcards/text";
import type { FlashcardLang } from "@/lib/flashcards/types";
import { FlashcardPhotoField } from "./FlashcardPhotoField";
import { FIELD_WORDS, LANG_LABEL } from "./flashcardWords";

type Props = {
  /** Adds a card, with the chosen photo as its picture when there is one. Returns false when the text is not acceptable. */
  readonly onAdd: (lang: FlashcardLang, word: string, meaning: string, photo?: Blob) => boolean;
};

const LANGS: readonly FlashcardLang[] = ["ko", "en"];

const fits = (text: string, max: number): boolean => text !== "" && textLength(text) <= max;

/** The parent adds a word: its language, the word, and for an English word its Korean meaning. */
export function FlashcardForm({ onAdd }: Props) {
  const [lang, setLang] = useState<FlashcardLang>("ko");
  const [word, setWord] = useState("");
  const [meaning, setMeaning] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [shrinking, setShrinking] = useState(false);

  const needsMeaning = lang === "en";
  const canAdd = !shrinking && fits(normalizeText(word), WORD_MAX) && (!needsMeaning || fits(normalizeText(meaning), MEANING_MAX));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canAdd || !onAdd(lang, word, meaning, photo ?? undefined)) return;
    setWord("");
    setMeaning("");
    setPhoto(null);
  };

  return (
    <form className="flash-form stamp-card" onSubmit={submit} aria-labelledby="flash-form-title">
      <h2 className="stamp-card__title" id="flash-form-title">
        단어 넣기
      </h2>
      <div className="flash-form__row">
        <fieldset className="flash-form__langs">
          <legend className="flash-form__label">언어</legend>
          {LANGS.map((option) => (
            <label key={option} className="flash-form__lang">
              <input type="radio" name="flash-lang" value={option} checked={lang === option} onChange={() => setLang(option)} />
              <span className="flash-form__lang-label">{LANG_LABEL[option]}</span>
            </label>
          ))}
        </fieldset>
        <div className="flash-form__field">
          <label className="flash-form__label" htmlFor="flash-word">
            {FIELD_WORDS.word.label}
          </label>
          <input
            id="flash-word"
            className="flash-form__input"
            type="text"
            lang={lang}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint={needsMeaning ? "next" : "done"}
            placeholder={FIELD_WORDS.word.placeholder}
            value={word}
            onChange={(event) => setWord(event.target.value)}
          />
        </div>
        {needsMeaning ? (
          <div className="flash-form__field">
            <label className="flash-form__label" htmlFor="flash-meaning">
              {FIELD_WORDS.meaning.label}
            </label>
            <input
              id="flash-meaning"
              className="flash-form__input"
              type="text"
              autoComplete="off"
              enterKeyHint="done"
              placeholder={FIELD_WORDS.meaning.placeholder}
              value={meaning}
              onChange={(event) => setMeaning(event.target.value)}
            />
          </div>
        ) : null}
        <FlashcardPhotoField photo={photo} onChange={setPhoto} onBusy={setShrinking} />
        <button type="submit" className="flash-form__add" disabled={!canAdd}>
          추가
        </button>
      </div>
    </form>
  );
}
