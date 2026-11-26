"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import { eventsReplySchema, type EventsReply } from "@/lib/client/contracts";
import { addDays, weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import { buildHistory, type History } from "@/lib/routine/history";
import type { RoutineEvent } from "@/lib/routine/types";

const WEEKS_BACK = 7;
const NO_EVENTS: readonly RoutineEvent[] = [];

export type HistoryStatus = "loading" | "ready" | "failed";

export type HistoryState = {
  readonly status: HistoryStatus;
  readonly reason: string | null;
  readonly unauthorized: boolean;
  readonly history: History;
};

type Options = {
  /** A Sunday: the end of the last week to show. */
  readonly to: RoutineDay;
  readonly today: RoutineDay;
  /** Presses made on this device. They are merged in, so today is current even before the server has them. */
  readonly localEvents?: readonly RoutineEvent[];
  readonly fetchImpl?: typeof fetch;
};

type Loaded = {
  readonly to: RoutineDay;
  readonly reply: EventsReply | null;
  readonly reason: string | null;
  readonly unauthorized: boolean;
};

/** Eight weeks ending on `to`: 56 days, inside the server's 62-day limit. */
export function historyRange(to: RoutineDay): { readonly from: RoutineDay; readonly to: RoutineDay } {
  return { from: addDays(weekOf(to).start, -WEEKS_BACK * 7), to };
}

export function useHistory({ to, today, localEvents = NO_EVENTS, fetchImpl }: Options): HistoryState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let cancelled = false;
    const { from } = historyRange(to);
    fetchEnvelope(`/api/events?from=${from}&to=${to}`, eventsReplySchema, { fetchImpl }).then((outcome) => {
      if (cancelled) return;
      setLoaded(
        outcome.ok
          ? { to, reply: outcome.data, reason: null, unauthorized: false }
          : { to, reply: null, reason: outcome.code, unauthorized: outcome.unauthorized },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [to, fetchImpl]);

  const current = loaded?.to === to ? loaded : null;
  const history = useMemo(() => {
    const { from } = historyRange(to);
    return buildHistory({
      from,
      to,
      events: [...(current?.reply?.events ?? []), ...localEvents],
      dayConfigs: current?.reply?.dayConfigs ?? [],
      today,
    });
  }, [current, localEvents, to, today]);

  const status: HistoryStatus = !current ? "loading" : current.reply ? "ready" : "failed";
  return { status, reason: current?.reason ?? null, unauthorized: current?.unauthorized ?? false, history };
}
