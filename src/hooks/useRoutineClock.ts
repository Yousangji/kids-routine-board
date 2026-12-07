"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CLOCK_RULES } from "@/config/routine";
import { sectionForTime } from "@/lib/day/sectionForTime";
import { toRoutineDay, type RoutineDay } from "@/lib/day/seoulDay";
import type { SectionId } from "@/lib/routine/types";

export type Tab = SectionId | "reading" | "flashcards" | "calendar" | "history";

type Options = {
  readonly now?: () => Date;
  readonly rules?: typeof CLOCK_RULES;
};

type Snapshot = { readonly day: RoutineDay; readonly auto: SectionId };

export type RoutineClock = {
  readonly day: RoutineDay;
  readonly tab: Tab;
  readonly setTab: (tab: Tab) => void;
};

function read(now: () => Date, rules: typeof CLOCK_RULES): Snapshot {
  const instant = now();
  return { day: toRoutineDay(instant), auto: sectionForTime(instant, rules) };
}

/**
 * Current routine day and the tab to show. The clock picks the first screen only; a tab chosen
 * by hand is kept until the day changes. Everything is recomputed whenever the page becomes visible.
 */
export function useRoutineClock({ now = () => new Date(), rules = CLOCK_RULES }: Options = {}): RoutineClock {
  const [snapshot, setSnapshot] = useState(() => read(now, rules));
  const [manualTab, setManualTab] = useState<Tab | null>(null);

  const latest = useRef(snapshot);

  const refresh = useCallback(() => {
    const next = read(now, rules);
    const previous = latest.current;
    if (previous.day === next.day && previous.auto === next.auto) return;
    if (previous.day !== next.day) setManualTab(null);
    latest.current = next;
    setSnapshot(next);
  }, [now, rules]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", refresh);
    };
  }, [refresh]);

  return { day: snapshot.day, tab: manualTab ?? snapshot.auto, setTab: setManualTab };
}
