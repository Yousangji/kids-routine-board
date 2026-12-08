"use client";

import { useEffect, useState } from "react";
import { sharedPhotoStore, type PhotoStore } from "@/lib/client/flashcardPhotoStore";
import type { CardPicture } from "@/lib/flashcards/types";

type Found = { readonly cardId: string; readonly url: string | null };

/**
 * The photo of a card while this device still holds it, as an address for an <img> (made on this device and let go
 * of when the card leaves the screen). null: nothing to show from here, ask the server. undefined: still looking,
 * which is brief, so the page does not ask the server for a photo it already has.
 */
export function useLocalPhoto(cardId: string, picture: CardPicture, store: PhotoStore = sharedPhotoStore): string | null | undefined {
  const [found, setFound] = useState<Found | undefined>();

  useEffect(() => {
    if (picture !== "photo") return;
    let cancelled = false;
    let url: string | null = null;
    store
      .get(cardId)
      .then((blob) => {
        if (cancelled) return;
        url = blob ? URL.createObjectURL(blob) : null;
        setFound({ cardId, url });
      })
      .catch((cause: unknown) => {
        console.error("[flashcards] could not read a photo held on the device", cause instanceof Error ? cause.message : "unknown error");
        if (!cancelled) setFound({ cardId, url: null });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [cardId, picture, store]);

  if (picture !== "photo") return null;
  return found?.cardId === cardId ? found.url : undefined;
}
