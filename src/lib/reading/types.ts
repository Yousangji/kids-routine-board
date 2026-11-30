import type { RoutineDay } from "@/lib/day/seoulDay";

/** A book read on a day, with a one-line note. Made on a device, so its id is a uuid. */
export type ReadingNote = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: "note";
  readonly noteId: null;
  readonly title: string;
  readonly line: string;
  readonly occurredAt: string;
};

/** Takes a note back. It carries the day of the note it removes, so a day-range read returns both. */
export type ReadingRemove = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: "remove";
  readonly noteId: string;
  readonly title: null;
  readonly line: null;
  readonly occurredAt: string;
};

/** The reading log is append-only, like presses. What is on screen is derived from it. */
export type ReadingEntry = ReadingNote | ReadingRemove;

/** Why dictation did not give text. A closed set, so every one gets its own Korean message. */
export type DictationProblem = "unsupported" | "denied" | "no-speech" | "network" | "failed";

/** One day's notes for the screen, newest note first. */
export type ReadingDay = { readonly day: RoutineDay; readonly notes: readonly ReadingNote[] };
