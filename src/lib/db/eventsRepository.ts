import type postgres from "postgres";
import type { Sql, TransactionSql } from "postgres";
import { z } from "zod";
import { recordedDayConfigSchema, recordedEventSchema } from "@/lib/api/schemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DayConfig, RoutineEvent } from "@/lib/routine/types";
import { getSql } from "./sharedSql";

/** All SQL for the app lives in this file. Values are always passed as parameters. */
export type EventsRepository = {
  readonly insertEvents: (events: readonly RoutineEvent[]) => Promise<readonly string[]>;
  readonly findEventsByDayRange: (from: RoutineDay, to: RoutineDay) => Promise<readonly RoutineEvent[]>;
  readonly upsertDayConfig: (config: DayConfig) => Promise<void>;
  readonly findDayConfigs: (from: RoutineDay, to: RoutineDay) => Promise<readonly DayConfig[]>;
  /** Saves presses and the day configs that came with them in one transaction. Returns the saved press ids. */
  readonly saveBatch: (events: readonly RoutineEvent[], configs: readonly DayConfig[]) => Promise<readonly string[]>;
};

type Executor = Sql | TransactionSql;

const eventRowSchema = z.object({
  id: z.string(),
  day: z.string(),
  section: z.string().nullable(),
  item_id: z.string().nullable(),
  kind: z.string(),
  occurred_at: z.union([z.date(), z.string()]),
});

const configRowSchema = z.object({ day: z.string(), items: z.unknown() });

async function insertOne(sql: Executor, event: RoutineEvent): Promise<void> {
  await sql`
    insert into routine_events (id, day, section, item_id, kind, occurred_at)
    values (${event.id}::uuid, ${event.day}::date, ${event.section}, ${event.itemId}, ${event.kind}, ${event.occurredAt}::timestamptz)
    on conflict (id) do nothing`;
}

/** The latest config sent for a day wins, so a routine changed during the day is the one history judges by. */
async function upsertOne(sql: Executor, config: DayConfig): Promise<void> {
  await sql`
    insert into day_configs (day, items)
    values (${config.day}::date, ${sql.json(config.items as unknown as postgres.JSONValue)})
    on conflict (day) do update set items = excluded.items`;
}

function toEvent(row: z.infer<typeof eventRowSchema>): RoutineEvent | null {
  const occurredAt = row.occurred_at instanceof Date ? row.occurred_at.toISOString() : new Date(row.occurred_at).toISOString();
  const parsed = recordedEventSchema.safeParse({
    id: row.id,
    day: row.day,
    kind: row.kind,
    section: row.section,
    itemId: row.item_id,
    occurredAt,
  });
  return parsed.success ? parsed.data : null;
}

function toConfig(row: z.infer<typeof configRowSchema>): DayConfig | null {
  const parsed = recordedDayConfigSchema.safeParse({ day: row.day, items: row.items });
  return parsed.success ? parsed.data : null;
}

function keepValid<T>(what: string, rows: readonly (T | null)[]): readonly T[] {
  const valid = rows.filter((row): row is T => row !== null);
  if (valid.length < rows.length) {
    console.error(`[db] ${rows.length - valid.length} ${what} row(s) were malformed and left out`);
  }
  return valid;
}

export function createEventsRepository(sql: Sql): EventsRepository {
  return {
    async insertEvents(events) {
      await sql.begin(async (tx) => {
        for (const event of events) await insertOne(tx, event);
      });
      return events.map((event) => event.id);
    },

    async findEventsByDayRange(from, to) {
      const rows = await sql`
        select id::text as id, to_char(day, 'YYYY-MM-DD') as day, section, item_id, kind, occurred_at
        from routine_events
        where day between ${from}::date and ${to}::date
        order by occurred_at, received_at, id`;
      return keepValid("routine_events", rows.map((row) => toEvent(eventRowSchema.parse(row))));
    },

    async upsertDayConfig(config) {
      await upsertOne(sql, config);
    },

    async findDayConfigs(from, to) {
      const rows = await sql`
        select to_char(day, 'YYYY-MM-DD') as day, items
        from day_configs
        where day between ${from}::date and ${to}::date
        order by day`;
      return keepValid("day_configs", rows.map((row) => toConfig(configRowSchema.parse(row))));
    },

    async saveBatch(events, configs) {
      await sql.begin(async (tx) => {
        for (const config of configs) await upsertOne(tx, config);
        for (const event of events) await insertOne(tx, event);
      });
      return events.map((event) => event.id);
    },
  };
}

let shared: EventsRepository | undefined;

/** The repository used by the route handlers, built from DATABASE_URL on first use. */
export function getEventsRepository(): EventsRepository {
  if (!shared) {
    shared = createEventsRepository(getSql());
  }
  return shared;
}

