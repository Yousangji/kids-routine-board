"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PRESS_COOLDOWN_MS } from "@/config/routine";
import { loadToday } from "@/lib/client/todayStore";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { sectionOfItem } from "@/lib/routine/catalog";
import { currentDayConfig } from "@/lib/routine/dayConfig";
import { deriveDay } from "@/lib/routine/deriveDay";
import type { DayDerived, ItemEventKind, ItemId, RoutineEvent, SectionId } from "@/lib/routine/types";
import type { SoundCue } from "@/lib/sound/boardSounds";
import { usePressSaver, type SaveError } from "./usePressSaver";

type Options = {
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly cooldownMs?: number;
  /** Called with every new press, e.g. to put it on the send queue. */
  readonly onRecord?: (event: RoutineEvent) => void | Promise<void>;
  /** Called while the press is being handled, so a sound can start from the touch itself. */
  readonly onCue?: (cue: SoundCue) => void;
};

export type RoutineDayApi = {
  readonly ready: boolean;
  readonly events: readonly RoutineEvent[];
  /** Values in today's device store that could not be read. They are kept, not shown. */
  readonly unreadable: number;
  /** Presses shown on the board that the device could not store yet. Retried until they are stored. */
  readonly unsaved: number;
  readonly saveErrors: readonly SaveError[];
  readonly derived: DayDerived;
  readonly press: (itemId: ItemId) => void;
  readonly toggleSkip: (itemId: ItemId) => void;
  readonly toggleRest: () => void;
  /** Set when a press just completed a section; cleared by `dismissCompleted`. */
  readonly completed: SectionId | null;
  readonly dismissCompleted: () => void;
};

type View = {
  readonly day: RoutineDay;
  readonly events: readonly RoutineEvent[];
  readonly unreadable: number;
  readonly ready: boolean;
  readonly completed: SectionId | null;
};

function emptyView(day: RoutineDay): View {
  return { day, events: [], unreadable: 0, ready: false, completed: null };
}

function mergeById(first: readonly RoutineEvent[], second: readonly RoutineEvent[]): readonly RoutineEvent[] {
  const known = new Set(first.map((event) => event.id));
  return [...first, ...second.filter((event) => !known.has(event.id))];
}

/**
 * Today's presses and the state derived from them. A press is applied to the screen first
 * (no waiting on storage or network), then stored on the device and handed to `onRecord`.
 */
export function useRoutineDay(day: RoutineDay, options: Options = {}): RoutineDayApi {
  const { now = () => new Date(), newId = () => crypto.randomUUID(), cooldownMs = PRESS_COOLDOWN_MS, onRecord, onCue } = options;
  const [view, setView] = useState<View>(() => emptyView(day));
  const eventsRef = useRef<readonly RoutineEvent[]>([]);
  const lastPressAt = useRef(new Map<ItemId, number>());
  const config = useMemo(() => currentDayConfig(day), [day]);
  const saver = usePressSaver(onRecord);
  const { report, save } = saver;
  const current = view.day === day ? view : emptyView(day);

  useEffect(() => {
    let cancelled = false;
    eventsRef.current = [];
    loadToday(day)
      .then((stored) => {
        if (cancelled) return;
        eventsRef.current = mergeById(stored.events, eventsRef.current);
        setView((previous) => ({
          ...(previous.day === day ? previous : emptyView(day)),
          events: eventsRef.current,
          unreadable: stored.unreadable,
          ready: true,
        }));
      })
      .catch((cause: unknown) => {
        report(`기기에서 오늘 기록을 읽지 못함: ${cause instanceof Error ? cause.message : "unknown error"}`);
        if (!cancelled) setView((previous) => ({ ...(previous.day === day ? previous : emptyView(day)), ready: true }));
      });
    return () => {
      cancelled = true;
    };
  }, [day, report]);

  const derived = useMemo(() => deriveDay(current.events, config, day), [current.events, config, day]);

  const record = useCallback(
    (kind: RoutineEvent["kind"], itemId: ItemId | null) => {
      const base = { id: newId(), day, occurredAt: now().toISOString() };
      const event: RoutineEvent =
        itemId === null
          ? { ...base, kind: kind as "rest" | "unrest", section: null, itemId: null }
          : { ...base, kind: kind as ItemEventKind, section: sectionOfItem(itemId), itemId };
      const before = deriveDay(eventsRef.current, config, day);
      eventsRef.current = [...eventsRef.current, event];
      const after = deriveDay(eventsRef.current, config, day);
      const finished = event.section !== null && before.sections[event.section].status !== "complete" && after.sections[event.section].status === "complete";
      setView((previous) => {
        const base = previous.day === day ? previous : emptyView(day);
        return { ...base, events: eventsRef.current, completed: finished ? event.section : base.completed };
      });
      save(event);
      // After the save has begun, so a sound that fails cannot cost the press. Only the child's own
      // stamp makes a sound: taking one back, or a parent's mark, stays quiet.
      if (event.kind === "done") {
        onCue?.("stamp");
        if (finished) onCue?.("cheer");
      }
    },
    [config, day, newId, now, onCue, save],
  );

  const stateOf = useCallback(
    (itemId: ItemId) => deriveDay(eventsRef.current, config, day).sections[sectionOfItem(itemId)].items[itemId],
    [config, day],
  );

  const press = useCallback(
    (itemId: ItemId) => {
      const at = now().getTime();
      const last = lastPressAt.current.get(itemId);
      if (last !== undefined && at - last < cooldownMs) return;
      const state = stateOf(itemId);
      if (state === "skipped") return;
      lastPressAt.current.set(itemId, at);
      record(state === "done" ? "undo" : "done", itemId);
    },
    [cooldownMs, now, record, stateOf],
  );

  const toggleSkip = useCallback(
    (itemId: ItemId) => record(stateOf(itemId) === "skipped" ? "unskip" : "skip", itemId),
    [record, stateOf],
  );

  const toggleRest = useCallback(
    () => record(deriveDay(eventsRef.current, config, day).state === "rest" ? "unrest" : "rest", null),
    [config, day, record],
  );

  const dismissCompleted = useCallback(() => setView((previous) => ({ ...previous, completed: null })), []);

  return {
    ready: current.ready,
    events: current.events,
    unreadable: current.unreadable,
    unsaved: saver.unsaved,
    saveErrors: saver.errors,
    derived,
    press,
    toggleSkip,
    toggleRest,
    completed: current.completed,
    dismissCompleted,
  };
}
