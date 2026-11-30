"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const RETRY_MS = 20_000;
const MAX_ERRORS = 5;

export type SaveError = { readonly at: string; readonly message: string };

export type RetrySaver<T> = {
  /** Runs `persist` for the entry; retries earlier unsaved entries too. */
  readonly save: (item: T) => void;
  /** Entries on screen that are not yet safely stored on the device. Zero once every retry succeeded. */
  readonly unsaved: number;
  readonly errors: readonly SaveError[];
  readonly report: (message: string) => void;
};

type State<T> = { readonly unsaved: readonly T[]; readonly errors: readonly SaveError[] };

/**
 * Keeps every entry until `persist` has succeeded for it. `persist` resolves to a failure message or
 * null and must ignore an entry it already holds, so retrying is always safe.
 */
export function useRetrySaver<T extends { readonly id: string }>(persist: (item: T) => Promise<string | null>): RetrySaver<T> {
  const [state, setState] = useState<State<T>>({ unsaved: [], errors: [] });
  const unsavedRef = useRef<readonly T[]>([]);

  const attempt = useCallback(
    async (items: readonly T[]): Promise<void> => {
      const outcomes = await Promise.all(items.map(async (item) => ({ item, failure: await persist(item) })));
      const tried = new Set(items.map((item) => item.id));
      const failed = outcomes.filter(({ failure }) => failure !== null).map(({ item }) => item);
      unsavedRef.current = [...unsavedRef.current.filter((item) => !tried.has(item.id)), ...failed];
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
    (item: T) => void attempt([...unsavedRef.current.filter((known) => known.id !== item.id), item]),
    [attempt],
  );

  const report = useCallback((message: string) => {
    const error = { at: new Date().toISOString(), message };
    setState((previous) => ({ ...previous, errors: [...previous.errors, error].slice(-MAX_ERRORS) }));
  }, []);

  return { save, unsaved: state.unsaved.length, errors: state.errors, report };
}

export function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : "unknown error";
}
