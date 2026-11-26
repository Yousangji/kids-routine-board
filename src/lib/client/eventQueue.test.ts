import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { doneAll, itemEvent } from "@/lib/routine/testing";
import type { RoutineEvent } from "@/lib/routine/types";
import { deviceKv } from "./deviceStore";
import { createEventQueue } from "./eventQueue";

const DAY = asRoutineDay("2026-11-25");
const QUEUE_KEY = "queue:v1";

type Reply = { status: number; body: unknown } | "offline";

function fakeServer(...replies: Reply[]) {
  const calls: { events: RoutineEvent[]; dayConfigs: { day: string }[] }[] = [];
  const queue = [...replies];
  const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
    calls.push(JSON.parse(String(init?.body)));
    const reply = queue.shift() ?? { status: 200, body: "echo" };
    if (reply === "offline") throw new TypeError("Load failed");
    const body =
      reply.body === "echo"
        ? { ok: true, data: { acceptedIds: calls.at(-1)!.events.map((event) => event.id) }, error: null }
        : reply.body;
    return new Response(JSON.stringify(body), { status: reply.status });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls, fetchSpy: fetchImpl };
}

const accepted = (events: RoutineEvent[]): Reply => ({
  status: 200,
  body: { ok: true, data: { acceptedIds: events.map((event) => event.id) }, error: null },
});

beforeEach(async () => {
  await deviceKv.clear();
});

describe("eventQueue", () => {
  it("collects presses while offline and sends them once, in one request, when the network returns", async () => {
    const server = fakeServer("offline", { status: 200, body: "echo" });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    const presses = doneAll(DAY, ["outing"]);
    for (const press of presses) await queue.enqueue(press);

    expect(await queue.flush()).toMatchObject({ status: "retry", pending: 2 });
    expect(await queue.flush()).toMatchObject({ status: "sent", pending: 0 });
    expect(server.calls[1]?.events.map((e) => e.id)).toEqual(presses.map((e) => e.id));
    expect(await queue.flush()).toMatchObject({ status: "idle" });
    expect(server.fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("sends the day config of every day in the batch", async () => {
    const server = fakeServer();
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent("2026-11-24", "done", "morning.wash", 1));
    await queue.enqueue(itemEvent("2026-11-25", "done", "morning.wash", 2));
    await queue.flush();
    expect(server.calls[0]?.dayConfigs.map((config) => config.day)).toEqual(["2026-11-24", "2026-11-25"]);
  });

  it("keeps the presses the server did not confirm", async () => {
    const [first, second, third] = doneAll(DAY, ["morning"]);
    const server = fakeServer(accepted([first!]), { status: 500, body: { ok: false, data: null, error: { code: "save_failed" } } });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    for (const press of [first!, second!, third!]) await queue.enqueue(press);
    expect(await queue.flush()).toMatchObject({ status: "retry", pending: 2 });
    expect(await queue.counts()).toMatchObject({ pending: 2 });
  });

  it("resends after a failure and finally empties the queue", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 1);
    const server = fakeServer({ status: 500, body: { ok: false, data: null, error: { code: "save_failed" } } }, { status: 200, body: "echo" });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(press);
    await queue.flush();
    expect(await queue.counts()).toMatchObject({ pending: 1 });
    await queue.flush();
    expect(await queue.counts()).toMatchObject({ pending: 0 });
    expect(server.calls.map((call) => call.events[0]?.id)).toEqual([press.id, press.id]);
  });

  it("stops and reports when the server says the device is not unlocked", async () => {
    const server = fakeServer({ status: 401, body: { ok: false, data: null, error: { code: "unauthorized" } } });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    expect(await queue.flush()).toMatchObject({ status: "unauthorized", pending: 1 });
    expect(server.fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("sets aside a press the server names as malformed and sends the rest", async () => {
    const [bad, good] = doneAll(DAY, ["outing"]);
    const server = fakeServer(
      { status: 400, body: { ok: false, data: null, error: { code: "invalid_event", eventIds: [bad!.id] } } },
      { status: 200, body: "echo" },
    );
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(bad!);
    await queue.enqueue(good!);
    expect(await queue.flush()).toMatchObject({ status: "sent", pending: 0 });
    expect(server.calls[1]?.events.map((e) => e.id)).toEqual([good!.id]);
    expect(queue.recentErrors().at(-1)?.message).toContain("invalid_event");
    const reopened = createEventQueue({ fetchImpl: fakeServer().fetchImpl });
    expect(await reopened.counts()).toEqual({ pending: 0, setAside: 1 });
    expect(JSON.stringify(await deviceKv.get(QUEUE_KEY))).toContain(bad!.id);
  });

  it("keeps the whole batch queued when the server rejects it without naming a press", async () => {
    const server = fakeServer({ status: 400, body: { ok: false, data: null, error: { code: "invalid_body" } } });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    expect(await queue.flush()).toEqual({ status: "retry", pending: 1, setAside: 0 });
    expect(queue.recentErrors().at(-1)?.message).toContain("invalid_body");
  });

  it("stops without looping when the server names presses that are not in the batch", async () => {
    const server = fakeServer({ status: 400, body: { ok: false, data: null, error: { code: "invalid_event", eventIds: ["elsewhere"] } } });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    expect(await queue.flush()).toEqual({ status: "retry", pending: 1, setAside: 0 });
  });

  it("shares one request between overlapping flush calls", async () => {
    const server = fakeServer();
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    await Promise.all([queue.flush(), queue.flush(), queue.flush()]);
    expect(server.fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("sends a long queue in chunks", async () => {
    const server = fakeServer();
    const queue = createEventQueue({ fetchImpl: server.fetchImpl, chunkSize: 2 });
    for (const press of doneAll(DAY, ["morning"]).slice(0, 5)) await queue.enqueue(press);
    await queue.flush();
    expect(server.calls.map((call) => call.events.length)).toEqual([2, 2, 1]);
  });

  it("survives an app restart: a new queue instance still has the pending presses", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 1);
    await createEventQueue({ fetchImpl: fakeServer().fetchImpl }).enqueue(press);
    expect(await createEventQueue({ fetchImpl: fakeServer().fetchImpl }).counts()).toMatchObject({ pending: 1 });
  });

  it("stops without looping when the server confirms nothing", async () => {
    const server = fakeServer(accepted([]));
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    expect(await queue.flush()).toMatchObject({ status: "retry", pending: 1 });
  });

  it("treats an unreadable reply as a failure and keeps the presses", async () => {
    const server = fakeServer({ status: 200, body: { surprise: true } });
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    expect(await queue.flush()).toMatchObject({ status: "retry", pending: 1 });
  });

  it("keeps every readable press when one stored press is unreadable, and sets the bad one aside", async () => {
    const [first, second] = doneAll(DAY, ["outing"]);
    await deviceKv.set(QUEUE_KEY, [first, { nonsense: true }]);
    const queue = createEventQueue({ fetchImpl: fakeServer().fetchImpl });
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 1 });
    await queue.enqueue(second!);
    expect(await queue.counts()).toEqual({ pending: 2, setAside: 1 });
    expect(JSON.stringify(await deviceKv.get(QUEUE_KEY))).toContain("nonsense");
  });

  it("reads the earlier stored format (a bare list of presses) without losing any", async () => {
    const presses = doneAll(DAY, ["outing"]);
    await deviceKv.set(QUEUE_KEY, presses);
    const server = fakeServer();
    const queue = createEventQueue({ fetchImpl: server.fetchImpl });
    expect(await queue.flush()).toMatchObject({ status: "sent", pending: 0 });
    expect(server.calls[0]?.events.map((e) => e.id)).toEqual(presses.map((e) => e.id));
  });

  it("never overwrites a stored value it cannot read at all", async () => {
    await deviceKv.set(QUEUE_KEY, "not a queue");
    const queue = createEventQueue({ fetchImpl: fakeServer().fetchImpl });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 1 });
    expect(JSON.stringify(await deviceKv.get(QUEUE_KEY))).toContain("not a queue");
  });

  it("sends the day config captured at the day's first press, even if the config changed before the flush", async () => {
    const atPress = { day: DAY, items: { morning: ["morning.wash"], outing: [], evening: [] } } as const;
    const afterEdit = { day: DAY, items: { morning: ["morning.brush"], outing: [], evening: [] } } as const;
    await createEventQueue({ fetchImpl: fakeServer().fetchImpl, dayConfigFor: () => atPress }).enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    const server = fakeServer();
    const reopened = createEventQueue({ fetchImpl: server.fetchImpl, dayConfigFor: () => afterEdit });
    await reopened.enqueue(itemEvent(DAY, "undo", "morning.wash", 2));
    await reopened.flush();
    expect(server.calls[0]?.dayConfigs).toEqual([atPress]);
  });

  it("captures a fresh config for a day whose earlier presses were all confirmed", async () => {
    let items = ["morning.wash"];
    const dayConfigFor = (day: typeof DAY) => ({ day, items: { morning: items, outing: [], evening: [] } }) as never;
    const server = fakeServer();
    const queue = createEventQueue({ fetchImpl: server.fetchImpl, dayConfigFor });
    await queue.enqueue(itemEvent(DAY, "done", "morning.wash", 1));
    await queue.flush();
    items = ["morning.brush"];
    await queue.enqueue(itemEvent(DAY, "done", "morning.brush", 2));
    await queue.flush();
    expect(server.calls.map((call) => call.dayConfigs)).toEqual([
      [{ day: DAY, items: { morning: ["morning.wash"], outing: [], evening: [] } }],
      [{ day: DAY, items: { morning: ["morning.brush"], outing: [], evening: [] } }],
    ]);
  });

  it("records a device store failure during a flush instead of rejecting", async () => {
    const queue = createEventQueue({ fetchImpl: fakeServer().fetchImpl });
    const spy = vi.spyOn(deviceKv, "get").mockRejectedValueOnce(new Error("idb closed"));
    expect(await queue.flush()).toMatchObject({ status: "retry" });
    expect(queue.recentErrors().at(-1)?.message).toContain("idb closed");
    spy.mockRestore();
  });

  it("queues a press once even if it is enqueued again after a failed save", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 1);
    const queue = createEventQueue({ fetchImpl: fakeServer().fetchImpl });
    await queue.enqueue(press);
    await queue.enqueue(press);
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 0 });
  });
});
