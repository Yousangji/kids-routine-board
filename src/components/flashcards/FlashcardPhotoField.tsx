"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { shrinkPhoto } from "@/lib/client/photoShrink";
import { PHOTO_WORDS } from "./flashcardWords";

type Props = {
  /** The photo chosen so far, already shrunk, or null. */
  readonly photo: Blob | null;
  /** Called with the shrunk photo, or null when it is taken off. */
  readonly onChange: (photo: Blob | null) => void;
  /** Called while a chosen photo is being shrunk, so the form does not add the card before it is ready. */
  readonly onBusy: (busy: boolean) => void;
};

/** An optional photo for the card: a button that opens the camera roll, a small preview, and a way to take it off. */
export function FlashcardPhotoField({ photo, onChange, onBusy }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ readonly blob: Blob; readonly url: string } | null>(null);

  // An address is let go of once it is replaced and when the form leaves the screen.
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview.url) : undefined), [preview]);

  const previewUrl = preview && preview.blob === photo ? preview.url : null;

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // The same file can be chosen again after it was taken off.
    input.value = "";
    if (!file) return;
    setProblem(null);
    setBusy(true);
    onBusy(true);
    try {
      const shrunk = await shrinkPhoto(file);
      setPreview({ blob: shrunk, url: URL.createObjectURL(shrunk) });
      onChange(shrunk);
    } catch (cause: unknown) {
      console.error("[flashcards] could not shrink the chosen photo", cause instanceof Error ? cause.message : "unknown error");
      // The photo picked before is not kept under the message about this one.
      onChange(null);
      setProblem(PHOTO_WORDS.unreadable);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };

  return (
    <div className="flash-photo">
      <div className="flash-photo__row">
        <label className="flash-photo__pick">
          <input className="flash-photo__input" type="file" accept="image/*" disabled={busy} onChange={(event) => void choose(event)} />
          <span className="flash-photo__button">{busy ? PHOTO_WORDS.busy : PHOTO_WORDS.pick}</span>
        </label>
        {previewUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="flash-photo__preview" src={previewUrl} alt={PHOTO_WORDS.preview} width={56} height={56} />
            <button type="button" className="flash-photo__remove" onClick={() => onChange(null)}>
              {PHOTO_WORDS.remove}
            </button>
          </>
        ) : (
          <span className="flash-photo__hint">{PHOTO_WORDS.hint}</span>
        )}
      </div>
      {problem ? (
        <p className="flash-photo__problem" role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
