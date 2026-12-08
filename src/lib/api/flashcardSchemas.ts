import { z } from "zod";
import { MEANING_MAX, normalizeText, WORD_MAX } from "@/lib/flashcards/text";
import { routineDaySchema } from "./schemas";

const text = (max: number) =>
  z
    .string()
    .transform(normalizeText)
    .pipe(z.string().min(1).max(max));

const base = {
  id: z.uuid(),
  day: routineDaySchema,
  occurredAt: z.iso.datetime({ offset: true }),
};

/** A card made before photos existed has no picture kind; it was drawn. */
const pictureSchema = z.enum(["drawn", "photo"]).default("drawn");

const koCardSchema = z.object({
  ...base,
  kind: z.literal("card"),
  lang: z.literal("ko"),
  picture: pictureSchema,
  word: text(WORD_MAX),
  meaning: z.null(),
});

const enCardSchema = z.object({
  ...base,
  kind: z.literal("card"),
  lang: z.literal("en"),
  picture: pictureSchema,
  word: text(WORD_MAX),
  meaning: text(MEANING_MAX),
});

const reviewSchema = z.object({
  ...base,
  kind: z.literal("review"),
  cardId: z.uuid(),
  result: z.enum(["knew", "missed"]),
});

const removeSchema = z.object({
  ...base,
  kind: z.literal("remove"),
  cardId: z.uuid(),
});

/** The two card shapes, told apart by `lang`, so an English card cannot lose its meaning and a Korean one cannot gain one. */
const cardSchema = z.discriminatedUnion("lang", [koCardSchema, enCardSchema]);

/** A flashcard entry as it is stored and sent. Text is trimmed and its whitespace collapsed on the way in. */
export const recordedFlashcardEntrySchema = z.union([cardSchema, reviewSchema, removeSchema]);
