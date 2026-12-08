import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE, PHOTO_TYPE } from "@/lib/flashcards/photo";

/** The qualities tried in turn, best first, until the JPEG fits the size limit. */
export const JPEG_QUALITIES: readonly number[] = [0.8, 0.7, 0.6, 0.5, 0.4, 0.3];

/** The photo could not be turned into a small JPEG: it would not open, or would not shrink enough. */
export class PhotoUnreadableError extends Error {}

/** The size with the longest side at most `maxSide`, in the same proportions. A small photo is never enlarged. */
export function scaledSize(width: number, height: number, maxSide: number): { readonly width: number; readonly height: number } {
  const factor = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) };
}

/** The first encoding that is at most `maxBytes`, trying each quality in turn; null when none fits or the browser cannot encode. */
export async function encodeUnderLimit(encode: (quality: number) => Promise<Blob | null>, maxBytes: number): Promise<Blob | null> {
  for (const quality of JPEG_QUALITIES) {
    const blob = await encode(quality);
    if (blob === null) return null;
    if (blob.size <= maxBytes) return blob;
  }
  return null;
}

async function open(file: Blob): Promise<{ readonly image: HTMLImageElement; readonly release: () => void }> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoUnreadableError("the photo could not be decoded");
  }
  return { image, release: () => URL.revokeObjectURL(url) };
}

/**
 * The photo as a small JPEG: decoded, drawn on a canvas with its longest side at most `PHOTO_MAX_SIDE`, and encoded
 * again. Drawing anew drops everything else the file carried, such as where it was taken.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const { image, release } = await open(file);
  try {
    if (image.naturalWidth === 0 || image.naturalHeight === 0) throw new PhotoUnreadableError("the photo has no size");
    const { width, height } = scaledSize(image.naturalWidth, image.naturalHeight, PHOTO_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoUnreadableError("the canvas is not available");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const jpeg = await encodeUnderLimit((quality) => new Promise((resolve) => canvas.toBlob(resolve, PHOTO_TYPE, quality)), PHOTO_MAX_BYTES);
    if (jpeg === null || jpeg.type !== PHOTO_TYPE) throw new PhotoUnreadableError("the photo could not be made small enough");
    return jpeg;
  } finally {
    release();
  }
}
