"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { diaryReplySchema } from "@/lib/api/contracts";
import { appendDiary, loadLocalDiary } from "@/lib/client/diaryStore";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { deriveDiaries } from "@/lib/diary/derive";
import { canWriteDiaryOn, isDiaryTextValid } from "@/lib/diary/rules";
import type { DiaryEntry } from "@/lib/diary/types";
import { mergeEntries } from "@/lib/reading/derive";
import { normalizeText } from "@/lib/reading/text";
import { messageOf, useRetrySaver, type SaveError } from "./useRetrySaver";

const NO_ENTRIES: readonly DiaryEntry[] = [];

export type DiaryStatus = "loading" | "ready" | "failed";

export type DiaryApi = {
  readonly status: DiaryStatus;
  /** True when the server refused the cookie. The board should send the parent to the unlock screen. */
  readonly unauthorized: boolean;
  /** The text each day shows, for the days of the range (and any other day this device wrote). Days without a diary are absent. */
  readonly byDay: ReadonlyMap<RoutineDay, string>;
  /** Writes a day's diary and shows it at once. Empty text erases it. Returns false when the text is too long or the day cannot take one. */
  readonly write: (day: RoutineDay, text: string) => boolean;
  /** Entries on screen that the device store or send queue has not accepted yet. */
  readonly unsaved: number;
  readonly saveErrors: readonly SaveError[];
};

type Options = {
  readonly from: RoutineDay;
  readonly to: RoutineDay;
  readonly today: RoutineDay;
  /** Hands an entry to the send queue. Must ignore an entry it already holds. */
  readonly onRecord?: (entry: DiaryEntry) => void | Promise<void>;
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly fetchImpl?: typeof fetch;
};

type Loaded = { readonly key: string; readonly entries: readonly DiaryEntry[] | null; readonly unauthorized: boolean };

/**
 * The diary log for `from`..`to`: what this device wrote (shown at once, kept across reloads) merged with what
 * the server has. Writing never waits for the server. It loads again whenever the range moves.
 */
export function useDiary({ from, to, today, onRecord, now = () => new Date(), newId = () => crypto.randomUUID(), fetchImpl }: Options): DiaryApi {
  const [local, setLocal] = useState<readonly DiaryEntry[]>(NO_ENTRIES);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${from}..${to}`;

  useEffect(() => {
    let cancelled = false;
    // Entries written before this read returns stay: they are merged by id, never replaced.
    loadLocalDiary()
      .then((record) => {
        if (!cancelled) setLocal((current) => mergeEntries(current, record.entries));
      })
      .catch((cause: unknown) => console.error("[diary] could not read the device store", messageOf(cause)));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchEnvelope(`/api/diary?from=${from}&to=${to}`, diaryReplySchema, { fetchImpl }).then((outcome) => {
      if (cancelled) return;
      setLoaded(outcome.ok ? { key, entries: outcome.data.entries, unauthorized: false } : { key, entries: null, unauthorized: outcome.unauthorized });
    });
    return () => {
      cancelled = true;
    };
  }, [key, from, to, fetchImpl]);

  const persist = useCallback(
    async (entry: DiaryEntry): Promise<string | null> => {
      // The async wrapper calls onRecord right away and turns a thrown error into a rejection.
      const queue = async () => onRecord?.(entry);
      const [stored, queued] = await Promise.allSettled([appendDiary(entry, today), queue()]);
      const failures = [
        stored.status === "rejected" ? `기기에 저장하지 못함: ${messageOf(stored.reason)}` : null,
        queued.status === "rejected" ? `보낼 줄에 저장하지 못함: ${messageOf(queued.reason)}` : null,
      ].filter((failure): failure is string => failure !== null);
      return failures.length > 0 ? failures.join(" / ") : null;
    },
    [onRecord, today],
  );
  const saver = useRetrySaver(persist);

  const write = useCallback(
    (day: RoutineDay, raw: string): boolean => {
      const text = normalizeText(raw);
      if (!isDiaryTextValid(text) || !canWriteDiaryOn(day, today)) return false;
      const entry: DiaryEntry = { id: newId(), day, text, occurredAt: now().toISOString() };
      setLocal((current) => mergeEntries(current, [entry]));
      saver.save(entry);
      return true;
    },
    [today, now, newId, saver],
  );

  const current = loaded?.key === key ? loaded : null;
  const byDay = useMemo(() => deriveDiaries(mergeEntries(local, current?.entries ?? NO_ENTRIES)), [local, current]);

  const status: DiaryStatus = !current ? "loading" : current.entries ? "ready" : "failed";
  return { status, unauthorized: current?.unauthorized ?? false, byDay, write, unsaved: saver.unsaved, saveErrors: saver.errors };
}
