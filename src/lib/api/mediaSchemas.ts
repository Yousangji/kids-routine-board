import { z } from "zod";
import { isMediaSizeAllowed, isMediaTypeAllowed } from "@/lib/diary/media";
import { routineDaySchema } from "./schemas";

const kindSchema = z.enum(["audio", "video"]);

/**
 * What a device sends to start leaving a voice or video. The type and size limits belong to the kind, so a body
 * is checked against its own kind. Whether the day takes one is the route's check, against the server's clock.
 */
export const startMediaBodySchema = z
  .object({
    id: z.uuid(),
    day: routineDaySchema,
    kind: kindSchema,
    mimeType: z.string().min(1).max(100),
    bytes: z.number().int().positive(),
  })
  .refine((body) => isMediaTypeAllowed(body.kind, body.mimeType), { path: ["mimeType"], message: "type not allowed" })
  .refine((body) => isMediaSizeAllowed(body.kind, body.bytes), { path: ["bytes"], message: "size not allowed" });

export type StartMediaBody = z.output<typeof startMediaBodySchema>;

/** A voice or video as the device is told about it. */
export const diaryMediaSchema = z.object({
  id: z.uuid(),
  day: routineDaySchema,
  kind: kindSchema,
  mimeType: z.string(),
  occurredAt: z.iso.datetime({ offset: true }),
});

export const mediaListReplySchema = z.object({ configured: z.boolean(), media: z.array(diaryMediaSchema) });
/** A session to send the bytes to, or word that Drive already holds them all (a retry after the answer to the put was lost). */
export const startMediaReplySchema = z.union([z.object({ uploadUrl: z.url() }), z.object({ uploaded: z.literal(true) })]);
export const removeMediaReplySchema = z.object({ removed: z.literal(true) });

export type MediaListReply = z.output<typeof mediaListReplySchema>;
