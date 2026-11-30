function idOf(raw: unknown): string | null {
  const id = (raw as { id?: unknown } | null)?.id;
  return typeof id === "string" ? id : null;
}

/** The ids of the candidates that have one, so a 400 can name them for the device. */
export function idsOf(raws: readonly unknown[]): readonly string[] {
  return raws.map(idOf).filter((id): id is string => id !== null);
}
