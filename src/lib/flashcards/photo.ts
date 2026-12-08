/** The most bytes a card's photo may have, on the device before it is stored and at the server before it is saved. */
export const PHOTO_MAX_BYTES = 512 * 1024;

/** The longest side of a photo after the device shrinks it. */
export const PHOTO_MAX_SIDE = 800;

export const PHOTO_TYPE = "image/jpeg";

/** Whether the bytes start the way a JPEG does (FF D8 FF). */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
