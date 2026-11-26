import type { ROUTINE } from "@/config/routine";
import type { RoutineDay } from "@/lib/day/seoulDay";

export type SectionId = (typeof ROUTINE)[number]["id"];
/** An item on the board today: only ids in the routine config. New presses use this. */
export type ItemId = (typeof ROUTINE)[number]["items"][number]["id"];
/**
 * An item id as stored in the history: `<section>.<name>`. It may name an item that has since been
 * removed from the routine config, so reading history never checks it against the config.
 */
export type RecordedItemId = `${SectionId}.${string}`;

export type ItemEventKind = "done" | "undo" | "skip" | "unskip";
export type DayEventKind = "rest" | "unrest";
export type EventKind = ItemEventKind | DayEventKind;

type EventBase = {
  readonly id: string;
  readonly day: RoutineDay;
  /** ISO-8601 instant of the press on the device. */
  readonly occurredAt: string;
};

export type ItemEvent = EventBase & {
  readonly kind: ItemEventKind;
  readonly section: SectionId;
  readonly itemId: RecordedItemId;
};

/** `rest` and `unrest` apply to the whole day, so they carry no section or item. */
export type DayEvent = EventBase & {
  readonly kind: DayEventKind;
  readonly section: null;
  readonly itemId: null;
};

/** Append-only log entry. State is always derived by folding these. */
export type RoutineEvent = ItemEvent | DayEvent;

/** The items that were on the board on a given day, per section. */
export type DayConfig = {
  readonly day: RoutineDay;
  readonly items: Readonly<Record<SectionId, readonly RecordedItemId[]>>;
};

export type ItemState = "done" | "todo" | "skipped";
export type SectionStatus = "complete" | "incomplete" | "notApplicable";

export type SectionState = {
  readonly status: SectionStatus;
  readonly items: Readonly<Record<string, ItemState>>;
};

/** `future` also covers today while it is not yet kept: the day is undecided. */
export type DayState = "kept" | "missed" | "rest" | "future";

export type DayDerived = {
  readonly day: RoutineDay;
  readonly state: DayState;
  readonly sections: Readonly<Record<SectionId, SectionState>>;
};

/** `pending` is a week that still has undecided days and has not reached the bar yet. */
export type WeekState = "kept" | "missed" | "skipped" | "pending";
