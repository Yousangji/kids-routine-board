import { ROUTINE } from "@/config/routine";
import type { ItemId, SectionId } from "./types";

type CatalogItem = { readonly id: ItemId; readonly section: SectionId; readonly label: string; readonly picture: string };

const ITEMS: readonly CatalogItem[] = ROUTINE.flatMap((section) =>
  section.items.map((item) => ({ id: item.id, section: section.id, label: item.label, picture: item.picture })),
);

const BY_ID: ReadonlyMap<string, CatalogItem> = new Map(ITEMS.map((item) => [item.id, item]));

export const SECTION_IDS: readonly SectionId[] = ROUTINE.map((section) => section.id);

export function isSectionId(value: string): value is SectionId {
  return (SECTION_IDS as readonly string[]).includes(value);
}

export function sectionOfItem(id: ItemId): SectionId {
  const item = BY_ID.get(id);
  if (!item) throw new Error(`unknown item ${id}`);
  return item.section;
}

export function itemIdsOf(section: SectionId): readonly ItemId[] {
  return ITEMS.filter((item) => item.section === section).map((item) => item.id);
}

export type ItemInfo = { readonly label: string; readonly picture: string | null };

/**
 * How to show an item id read back from history. An id the routine config no longer lists is named by the
 * part after its section, with no picture: old days keep what they had, whatever the config says now.
 */
export function itemInfo(id: string): ItemInfo {
  const item = BY_ID.get(id);
  if (item) return { label: item.label, picture: item.picture };
  return { label: id.slice(id.indexOf(".") + 1), picture: null };
}
