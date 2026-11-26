"use client";

import { useCallback, useEffect, useState } from "react";
import { calendarReplySchema, weatherReplySchema, type TodayEvent, type WeatherReply } from "@/lib/api/contracts";
import { fetchEnvelope, type FetchOutcome } from "@/lib/client/fetchEnvelope";

/** The four states every panel area can be in. "empty" (nothing to show) is not "failed" (could not find out). */
export type PanelState<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly data: T; readonly fetchedAt: string }
  /** `data`, when present, is what is still worth showing on a day with nothing to list (the weather's sky). */
  | { readonly status: "empty"; readonly fetchedAt: string; readonly data?: T }
  | { readonly status: "failed"; readonly reason: string };

export type PanelData = {
  readonly calendar: PanelState<readonly TodayEvent[]>;
  readonly weather: PanelState<WeatherReply>;
  /** True when the server refused the cookie. The board should send the parent to the unlock screen. */
  readonly unauthorized: boolean;
  readonly reload: () => void;
};

type Options = { readonly fetchImpl?: typeof fetch };

const LOADING = { status: "loading" } as const;

function failedState(outcome: Extract<FetchOutcome<unknown>, { ok: false }>): PanelState<never> {
  return { status: "failed", reason: outcome.code };
}

function calendarState(outcome: FetchOutcome<{ events: TodayEvent[]; fetchedAt: string }>): PanelState<readonly TodayEvent[]> {
  if (!outcome.ok) return failedState(outcome);
  const { events, fetchedAt } = outcome.data;
  return events.length === 0 ? { status: "empty", fetchedAt } : { status: "ready", data: events, fetchedAt };
}

function weatherState(outcome: FetchOutcome<WeatherReply>): PanelState<WeatherReply> {
  if (!outcome.ok) return failedState(outcome);
  const { pictures, fetchedAt } = outcome.data;
  return pictures.length === 0 ? { status: "empty", data: outcome.data, fetchedAt } : { status: "ready", data: outcome.data, fetchedAt };
}

/**
 * Today's events and the weather. The two calls run on their own and never touch the board.
 * They run again every time the page becomes visible.
 */
export function usePanelData({ fetchImpl }: Options = {}): PanelData {
  const [calendar, setCalendar] = useState<PanelState<readonly TodayEvent[]>>(LOADING);
  const [weather, setWeather] = useState<PanelState<WeatherReply>>(LOADING);
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(() => {
    void fetchEnvelope("/api/calendar", calendarReplySchema, { fetchImpl }).then((outcome) => {
      setCalendar(calendarState(outcome));
      if (!outcome.ok && outcome.unauthorized) setUnauthorized(true);
    });
    void fetchEnvelope("/api/weather", weatherReplySchema, { fetchImpl }).then((outcome) => {
      setWeather(weatherState(outcome));
      if (!outcome.ok && outcome.unauthorized) setUnauthorized(true);
    });
  }, [fetchImpl]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [load]);

  return { calendar, weather, unauthorized, reload: load };
}
