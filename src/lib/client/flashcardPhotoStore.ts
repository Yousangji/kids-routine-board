import { z } from "zod";
import { PHOTO_TYPE } from "@/lib/flashcards/photo";
import { deviceKv } from "./deviceStore";
import type { FlushStatus } from "./sendQueue";

const KEY = "flashcard-photos:v1";

export type PhotoFlush = { readonly status: FlushStatus; readonly pending: number };

/** The photos of new cards, kept on this device until the server has them. Nothing on screen waits for the server. */
export type PhotoStore = {
  /** Keeps the photo for a card. It can be read back with `get` at once, before the device store has written it. */
  readonly put: (cardId: string, jpeg: Blob) => Promise<void>;
  /** The photo of a card while this device still holds it, else null. */
  readonly get: (cardId: string) => Promise<Blob | null>;
  readonly drop: (cardId: string) => Promise<void>;
  /** Sends each held photo. Held ones are dropped when the server has them or will never take them. */
  readonly flush: () => Promise<PhotoFlush>;
  readonly count: () => Promise<number>;
};

export type PhotoStoreOptions = { readonly fetchImpl?: typeof fetch };

const recordSchema = z.record(z.string(), z.unknown());

/** Checked by tag, not `instanceof`, so bytes made in another window or worker still count. */
const isBytes = (value: unknown): value is ArrayBuffer => Object.prototype.toString.call(value) === "[object ArrayBuffer]";

const url = (cardId: string): string => `/api/flashcards/${cardId}/picture`;

/** What the server answered to a photo: taken, refused for good, or to be tried again later. */
type Outcome = "taken" | "refused" | "later" | "unauthorized";

function outcomeOf(status: number): Outcome {
  if (status >= 200 && status < 300) return "taken";
  if (status === 401) return "unauthorized";
  return status === 400 || status === 409 || status === 410 || status === 413 ? "refused" : "later";
}

/** Photos are held as bytes: they survive the device store on every browser the board runs on. */
export function createPhotoStore({ fetchImpl }: PhotoStoreOptions = {}): PhotoStore {
  const memory = new Map<string, Blob>();
  let writes: Promise<unknown> = Promise.resolve();

  const readRecord = async (): Promise<Record<string, unknown>> => {
    const parsed = recordSchema.safeParse(await deviceKv.get(KEY));
    return parsed.success ? parsed.data : {};
  };

  /** Read-modify-write steps run one at a time. Values this file cannot read are written back untouched. */
  const update = (change: (record: Record<string, unknown>) => Record<string, unknown>): Promise<void> => {
    const next = writes.then(async () => deviceKv.set(KEY, change(await readRecord())));
    writes = next.catch(() => undefined);
    return next;
  };

  const held = async (): Promise<readonly (readonly [string, Blob])[]> =>
    Object.entries(await readRecord()).flatMap(([id, bytes]) => (isBytes(bytes) ? [[id, new Blob([bytes], { type: PHOTO_TYPE })] as const] : []));

  const send = async (cardId: string, jpeg: Blob): Promise<Outcome> => {
    try {
      const response = await (fetchImpl ?? fetch)(url(cardId), { method: "PUT", headers: { "Content-Type": PHOTO_TYPE }, body: await jpeg.arrayBuffer() });
      const outcome = outcomeOf(response.status);
      if (outcome === "refused") console.error(`[flashcards] the server will not take the photo of card ${cardId}: ${response.status}`);
      return outcome;
    } catch {
      return "later";
    }
  };

  const drop = (cardId: string): Promise<void> => {
    memory.delete(cardId);
    return update((record) => Object.fromEntries(Object.entries(record).filter(([id]) => id !== cardId)));
  };

  return {
    put(cardId, jpeg) {
      memory.set(cardId, jpeg);
      return jpeg.arrayBuffer().then((bytes) => update((record) => ({ ...record, [cardId]: bytes })));
    },

    async get(cardId) {
      const known = memory.get(cardId);
      if (known) return known;
      return (await held()).find(([id]) => id === cardId)?.[1] ?? null;
    },

    drop,

    async flush() {
      let taken = 0;
      let kept = 0;
      for (const [cardId, jpeg] of await held()) {
        const outcome = await send(cardId, jpeg);
        if (outcome === "unauthorized") return { status: "unauthorized", pending: (await held()).length };
        if (outcome === "later") kept += 1;
        else {
          await drop(cardId);
          if (outcome === "taken") taken += 1;
        }
      }
      return { status: kept > 0 ? "retry" : taken > 0 ? "sent" : "idle", pending: kept };
    },

    async count() {
      return (await held()).length;
    },
  };
}

/** The photo store this device uses. */
export const sharedPhotoStore = createPhotoStore();
