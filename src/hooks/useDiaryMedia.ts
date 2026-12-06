"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mediaListReplySchema, removeMediaReplySchema } from "@/lib/api/mediaSchemas";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryMedia } from "@/lib/diary/media";
import type { MediaFlowApi } from "./useMediaFlow";

const NO_MEDIA: readonly DiaryMedia[] = [];

export type MediaStatus = "loading" | "ready" | "failed";

export type DiaryMediaApi = MediaFlowApi & {
  readonly status: MediaStatus;
  /** False while Drive is not set up on the server: the board then shows no voice or video controls. */
  readonly configured: boolean;
  /** True when the server refused the cookie. The board should send the parent to the unlock screen. */
  readonly unauthorized: boolean;
  /** The voices and videos each day shows, oldest first. Days without any are absent. */
  readonly byDay: ReadonlyMap<RoutineDay, readonly DiaryMedia[]>;
  /** Takes a voice or video away at once; false (and it comes back) when the server could not. */
  readonly remove: (id: string) => Promise<boolean>;
};

type Options = {
  readonly from: RoutineDay;
  readonly to: RoutineDay;
  /** The recording and upload under way, owned by the board so that it outlives this calendar. */
  readonly mediaFlow: MediaFlowApi;
  readonly fetchImpl?: typeof fetch;
};

type Loaded = { readonly key: string; readonly result: { readonly configured: boolean; readonly media: readonly DiaryMedia[] } | null; readonly unauthorized: boolean };

/** The sheet's list is the server's list, plus what this device just uploaded, minus what it just removed. Both are merged by id. */
function mergeMedia(server: readonly DiaryMedia[], added: readonly DiaryMedia[], removed: ReadonlySet<string>): ReadonlyMap<RoutineDay, readonly DiaryMedia[]> {
  const byId = new Map([...server, ...added].map((media) => [media.id, media]));
  const days = new Map<RoutineDay, DiaryMedia[]>();
  for (const media of [...byId.values()].filter((known) => !removed.has(known.id)).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id))) {
    days.set(media.day, [...(days.get(media.day) ?? []), media]);
  }
  return days;
}

/**
 * The voices and videos for `from`..`to`, next to the one recording or upload under way (`mediaFlow`, which the board
 * owns). Unlike the text diary this is server-first: a file cannot wait in a queue, so nothing shows until the
 * server has it. An upload that began keeps going (and is completed) even when the calendar goes away; a recording
 * still running then is ended and uploaded.
 */
export function useDiaryMedia({ from, to, mediaFlow, fetchImpl }: Options): DiaryMediaApi {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [laterUnauthorized, setLaterUnauthorized] = useState(false);
  const key = `${from}..${to}`;

  useEffect(() => {
    let cancelled = false;
    fetchEnvelope(`/api/diary/media?from=${from}&to=${to}`, mediaListReplySchema, { fetchImpl }).then((outcome) => {
      if (cancelled) return;
      setLoaded(outcome.ok ? { key, result: outcome.data, unauthorized: false } : { key, result: null, unauthorized: outcome.unauthorized });
    });
    return () => {
      cancelled = true;
    };
  }, [key, from, to, fetchImpl]);

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      setRemoved((current) => new Set([...current, id]));
      const outcome = await fetchEnvelope(`/api/diary/media/${id}`, removeMediaReplySchema, { fetchImpl, method: "DELETE", timeoutMs: 30_000 });
      if (outcome.ok) return true;
      setRemoved((current) => new Set([...current].filter((known) => known !== id)));
      if (outcome.unauthorized) setLaterUnauthorized(true);
      return false;
    },
    [fetchImpl],
  );

  const leaveRef = useRef(mediaFlow.leave);
  useEffect(() => {
    leaveRef.current = mediaFlow.leave;
  });
  useEffect(
    () => () => {
      leaveRef.current();
    },
    [],
  );

  const current = loaded?.key === key ? loaded : null;
  const byDay = useMemo(() => mergeMedia(current?.result?.media ?? NO_MEDIA, mediaFlow.added, removed), [current, mediaFlow.added, removed]);
  const status: MediaStatus = !current ? "loading" : current.result ? "ready" : "failed";
  const unauthorized = (current?.unauthorized ?? false) || laterUnauthorized || mediaFlow.unauthorized;

  return { ...mediaFlow, status, configured: current?.result?.configured ?? false, unauthorized, byDay, remove };
}
