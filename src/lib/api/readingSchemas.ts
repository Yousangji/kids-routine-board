import { z } from "zod";
import { LINE_MAX, normalizeText, TITLE_MAX } from "@/lib/reading/text";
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

const noteSchema = z.object({
  ...base,
  kind: z.literal("note"),
  noteId: z.null(),
  title: text(TITLE_MAX),
  line: text(LINE_MAX),
});

const removeSchema = z.object({
  ...base,
  kind: z.literal("remove"),
  noteId: z.uuid(),
  title: z.null(),
  line: z.null(),
});

/** A reading entry as it is stored and sent. Text is trimmed and its whitespace collapsed on the way in. */
export const recordedReadingEntrySchema = z.discriminatedUnion("kind", [noteSchema, removeSchema]);
