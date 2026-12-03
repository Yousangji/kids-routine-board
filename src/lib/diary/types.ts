import type { RoutineDay } from "@/lib/day/seoulDay";

/** What was written for a day at one moment. The log is append-only; a day shows its latest entry. Empty text means the diary was erased. */
export type DiaryEntry = { readonly id: string; readonly day: RoutineDay; readonly text: string; readonly occurredAt: string };
