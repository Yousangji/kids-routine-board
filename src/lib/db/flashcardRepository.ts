import type { Sql } from "postgres";
import { z } from "zod";
import { recordedFlashcardEntrySchema } from "@/lib/api/flashcardSchemas";
import type { FlashcardCard, FlashcardEntry } from "@/lib/flashcards/types";
import { getSql } from "./sharedSql";

/**
 * How many entries the tab reads. A card costs a few entries over its life, so 5000 is years of a family's words.
 * The newest are kept: an older card whose entries are cut off simply leaves the deck, and its reviews are ignored.
 */
export const FLASHCARD_ENTRY_LIMIT = 5000;

/** All SQL for flashcards lives in this file. Values are always passed as parameters. */
export type FlashcardRepository = {
  /** Saves the entries in one transaction, ignoring ids it already holds. Returns every id it now holds. */
  readonly saveEntries: (entries: readonly FlashcardEntry[]) => Promise<readonly string[]>;
  /** The newest `FLASHCARD_ENTRY_LIMIT` entries, oldest first. */
  readonly findEntries: () => Promise<readonly FlashcardEntry[]>;
  /** A card that stands: null when the id is unknown, is not a card, or the card was removed. */
  readonly findCard: (id: string) => Promise<FlashcardCard | null>;
  /** Whether the log holds a remove for this card. */
  readonly isCardRemoved: (id: string) => Promise<boolean>;
  /** The photo of a card, or null when none has been saved. */
  readonly findPhoto: (cardId: string) => Promise<Uint8Array | null>;
  /** Stores a photo unless the card already has one. The first photo stays. */
  readonly savePhoto: (cardId: string, jpeg: Uint8Array) => Promise<void>;
  readonly findPicture: (cardId: string) => Promise<string | null>;
  /** Stores a picture unless the card already has one. The first picture stays. */
  readonly savePicture: (cardId: string, svg: string) => Promise<void>;
  /** When drawing this card last failed, or null when it never has. */
  readonly findDrawFailure: (cardId: string) => Promise<Date | null>;
  /** Notes that drawing this card failed just now. */
  readonly saveDrawFailure: (cardId: string) => Promise<void>;
};

const rowSchema = z.object({
  id: z.string(),
  day: z.string(),
  kind: z.string(),
  card_id: z.string().nullable(),
  lang: z.string().nullable(),
  word: z.string().nullable(),
  meaning: z.string().nullable(),
  picture: z.string().nullable(),
  result: z.string().nullable(),
  occurred_at: z.union([z.date(), z.string()]),
});

function toEntry(row: z.infer<typeof rowSchema>): FlashcardEntry | null {
  const parsed = recordedFlashcardEntrySchema.safeParse({
    id: row.id,
    day: row.day,
    kind: row.kind,
    cardId: row.card_id,
    lang: row.lang,
    word: row.word,
    meaning: row.meaning,
    picture: row.picture ?? undefined,
    result: row.result,
    occurredAt: new Date(row.occurred_at).toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

function readEntries(rows: readonly unknown[]): readonly FlashcardEntry[] {
  const entries = rows.map((row) => toEntry(rowSchema.parse(row)));
  const valid = entries.filter((entry): entry is FlashcardEntry => entry !== null);
  if (valid.length < entries.length) {
    console.error(`[db] ${entries.length - valid.length} flashcard_entries row(s) were malformed and left out`);
  }
  return valid;
}

export function createFlashcardRepository(sql: Sql): FlashcardRepository {
  return {
    async saveEntries(entries) {
      await sql.begin(async (tx) => {
        for (const entry of entries) {
          const card = entry.kind === "card" ? entry : null;
          const target = entry.kind === "card" ? null : entry;
          await tx`
            insert into flashcard_entries (id, day, kind, card_id, lang, word, meaning, picture, result, occurred_at)
            values (${entry.id}::uuid, ${entry.day}::date, ${entry.kind}, ${target?.cardId ?? null}::uuid, ${card?.lang ?? null}, ${card?.word ?? null},
                    ${card?.meaning ?? null}, ${card?.picture ?? null}, ${entry.kind === "review" ? entry.result : null}, ${entry.occurredAt}::timestamptz)
            on conflict (id) do nothing`;
        }
      });
      return entries.map((entry) => entry.id);
    },

    async findEntries() {
      const rows = await sql`
        select * from (
          select id::text as id, to_char(day, 'YYYY-MM-DD') as day, kind, card_id::text as card_id, lang, word, meaning, picture, result, occurred_at, received_at
          from flashcard_entries
          order by occurred_at desc, received_at desc, id desc
          limit ${FLASHCARD_ENTRY_LIMIT}::int
        ) newest
        order by occurred_at, received_at, id`;
      return readEntries(rows);
    },

    async findCard(id) {
      const rows = await sql`
        select id::text as id, to_char(day, 'YYYY-MM-DD') as day, kind, card_id::text as card_id, lang, word, meaning, picture, result, occurred_at
        from flashcard_entries card
        where card.id = ${id}::uuid and card.kind = 'card'
          and not exists (select 1 from flashcard_entries gone where gone.kind = 'remove' and gone.card_id = card.id)`;
      const found = readEntries(rows)[0];
      return found?.kind === "card" ? found : null;
    },

    async isCardRemoved(id) {
      const rows = await sql`select 1 from flashcard_entries where kind = 'remove' and card_id = ${id}::uuid limit 1`;
      return rows.length > 0;
    },

    async findPhoto(cardId) {
      const rows = await sql`select jpeg from flashcard_photos where card_id = ${cardId}::uuid`;
      const found = z.object({ jpeg: z.instanceof(Uint8Array) }).optional().parse(rows[0]);
      return found ? new Uint8Array(found.jpeg) : null;
    },

    async savePhoto(cardId, jpeg) {
      await sql`insert into flashcard_photos (card_id, jpeg) values (${cardId}::uuid, ${Buffer.from(jpeg)}) on conflict (card_id) do nothing`;
    },

    async findPicture(cardId) {
      const rows = await sql`select svg from flashcard_pictures where card_id = ${cardId}::uuid`;
      return z.object({ svg: z.string() }).optional().parse(rows[0])?.svg ?? null;
    },

    async savePicture(cardId, svg) {
      await sql`insert into flashcard_pictures (card_id, svg) values (${cardId}::uuid, ${svg}) on conflict (card_id) do nothing`;
    },

    async findDrawFailure(cardId) {
      const rows = await sql`select failed_at from flashcard_picture_failures where card_id = ${cardId}::uuid`;
      return z.object({ failed_at: z.coerce.date() }).optional().parse(rows[0])?.failed_at ?? null;
    },

    async saveDrawFailure(cardId) {
      await sql`
        insert into flashcard_picture_failures (card_id) values (${cardId}::uuid)
        on conflict (card_id) do update set failed_at = now()`;
    },
  };
}

let shared: FlashcardRepository | undefined;

/** The repository used by the route handlers, on the same client as the events repository. */
export function getFlashcardRepository(): FlashcardRepository {
  shared ??= createFlashcardRepository(getSql());
  return shared;
}
