"use client";

import { useCallback } from "react";
import { appendToday } from "@/lib/client/todayStore";
import type { RoutineEvent } from "@/lib/routine/types";
import { messageOf, useRetrySaver, type RetrySaver, type SaveError } from "./useRetrySaver";

export type { SaveError };
export type PressSaver = RetrySaver<RoutineEvent>;

/**
 * Keeps every press until both device writes (today's store and the send queue) have succeeded.
 * Both writes ignore a press they already hold, so retrying a press is always safe.
 */
export function usePressSaver(onRecord?: (event: RoutineEvent) => void | Promise<void>): PressSaver {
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
  return useRetrySaver(persist);
}
