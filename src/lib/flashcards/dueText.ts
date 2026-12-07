import { formatDayHeading } from "@/lib/day/formatDay";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DeckCard } from "./types";

const MS_PER_DAY = 86_400_000;

const utcMs = (day: RoutineDay): number => {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, date);
};

/** Whole days from `from` to `to`; negative when `to` is earlier. Days are calendar dates, so no time zone applies. */
export const daysUntil = (from: RoutineDay, to: RoutineDay): number => Math.round((utcMs(to) - utcMs(from)) / MS_PER_DAY);

/** When a card comes back, in words a parent reads at a glance: "오늘", "내일", "3일 뒤 · 11월 28일". A day already past is "오늘" too, since it is due. */
export function comesBackText(dueDay: RoutineDay, today: RoutineDay): string {
  const days = daysUntil(today, dueDay);
  if (days <= 0) return "오늘";
  if (days === 1) return "내일";
  return `${days}일 뒤 · ${formatDayHeading(dueDay).date}`;
}

/** The day the next waiting card comes back, or null when none waits. The deck's waiting cards are already in due order. */
export function nextDueDay(deck: readonly DeckCard[]): RoutineDay | null {
  return deck.find((entry) => entry.status === "waiting")?.dueDay ?? null;
}
