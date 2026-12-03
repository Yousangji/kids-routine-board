import { z } from "zod";
import { isDiaryTextValid } from "@/lib/diary/rules";
import { normalizeText } from "@/lib/reading/text";
import { routineDaySchema } from "./schemas";

/** A diary entry as it is stored and sent. The text is tidied on the way in; empty means the diary was erased. */
export const recordedDiaryEntrySchema = z.object({
  id: z.uuid(),
  day: routineDaySchema,
  text: z.string().transform(normalizeText).pipe(z.string().refine(isDiaryTextValid, "too long")),
  occurredAt: z.iso.datetime({ offset: true }),
});
