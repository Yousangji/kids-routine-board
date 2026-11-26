import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { dayEvent, doneAll, fullDayConfig, itemEvent } from "@/lib/routine/testing";
import type { RoutineEvent } from "@/lib/routine/types";
import { connectionOptions } from "./connection";
import { applyMigrations } from "./migrate";
import { createEventsRepository, type EventsRepository } from "./eventsRepository";

/**
 * Runs the real migration and the real SQL against PGlite (WebAssembly Postgres) behind a TCP socket,
 * through the same postgres.js driver and options the app uses with Supabase's pooler.
 */
const DAY = asRoutineDay("2026-11-24");
const NEXT = asRoutineDay("2026-11-25");

let db: PGlite;
let server: PGLiteSocketServer;
let sql: Sql;
let repository: EventsRepository;
let migrationNames: readonly string[] = [];

beforeAll(async () => {
  db = await PGlite.create();
  server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const address = server.getServerConn();
  const url = `postgres://postgres@${address}/postgres`;
  sql = postgres(url, connectionOptions(url));
  const directory = new URL("../../../db/migrations/", import.meta.url);
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  migrationNames = names;
  await applyMigrations(sql, await Promise.all(names.map(async (name) => ({ name, sql: await readFile(new URL(name, directory), "utf8") }))));
  repository = createEventsRepository(sql);
}, 60_000);

afterAll(async () => {
  await sql.end({ timeout: 2 });
  await server.stop();
  await db.close();
});

beforeEach(async () => {
  await sql`truncate routine_events, day_configs`;
});

describe("applyMigrations", () => {
  it("applies a file once and records it", async () => {
    const again = await applyMigrations(sql, [{ name: "001_init.sql", sql: "select 1/0" }]);
    expect(again).toEqual([]);
    const rows = await sql`select name from schema_migrations order by name`;
    expect(rows.map((row) => row.name)).toEqual(migrationNames);
  });

  it("locks every table, the migration record included, for Supabase's API roles", async () => {
    const rows = await sql`select relname, relrowsecurity from pg_class where relname in ('routine_events', 'day_configs', 'schema_migrations')`;
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.relrowsecurity === true)).toBe(true);
  });

  it("rolls a failing file back and does not record it", async () => {
    await expect(applyMigrations(sql, [{ name: "002_bad.sql", sql: "create table t_half (id int); select 1/0;" }])).rejects.toThrow();
    const rows = await sql`select to_regclass('t_half') as exists`;
    expect(rows[0]?.exists).toBeNull();
    expect((await sql`select name from schema_migrations where name = '002_bad.sql'`).length).toBe(0);
  });
});

describe("events", () => {
  it("stores a press and reads it back as the same typed event", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 5);
    await repository.insertEvents([press]);
    expect(await repository.findEventsByDayRange(DAY, DAY)).toEqual([press]);
  });

  it("keeps one row when the same id is sent twice and reports the id as saved both times", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 5);
    expect(await repository.insertEvents([press])).toEqual([press.id]);
    expect(await repository.insertEvents([press])).toEqual([press.id]);
    expect(await repository.findEventsByDayRange(DAY, DAY)).toHaveLength(1);
  });

  it("stores day events without a section or item", async () => {
    const rest = dayEvent(DAY, "rest", 9);
    await repository.insertEvents([rest]);
    expect(await repository.findEventsByDayRange(DAY, DAY)).toEqual([rest]);
  });

  it("returns only days inside the inclusive range, ordered by press time", async () => {
    const early = itemEvent(DAY, "done", "morning.wash", 1);
    const late = itemEvent(DAY, "undo", "morning.wash", 8);
    const nextDay = itemEvent(NEXT, "done", "morning.wash", 3);
    const outside = itemEvent("2026-11-20", "done", "morning.wash", 2);
    await repository.insertEvents([late, nextDay, outside, early]);
    expect((await repository.findEventsByDayRange(DAY, NEXT)).map((e) => e.id)).toEqual([early.id, nextDay.id, late.id]);
  });

  it("returns presses and day configs for items removed from the routine config since", async () => {
    const removed = itemEvent(DAY, "done", "morning.removed", 1);
    const oldConfig = { day: DAY, items: { morning: ["morning.removed"], outing: [], evening: [] } } as const;
    await repository.saveBatch([removed], [oldConfig]);
    expect(await repository.findEventsByDayRange(DAY, DAY)).toEqual([removed]);
    expect(await repository.findDayConfigs(DAY, DAY)).toEqual([oldConfig]);
  });

  it("refuses a rest event that carries an item (database constraint)", async () => {
    await expect(
      sql`insert into routine_events (id, day, section, item_id, kind, occurred_at)
          values (gen_random_uuid(), '2026-11-24', 'morning', 'morning.wash', 'rest', now())`,
    ).rejects.toThrow(/routine_events_shape_check/);
  });
});

describe("day configs", () => {
  it("saves the first config of a day and ignores later ones", async () => {
    const first = fullDayConfig(DAY);
    const later = { day: DAY, items: { ...first.items, morning: ["morning.wash"] as const } };
    await repository.upsertDayConfig(first);
    await repository.upsertDayConfig(later);
    expect(await repository.findDayConfigs(DAY, DAY)).toEqual([first]);
  });

  it("returns configs for the requested range only", async () => {
    await repository.upsertDayConfig(fullDayConfig(DAY));
    await repository.upsertDayConfig(fullDayConfig(NEXT));
    expect((await repository.findDayConfigs(NEXT, NEXT)).map((config) => config.day)).toEqual([NEXT]);
  });
});

describe("saveBatch", () => {
  it("saves presses with their day configs", async () => {
    const events = doneAll(DAY, ["outing"]);
    expect(await repository.saveBatch(events, [fullDayConfig(DAY)])).toEqual(events.map((e) => e.id));
    expect(await repository.findEventsByDayRange(DAY, DAY)).toHaveLength(events.length);
    expect(await repository.findDayConfigs(DAY, DAY)).toHaveLength(1);
  });

  it("saves nothing when one press fails (all or nothing)", async () => {
    const good = itemEvent(DAY, "done", "morning.wash", 1);
    const broken = { ...itemEvent(DAY, "done", "morning.brush", 2), section: null, itemId: null } as unknown as RoutineEvent;
    await expect(repository.saveBatch([good, broken], [fullDayConfig(DAY)])).rejects.toThrow();
    expect(await repository.findEventsByDayRange(DAY, DAY)).toEqual([]);
    expect(await repository.findDayConfigs(DAY, DAY)).toEqual([]);
  });
});
