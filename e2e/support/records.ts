import type { StoredEvent } from "./backend";

const ITEMS = {
  morning: ["wakeup", "breakfast", "wash", "dress", "medicine", "brush", "bag"],
  outing: ["coat", "handwash"],
  evening: ["shower", "dinner", "elihigh", "medicine", "toys", "brush"],
} as const;

let counter = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

/** Presses that complete every item of every section on `day`. */
export function keptDay(day: string): StoredEvent[] {
  let minute = 0;
  return Object.entries(ITEMS).flatMap(([section, names]) =>
    names.map((name) => ({
      id: nextId(),
      day,
      kind: "done",
      section,
      itemId: `${section}.${name}`,
      occurredAt: new Date(Date.parse(`${day}T09:00:00+09:00`) + minute++ * 60_000).toISOString(),
    })),
  );
}

export function restDay(day: string): StoredEvent {
  return { id: nextId(), day, kind: "rest", section: null, itemId: null, occurredAt: `${day}T10:00:00+09:00` };
}

/** Mon-Sat of the three weeks before 2026-11-24, with the Sunday of the middle week marked as a rest day. */
export function threeWeeksOfRecords(): StoredEvent[] {
  const weeks = [
    ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"],
    ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14"],
    ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"],
  ];
  return [...weeks.flat().flatMap(keptDay), restDay("2026-11-15")];
}
