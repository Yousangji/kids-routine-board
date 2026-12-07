import { z } from "zod";
import { failure, jsonError } from "@/lib/api/response";
import { getFlashcardRepository } from "@/lib/db/flashcardRepository";
import { getPictureDrawer } from "@/lib/flashcards/pictureDrawer";
import { checkPictureSvg } from "@/lib/flashcards/pictureSvg";

export const dynamic = "force-dynamic";
/** Drawing takes a few seconds to a minute. */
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

const picture = (svg: string): Response => new Response(svg, { status: 200, headers: PICTURE_HEADERS });

/**
 * The picture of a card. Stored: returned. Not yet: the card is looked up in the log (404 when unknown or removed), the
 * model draws it, the drawing is checked, and it is stored unless another request stored one first; whatever is stored
 * is what is returned, so two requests at once end with one picture. A failed drawing stores nothing, so the next
 * request tries again.
 */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(400, { code: "invalid_id" });
  const repository = getFlashcardRepository();
  try {
    const stored = await repository.findPicture(id.data);
    if (stored !== null) return picture(stored);

    const card = await repository.findCard(id.data);
    if (!card) return jsonError(404, { code: "not_found" });
    const drawer = getPictureDrawer();
    if (!drawer) return jsonError(503, { code: "pictures_not_configured" });

    const drawn = await drawer.drawPicture(card).then(
      (svg) => ({ ok: true as const, svg }),
      (cause: unknown) => ({ ok: false as const, cause }),
    );
    if (!drawn.ok) return failure(502, "draw_failed", drawn.cause);
    const checked = checkPictureSvg(drawn.svg);
    if (!checked.ok) return failure(502, "picture_rejected", new Error(`the drawing was rejected: ${checked.reason}`));

    await repository.savePicture(id.data, checked.svg);
    const kept = await repository.findPicture(id.data);
    return kept === null ? failure(500, "read_failed", new Error("the picture was not found after it was saved")) : picture(kept);
  } catch (error) {
    return failure(500, "read_failed", error);
  }
}
