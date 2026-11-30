"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { readingReplySchema } from "@/lib/api/contracts";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import { appendReading, loadLocalReading } from "@/lib/client/readingStore";
import { addDays, toRoutineDay, type RoutineDay } from "@/lib/day/seoulDay";
import { deriveReadingNotes, groupNotesByDay, mergeEntries } from "@/lib/reading/derive";
import { isLineValid, isTitleValid, normalizeText } from "@/lib/reading/text";
import type { ReadingDay, ReadingEntry, ReadingNote, ReadingRemove } from "@/lib/reading/types";
import { messageOf, useRetrySaver, type SaveError } from "./useRetrySaver";

const WEEKS_BACK = 8;
const NO_ENTRIES: readonly ReadingEntry[] = [];

export type ReadingStatus = "loading" | "ready" | "failed";

export type ReadingApi = {
  readonly status: ReadingStatus;
  readonly unauthorized: boolean;
  /** Notes grouped by day, newest day and newest note first. */
  readonly days: readonly ReadingDay[];
  /** Saves a note and shows it at once. Returns false when the text is empty or too long. */
  readonly add: (title: string, line: string) => boolean;
  readonly remove: (note: ReadingNote) => void;
  /** Entries on screen that the device store or send queue has not accepted yet. */
  readonly unsaved: number;
  readonly saveErrors: readonly SaveError[];
};

type Options = {
  readonly today: RoutineDay;
  /** Hands an entry to the send queue. Must ignore an entry it already holds. */
  readonly onRecord?: (entry: ReadingEntry) => void | Promise<void>;
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly fetchImpl?: typeof fetch;
};

type Loaded = { readonly today: RoutineDay; readonly entries: readonly ReadingEntry[] | null; readonly unauthorized: boolean };

/** Eight weeks ending today: 56 days back, inside the server's 62-day limit. */
export function readingRange(today: RoutineDay): { readonly from: RoutineDay; readonly to: RoutineDay } {
  return { from: addDays(today, -WEEKS_BACK * 7), to: today };
}

/**
 * The reading log: what this device recorded (shown at once, kept across reloads) merged with what the
 * server has. Adding or removing never waits for the server.
 */
export function useReading({ today, onRecord, now = () => new Date(), newId = () => crypto.randomUUID(), fetchImpl }: Options): ReadingApi {
  const [local, setLocal] = useState<readonly ReadingEntry[]>(NO_ENTRIES);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Entries added before this read returns stay: they are merged by id, never replaced.
    loadLocalReading()
      .then((record) => {
        if (!cancelled) setLocal((current) => mergeEntries(current, record.entries));
      })
      .catch((cause: unknown) => console.error("[reading] could not read the device store", messageOf(cause)));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const { from, to } = readingRange(today);
    fetchEnvelope(`/api/reading?from=${from}&to=${to}`, readingReplySchema, { fetchImpl }).then((outcome) => {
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
    async (entry: ReadingEntry): Promise<string | null> => {
      // The async wrapper calls onRecord right away and turns a thrown error into a rejection.
      const queue = async () => onRecord?.(entry);
      const [stored, queued] = await Promise.allSettled([appendReading(entry, today), queue()]);
      const failures = [
        stored.status === "rejected" ? `기기에 저장하지 못함: ${messageOf(stored.reason)}` : null,
        queued.status === "rejected" ? `보낼 줄에 저장하지 못함: ${messageOf(queued.reason)}` : null,
      ].filter((failure): failure is string => failure !== null);
      return failures.length > 0 ? failures.join(" / ") : null;
    },
    [onRecord, today],
  );
  const saver = useRetrySaver(persist);

  const record = useCallback(
    (entry: ReadingEntry) => {
      setLocal((current) => mergeEntries(current, [entry]));
      saver.save(entry);
    },
    [saver],
  );

  const add = useCallback(
    (rawTitle: string, rawLine: string): boolean => {
      const title = normalizeText(rawTitle);
      const line = normalizeText(rawLine);
      if (!isTitleValid(title) || !isLineValid(line)) return false;
      const instant = now();
      record({ id: newId(), day: toRoutineDay(instant), kind: "note", noteId: null, title, line, occurredAt: instant.toISOString() });
      return true;
    },
    [now, newId, record],
  );

  const remove = useCallback(
    (note: ReadingNote) => {
      const entry: ReadingRemove = {
        id: newId(),
        day: note.day,
        kind: "remove",
        noteId: note.id,
        title: null,
        line: null,
        occurredAt: now().toISOString(),
      };
      record(entry);
    },
    [now, newId, record],
  );

  const current = loaded?.today === today ? loaded : null;
  const days = useMemo(
    () => groupNotesByDay(deriveReadingNotes(mergeEntries(local, current?.entries ?? NO_ENTRIES))),
    [local, current],
  );

  const status: ReadingStatus = !current ? "loading" : current.entries ? "ready" : "failed";
  return {
    status,
    unauthorized: current?.unauthorized ?? false,
    days,
    add,
    remove,
    unsaved: saver.unsaved,
    saveErrors: saver.errors,
  };
}
