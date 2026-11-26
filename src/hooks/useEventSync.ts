"use client";

import { useCallback, useEffect, useState } from "react";
import { sharedQueue, type EventQueue } from "@/lib/client/eventQueue";
import type { RoutineEvent } from "@/lib/routine/types";

const RETRY_MS = 20_000;

export type EventSync = {
  /** Number of presses not yet confirmed by the server. */
  readonly pending: number;
  /** Presses kept on the device that will not be sent: refused by the server or unreadable. */
  readonly setAside: number;
  /** True when the server refused the device's cookie, so the passphrase must be entered again. */
  readonly unauthorized: boolean;
  readonly record: (event: RoutineEvent) => Promise<void>;
  readonly recentErrors: EventQueue["recentErrors"];
};

type State = { readonly pending: number; readonly setAside: number; readonly unauthorized: boolean };

/** Keeps the send queue moving: on open, on every press, when the network or the page comes back, and on a timer. */
export function useEventSync(queue: EventQueue = sharedQueue): EventSync {
  const [state, setState] = useState<State>({ pending: 0, setAside: 0, unauthorized: false });

  const sync = useCallback((): Promise<void> => {
    return queue
      .flush()
      .then((result) => setState({ pending: result.pending, setAside: result.setAside, unauthorized: result.status === "unauthorized" }))
      .catch((cause: unknown) => {
        console.error("[sync] could not send presses", cause instanceof Error ? cause.message : "unknown error");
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
    async (event: RoutineEvent) => {
      await queue.enqueue(event);
      setState((previous) => ({ ...previous, pending: previous.pending + 1 }));
      void sync();
    },
    [queue, sync],
  );

  return { ...state, record, recentErrors: queue.recentErrors };
}
