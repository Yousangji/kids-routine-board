"use client";

import { useEffect, useState } from "react";
import { daysReplySchema, type DaysReply } from "@/lib/api/contracts";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { SpecialDay } from "@/lib/monthCalendar/types";

export type SpecialDaysStatus = "loading" | "ready" | "failed";

export type SpecialDaysState = {
  readonly status: SpecialDaysStatus;
  readonly days: readonly SpecialDay[];
  /** False when the public holidays could not be read, whether the whole call failed or only that part of it. */
  readonly holidaysRead: boolean;
  /** True when the server refused the cookie. The board should send the parent to the unlock screen. */
  readonly unauthorized: boolean;
};

type Options = {
  readonly from: RoutineDay;
  readonly to: RoutineDay;
  readonly fetchImpl?: typeof fetch;
};

type Loaded = {
  readonly key: string;
  readonly reply: DaysReply | null;
  readonly unauthorized: boolean;
};

const NO_DAYS: readonly SpecialDay[] = [];

/** Holidays and trips from `from` to `to`. It loads again whenever the range moves. */
export function useSpecialDays({ from, to, fetchImpl }: Options): SpecialDaysState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${from}..${to}`;

  useEffect(() => {
    let cancelled = false;
    fetchEnvelope(`/api/days?from=${from}&to=${to}`, daysReplySchema, { fetchImpl }).then((outcome) => {
      if (cancelled) return;
      setLoaded(
        outcome.ok ? { key, reply: outcome.data, unauthorized: false } : { key, reply: null, unauthorized: outcome.unauthorized },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [key, from, to, fetchImpl]);

  const current = loaded?.key === key ? loaded : null;
  if (!current) return { status: "loading", days: NO_DAYS, holidaysRead: true, unauthorized: false };
  if (!current.reply) return { status: "failed", days: NO_DAYS, holidaysRead: false, unauthorized: current.unauthorized };
  return { status: "ready", days: current.reply.days, holidaysRead: current.reply.holidaysRead, unauthorized: false };
}
