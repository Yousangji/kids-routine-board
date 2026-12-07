import { addDays, type RoutineDay } from "@/lib/day/seoulDay";
import { mergeEntries } from "@/lib/reading/derive";
import type { DeckCard, FlashcardCard, FlashcardEntry, FlashcardReview } from "./types";

/**
 * The whole schedule. A card at step `n` comes back this many days after its anchor day (the day it was added,
 * or the day of the review that last moved it). Edit this table to change how fast words come back.
 */
export const REVIEW_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60] as const;

const LAST_STEP = REVIEW_INTERVAL_DAYS.length - 1;
/** A missed card is sent back to this step: it comes back the next day. */
const MISSED_STEP = 1;

type Position = { readonly step: number; readonly anchorDay: RoutineDay };

const dueDayOf = ({ step, anchorDay }: Position): RoutineDay => addDays(anchorDay, REVIEW_INTERVAL_DAYS[step] ?? 0);

const byTime = (a: FlashcardEntry, b: FlashcardEntry): number =>
  Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id);

/** One review applied to a card's place. A `knew` before the due day is extra practice and changes nothing. */
function applyReview(position: Position, { day, result }: FlashcardReview): Position {
  if (result === "missed") return { step: MISSED_STEP, anchorDay: day };
  if (day < dueDayOf(position)) return position;
  return { step: Math.min(position.step + 1, LAST_STEP), anchorDay: day };
}

const byDue = (a: DeckCard, b: DeckCard): number =>
  a.dueDay.localeCompare(b.dueDay) || byTime(a.card, b.card);

/**
 * The cards still standing and where each is in the schedule, folded from the log. Due cards come first,
 * the most overdue first, then the waiting ones by the day they come back. Reviews are applied in time order;
 * entries held twice count once; a review of a card the log does not hold is ignored.
 */
export function deriveDeck(entries: readonly FlashcardEntry[], today: RoutineDay): readonly DeckCard[] {
  const unique = [...mergeEntries(entries)].sort(byTime);
  const removed = new Set(unique.flatMap((entry) => (entry.kind === "remove" ? [entry.cardId] : [])));
  const cards = new Map<string, { card: FlashcardCard; position: Position }>();
  for (const entry of unique) {
    if (entry.kind === "card" && !removed.has(entry.id)) cards.set(entry.id, { card: entry, position: { step: 0, anchorDay: entry.day } });
  }
  // Reviews come after every card, whatever their timestamps say: a device whose clock ran slow must not lose its reviews.
  for (const entry of unique) {
    const known = entry.kind === "review" ? cards.get(entry.cardId) : undefined;
    if (entry.kind === "review" && known) known.position = applyReview(known.position, entry);
  }
  const deck = [...cards.values()].map(({ card, position }): DeckCard => {
    const dueDay = dueDayOf(position);
    return { card, step: position.step, dueDay, status: dueDay <= today ? "due" : "waiting" };
  });
  const due = deck.filter((entry) => entry.status === "due").sort(byDue);
  return [...due, ...deck.filter((entry) => entry.status === "waiting").sort(byDue)];
}

/**
 * What today's session shows: the due cards, then the cards missed during this session (in the order they were
 * missed) once more at the end. `missedIds` is session state, not part of the log. A missed card is waiting for
 * tomorrow in the deck, and the caller drops its id once the card is known again.
 */
export function sessionCards(deck: readonly DeckCard[], missedIds: readonly string[]): readonly DeckCard[] {
  const due = deck.filter((entry) => entry.status === "due");
  const again = [...new Set(missedIds)].flatMap((id) => deck.filter((entry) => entry.card.id === id && entry.status === "waiting"));
  return [...due, ...again];
}
