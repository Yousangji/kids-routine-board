import { z } from "zod";
import { failure, jsonError, jsonOk } from "@/lib/api/response";
import { getFlashcardRepository } from "@/lib/db/flashcardRepository";
import { DRAW_RETRY_AFTER_MS, getPictureDrawer, ModelUnavailableError } from "@/lib/flashcards/pictureDrawer";
import { checkPictureSvg } from "@/lib/flashcards/pictureSvg";
import { looksLikeJpeg, PHOTO_MAX_BYTES, PHOTO_TYPE } from "@/lib/flashcards/photo";

export const dynamic = "force-dynamic";
/** Drawing takes a few seconds to a minute. The drawer gives up before this, so a slow drawing ends as a 502, not a killed function. */
export const maxDuration = 90;

type Context = { readonly params: Promise<{ readonly id: string }> };

/**
 * The picture is a drawing, shown only through an <img>. These headers keep it inert even if it is opened on its
 * own: no script runs in an image document, and the policy forbids loading anything else.
 */
const PICTURE_HEADERS = {
  "Content-Type": "image/svg+xml",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
  // A card's picture never changes once stored.
  "Cache-Control": "private, max-age=31536000, immutable",
} as const;

/** A photo is also shown only through an <img>; nothing it holds may load or run. */
const PHOTO_HEADERS = {
  "Content-Type": PHOTO_TYPE,
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
  "Cache-Control": "private, max-age=31536000, immutable",
} as const;

const photo = (jpeg: Uint8Array): Response => new Response(Buffer.from(jpeg), { status: 200, headers: PHOTO_HEADERS });

const picture = (svg: string): Response => new Response(svg, { status: 200, headers: PICTURE_HEADERS });

/**
 * The picture of a card. Stored (a drawing, or the parent's photo): returned. A photo card whose photo has not arrived
 * answers 404 photo_pending and is never drawn. Not yet, for a drawn card: the card is looked up in the log (404 when unknown or removed), the
 * model draws it, the drawing is checked, and it is stored unless another request stored one first; whatever is stored
 * is what is returned, so two requests at once end with one picture. A failed drawing stores no picture, only the
 * time it failed: requests inside the next hour answer 502 without asking the model, and after that it is tried again.
 */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(400, { code: "invalid_id" });
  const repository = getFlashcardRepository();
  try {
    const [stored, photoBytes] = await Promise.all([repository.findPicture(id.data), repository.findPhoto(id.data)]);
    if (stored !== null) return picture(stored);
    const card = await repository.findCard(id.data);
    // A photo the parent took off with its card is no longer shown.
    if (!card) return jsonError(404, { code: "not_found" });
    if (photoBytes !== null) return photo(photoBytes);
    if (card.picture === "photo") return jsonError(404, { code: "photo_pending" });
    const drawer = getPictureDrawer();
    if (!drawer) return jsonError(503, { code: "pictures_not_configured" });

    const failedAt = await repository.findDrawFailure(id.data);
    if (failedAt && Date.now() - failedAt.getTime() < DRAW_RETRY_AFTER_MS) return jsonError(502, { code: "draw_failed_recently" });

    const drawn = await drawer.drawPicture(card).then(
      (svg) => ({ ok: true as const, svg }),
      (cause: unknown) => ({ ok: false as const, cause }),
    );
    // A model too busy to answer drew nothing and cost nothing: the next request asks again at once.
    if (!drawn.ok && drawn.cause instanceof ModelUnavailableError) return failure(502, "model_busy", drawn.cause);
    const checked = drawn.ok ? checkPictureSvg(drawn.svg) : null;
    if (!checked?.ok) {
      await repository.saveDrawFailure(id.data);
      if (!drawn.ok) return failure(502, "draw_failed", drawn.cause);
      return failure(502, "picture_rejected", new Error(`the drawing was rejected: ${checked?.ok === false ? checked.reason : "unknown"}`));
    }

    await repository.savePicture(id.data, checked.svg);
    const kept = await repository.findPicture(id.data);
    return kept === null ? failure(500, "read_failed", new Error("the picture was not found after it was saved")) : picture(kept);
  } catch (error) {
    return failure(500, "read_failed", error);
  }
}

/** The bytes of the body, or null once they pass `max`, without reading the rest. */
async function readCapped(request: Request, max: number): Promise<Uint8Array | null> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

/**
 * The photo of a photo card, sent by the device that shrank it: the raw JPEG as the body. The first photo stays,
 * so a retry that arrives twice is harmless and answers 200 both times.
 */
export async function PUT(request: Request, { params }: Context): Promise<Response> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(400, { code: "invalid_id" });
  if (request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== PHOTO_TYPE) return jsonError(400, { code: "invalid_photo" });
  if (Number(request.headers.get("Content-Length") ?? 0) > PHOTO_MAX_BYTES) return jsonError(413, { code: "photo_too_large" });
  const repository = getFlashcardRepository();
  try {
    const card = await repository.findCard(id.data);
    // A removed card will never take a photo; one the log does not hold yet may still arrive.
    if (!card) return (await repository.isCardRemoved(id.data)) ? jsonError(410, { code: "card_removed" }) : jsonError(404, { code: "not_found" });
    if (card.picture !== "photo") return jsonError(409, { code: "not_a_photo_card" });
    const bytes = await readCapped(request, PHOTO_MAX_BYTES);
    if (bytes === null) return jsonError(413, { code: "photo_too_large" });
    if (!looksLikeJpeg(bytes)) return jsonError(400, { code: "invalid_photo" });
    await repository.savePhoto(id.data, bytes);
    return jsonOk({ saved: true });
  } catch (error) {
    return failure(500, "save_failed", error);
  }
}
