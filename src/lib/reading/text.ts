export const TITLE_MAX = 80;
export const LINE_MAX = 200;

/**
 * Trims and collapses every run of whitespace and control characters to one space.
 * Postgres refuses a NUL in text, so none may reach the database.
 */
export function normalizeText(raw: string): string {
  return raw.replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim();
}

/** What a speech result becomes in a field: normalised, without the full stop the recogniser adds. */
export function cleanTranscript(raw: string): string {
  return normalizeText(raw).replace(/[.。]+$/, "").trim();
}

/** Characters as the server and the database count them: code points, so an emoji is one. */
export function textLength(text: string): number {
  return [...text].length;
}

const within = (text: string, max: number): boolean => text !== "" && textLength(text) <= max;

export const isTitleValid = (text: string): boolean => within(text, TITLE_MAX);
export const isLineValid = (text: string): boolean => within(text, LINE_MAX);
