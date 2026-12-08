"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flashcardReplySchema } from "@/lib/api/contracts";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import { sharedPhotoStore, type PhotoStore } from "@/lib/client/flashcardPhotoStore";
import { appendFlashcard, loadLocalFlashcards } from "@/lib/client/flashcardStore";
import { toRoutineDay, type RoutineDay } from "@/lib/day/seoulDay";
import { deriveDeck, sessionCards } from "@/lib/flashcards/schedule";
import { MEANING_MAX, normalizeText, textLength, WORD_MAX } from "@/lib/flashcards/text";
import type { DeckCard, FlashcardCard, FlashcardEntry, FlashcardLang, ReviewResult } from "@/lib/flashcards/types";
import { mergeEntries } from "@/lib/reading/derive";
import { messageOf, useRetrySaver, type SaveError } from "./useRetrySaver";

const NO_ENTRIES: readonly FlashcardEntry[] = [];
const NO_IDS: readonly string[] = [];

export type FlashcardsStatus = "loading" | "ready" | "failed";

export type FlashcardsApi = {
  readonly status: FlashcardsStatus;
  readonly unauthorized: boolean;
  /** Every card that stands, due ones first (most overdue first), then the waiting ones by the day they come back. */
  readonly deck: readonly DeckCard[];
  /** Today's session: the due cards, then the ones missed in this session once more. The first is the one to show. */
  readonly session: readonly DeckCard[];
  /**
   * Adds a card and shows it at once, with the parent's photo as its picture when one is given (a small JPEG), else a
   * drawing. Returns false when the word is empty or too long, or an English card has no meaning.
   */
  readonly add: (lang: FlashcardLang, word: string, meaning: string, photo?: Blob) => boolean;
  readonly remove: (card: FlashcardCard) => void;
  /** Records that the child knew the card or missed it. A missed card comes back at the end of this session. */
  readonly answer: (card: FlashcardCard, result: ReviewResult) => void;
  /** Entries on screen that the device store or send queue has not accepted yet. */
  readonly unsaved: number;
  readonly saveErrors: readonly SaveError[];
};

type Options = {
  readonly today: RoutineDay;
  /** Hands an entry to the send queue. Must ignore an entry it already holds. */
  readonly onRecord?: (entry: FlashcardEntry) => void | Promise<void>;
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly fetchImpl?: typeof fetch;
  /** Where the photos of new cards wait for upload. */
  readonly photos?: PhotoStore;
};

type Loaded = { readonly today: RoutineDay; readonly entries: readonly FlashcardEntry[] | null; readonly unauthorized: boolean };

/** The cards missed in one day's session. Only that day's list counts: a new day starts a new session. */
type Missed = { readonly day: RoutineDay; readonly ids: readonly string[] };

const within = (text: string, max: number): boolean => text !== "" && textLength(text) <= max;

/**
 * The flashcard log: what this device recorded (shown at once, kept across reloads) merged with what the server has.
 * Adding, reviewing and removing never wait for the server. Which cards are due is derived from the log; which cards
 * to show once more at the end of today's session is kept here, for the day only.
 */
export function useFlashcards({
  today,
  onRecord,
  now = () => new Date(),
  newId = () => crypto.randomUUID(),
  fetchImpl,
  photos = sharedPhotoStore,
}: Options): FlashcardsApi {
  /** Photos of cards added here whose device save has not succeeded yet, so a retry can save them again. */
  const staged = useRef(new Map<string, Blob>());
  const [local, setLocal] = useState<readonly FlashcardEntry[]>(NO_ENTRIES);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [missed, setMissed] = useState<Missed>({ day: today, ids: NO_IDS });

  useEffect(() => {
    let cancelled = false;
    // Entries added before this read returns stay: they are merged by id, never replaced.
    loadLocalFlashcards()
      .then((record) => {
        if (!cancelled) setLocal((current) => mergeEntries(current, record.entries));
      })
      .catch((cause: unknown) => console.error("[flashcards] could not read the device store", messageOf(cause)));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchEnvelope("/api/flashcards", flashcardReplySchema, { fetchImpl }).then((outcome) => {
      if (cancelled) return;
      setLoaded(
        outcome.ok
          ? { today, entries: outcome.data.entries, unauthorized: false }
          : { today, entries: null, unauthorized: outcome.unauthorized },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [today, fetchImpl]);

  const persist = useCallback(
    async (entry: FlashcardEntry): Promise<string | null> => {
      const photo = entry.kind === "card" ? staged.current.get(entry.id) : undefined;
      if (photo) {
        // The photo is kept before the card is queued, so the queue never sends a photo card whose photo is not held.
        const failure = await photos.put(entry.id, photo).then(
          () => null,
          (cause: unknown) => `사진을 기기에 저장하지 못함: ${messageOf(cause)}`,
        );
        if (failure !== null) return failure;
        staged.current.delete(entry.id);
      }
      // The async wrapper calls onRecord right away and turns a thrown error into a rejection.
      const queue = async () => onRecord?.(entry);
      const [stored, queued] = await Promise.allSettled([appendFlashcard(entry, today), queue()]);
      const failures = [
        stored.status === "rejected" ? `기기에 저장하지 못함: ${messageOf(stored.reason)}` : null,
        queued.status === "rejected" ? `보낼 줄에 저장하지 못함: ${messageOf(queued.reason)}` : null,
      ].filter((failure): failure is string => failure !== null);
      return failures.length > 0 ? failures.join(" / ") : null;
    },
    [onRecord, today, photos],
  );
  const saver = useRetrySaver(persist);

  const record = useCallback(
    (entry: FlashcardEntry) => {
      setLocal((current) => mergeEntries(current, [entry]));
      saver.save(entry);
    },
    [saver],
  );

  const add = useCallback(
    (lang: FlashcardLang, rawWord: string, rawMeaning: string, photo?: Blob): boolean => {
      const word = normalizeText(rawWord);
      const meaning = lang === "en" ? normalizeText(rawMeaning) : null;
      if (!within(word, WORD_MAX) || (meaning !== null && !within(meaning, MEANING_MAX))) return false;
      const instant = now();
      const id = newId();
      if (photo) staged.current.set(id, photo);
      record({ id, day: toRoutineDay(instant), kind: "card", lang, word, meaning, picture: photo ? "photo" : "drawn", occurredAt: instant.toISOString() });
      return true;
    },
    [now, newId, record],
  );

  const remove = useCallback(
    (card: FlashcardCard) => {
      const instant = now();
      staged.current.delete(card.id);
      if (card.picture === "photo") {
        photos.drop(card.id).catch((cause: unknown) => console.error("[flashcards] could not drop the photo of a removed card", messageOf(cause)));
      }
      record({ id: newId(), day: toRoutineDay(instant), kind: "remove", cardId: card.id, occurredAt: instant.toISOString() });
    },
    [now, newId, record, photos],
  );

  const answer = useCallback(
    (card: FlashcardCard, result: ReviewResult) => {
      const instant = now();
      const day = toRoutineDay(instant);
      record({ id: newId(), day, kind: "review", cardId: card.id, result, occurredAt: instant.toISOString() });
      setMissed((current) => {
        const others = (current.day === day ? current.ids : NO_IDS).filter((id) => id !== card.id);
        return { day, ids: result === "missed" ? [...others, card.id] : others };
      });
    },
    [now, newId, record],
  );

  const current = loaded?.today === today ? loaded : null;
  const deck = useMemo(() => deriveDeck(mergeEntries(local, current?.entries ?? NO_ENTRIES), today), [local, current, today]);
  const session = useMemo(() => sessionCards(deck, missed.day === today ? missed.ids : NO_IDS), [deck, missed, today]);

  const status: FlashcardsStatus = !current ? "loading" : current.entries ? "ready" : "failed";
  return {
    status,
    unauthorized: current?.unauthorized ?? false,
    deck,
    session,
    add,
    remove,
    answer,
    unsaved: saver.unsaved,
    saveErrors: saver.errors,
  };
}
