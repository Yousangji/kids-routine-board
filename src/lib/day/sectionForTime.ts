import type { SectionId } from "@/lib/routine/types";
import { seoulHour, type Instant } from "./seoulDay";

type Boundaries = {
  readonly rolloverHour: number;
  readonly morningUntilHour: number;
  readonly outingUntilHour: number;
};

/** First screen for a moment in time. The clock only picks the first screen, never what counts. */
export function sectionForTime(instant: Instant, boundaries: Boundaries): SectionId {
  const hour = seoulHour(instant);
  if (hour >= boundaries.rolloverHour && hour < boundaries.morningUntilHour) return "morning";
  if (hour >= boundaries.morningUntilHour && hour < boundaries.outingUntilHour) return "outing";
  return "evening";
}
