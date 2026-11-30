import { currentDayConfig } from "@/lib/routine/dayConfig";
import type { DayConfig, RoutineEvent } from "@/lib/routine/types";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { enqueued, parseQueueState, setAsideRejected, withoutPending, type QueueState } from "./queueStorage";
import { createSendQueue, type QueueCounts, type SendQueue, type SendQueueOptions } from "./sendQueue";

export type { FlushResult, FlushStatus, QueueCounts, QueueError } from "./sendQueue";

/** The key kept its first name; `parseQueueState` reads both the old and the current format. */
const KEY = "queue:v1";

export type EventQueue = SendQueue<RoutineEvent>;

type Options = SendQueueOptions & {
  readonly dayConfigFor?: (day: RoutineDay) => DayConfig;
};

const countsOf = (state: QueueState): QueueCounts => ({ pending: state.pending.length, setAside: state.setAside.length });

/** A day queued before configs were captured falls back to the current config, as it always did. */
function configsFor(
  batch: readonly RoutineEvent[],
  captured: readonly DayConfig[],
  dayConfigFor: (day: RoutineDay) => DayConfig,
): readonly DayConfig[] {
  return [...new Set(batch.map((event) => event.day))]
    .sort()
    .map((day) => captured.find((config) => config.day === day) ?? dayConfigFor(day));
}

/**
 * Presses wait here, in IndexedDB, until the server confirms them by id. Nothing in the board
 * waits for this queue, so a paused database or a dead wifi never blocks a button.
 */
export function createEventQueue({ dayConfigFor = currentDayConfig, ...options }: Options = {}): EventQueue {
  return createSendQueue<RoutineEvent, QueueState>(
    {
      key: KEY,
      url: "/api/events",
      parse: parseQueueState,
      enqueue: (state, event) => enqueued(state, event, dayConfigFor),
      withoutPending,
      setAsideRejected,
      pending: (state) => state.pending,
      counts: countsOf,
      body: (batch, state) => ({ events: batch, dayConfigs: configsFor(batch, state.dayConfigs, dayConfigFor) }),
    },
    options,
  );
}

/** The queue this device uses. */
export const sharedQueue = createEventQueue();
