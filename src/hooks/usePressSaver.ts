"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { appendToday } from "@/lib/client/todayStore";
import type { RoutineEvent } from "@/lib/routine/types";

const RETRY_MS = 20_000;
const MAX_ERRORS = 5;

export type SaveError = { readonly at: string; readonly message: string };

export type PressSaver = {
  /** Stores a press on the device and hands it to `onRecord`; retries earlier unsaved presses too. */
  readonly save: (event: RoutineEvent) => void;
  /** Presses on screen that are not yet safely stored on the device. Zero once every retry succeeded. */
  readonly unsaved: number;
  readonly errors: readonly SaveError[];
  readonly report: (message: string) => void;
};

type State = { readonly unsaved: readonly RoutineEvent[]; readonly errors: readonly SaveError[] };

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : "unknown error";
}

/**
 * Keeps every press until both device writes (today's store and the send queue) have succeeded.
 * Both writes ignore a press they already hold, so retrying a press is always safe.
 */
export function usePressSaver(onRecord?: (event: RoutineEvent) => void | Promise<void>): PressSaver {
  const [state, setState] = useState<State>({ unsaved: [], errors: [] });
  const unsavedRef = useRef<readonly RoutineEvent[]>([]);

  const persist = useCallback(
    async (event: RoutineEvent): Promise<string | null> => {
      // The async wrapper calls onRecord right away and turns a thrown error into a rejection.
      const queue = async () => onRecord?.(event);
      const [stored, queued] = await Promise.allSettled([appendToday(event.day, event), queue()]);
      const failures = [
        stored.status === "rejected" ? `기기에 저장하지 못함: ${messageOf(stored.reason)}` : null,
        queued.status === "rejected" ? `보낼 줄에 저장하지 못함: ${messageOf(queued.reason)}` : null,
      ].filter((failure): failure is string => failure !== null);
      return failures.length > 0 ? failures.join(" / ") : null;
    },
    [onRecord],
  );

  const attempt = useCallback(
    async (events: readonly RoutineEvent[]): Promise<void> => {
      const outcomes = await Promise.all(events.map(async (event) => ({ event, failure: await persist(event) })));
      const tried = new Set(events.map((event) => event.id));
      const failed = outcomes.filter(({ failure }) => failure !== null).map(({ event }) => event);
      unsavedRef.current = [...unsavedRef.current.filter((event) => !tried.has(event.id)), ...failed];
      const at = new Date().toISOString();
      const errors = outcomes.flatMap(({ failure }) => (failure === null ? [] : [{ at, message: failure }]));
      setState((previous) => ({ unsaved: unsavedRef.current, errors: [...previous.errors, ...errors].slice(-MAX_ERRORS) }));
    },
    [persist],
  );

  useEffect(() => {
    if (state.unsaved.length === 0) return;
    const timer = setInterval(() => void attempt(unsavedRef.current), RETRY_MS);
    return () => clearInterval(timer);
  }, [state.unsaved.length, attempt]);

  const save = useCallback(
    (event: RoutineEvent) => void attempt([...unsavedRef.current.filter((known) => known.id !== event.id), event]),
    [attempt],
  );

  const report = useCallback((message: string) => {
    const error = { at: new Date().toISOString(), message };
    setState((previous) => ({ ...previous, errors: [...previous.errors, error].slice(-MAX_ERRORS) }));
  }, []);

  return { save, unsaved: state.unsaved.length, errors: state.errors, report };
}
