"use client";

import { useCallback, useEffect, useState } from "react";
import { sharedQueue } from "@/lib/client/eventQueue";
import type { SendQueue } from "@/lib/client/sendQueue";
import type { RoutineEvent } from "@/lib/routine/types";

const RETRY_MS = 20_000;

export type SendSync<T> = {
  /** Number of entries not yet confirmed by the server. */
  readonly pending: number;
  /** Entries kept on the device that will not be sent: refused by the server or unreadable. */
  readonly setAside: number;
  /** True when the server refused the device's cookie, so the passphrase must be entered again. */
  readonly unauthorized: boolean;
  readonly record: (item: T) => Promise<void>;
  readonly recentErrors: SendQueue<T>["recentErrors"];
};

export type EventSync = SendSync<RoutineEvent>;

type State = { readonly pending: number; readonly setAside: number; readonly unauthorized: boolean };

/** Keeps the press queue moving. */
export function useEventSync(queue: SendQueue<RoutineEvent> = sharedQueue): EventSync {
  return useSendSync(queue);
}

/** Keeps a send queue moving: on open, on every entry, when the network or the page comes back, and on a timer. */
export function useSendSync<T extends { readonly id: string }>(queue: SendQueue<T>): SendSync<T> {
  const [state, setState] = useState<State>({ pending: 0, setAside: 0, unauthorized: false });

  const sync = useCallback((): Promise<void> => {
    return queue
      .flush()
      .then((result) => setState({ pending: result.pending, setAside: result.setAside, unauthorized: result.status === "unauthorized" }))
      .catch((cause: unknown) => {
        console.error("[sync] could not send entries", cause instanceof Error ? cause.message : "unknown error");
      });
  }, [queue]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") void sync();
    };
    const onOnline = () => void sync();
    void sync();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [sync]);

  useEffect(() => {
    if (state.pending === 0 || state.unauthorized) return;
    const timer = setInterval(() => void sync(), RETRY_MS);
    return () => clearInterval(timer);
  }, [state.pending, state.unauthorized, sync]);

  const record = useCallback(
    async (item: T) => {
      await queue.enqueue(item);
      setState((previous) => ({ ...previous, pending: previous.pending + 1 }));
      void sync();
    },
    [queue, sync],
  );

  return { ...state, record, recentErrors: queue.recentErrors };
}
