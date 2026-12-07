import { useEffect, useRef, useState } from "react";
import type { DiaryMedia } from "@/lib/diary/media";
import { leftAt, MEDIA_WORDS } from "./mediaWords";

const KIND_PICTURE = { audio: "/pictures/diary-voice.svg", video: "/pictures/diary-video.svg" } as const;

type Props = {
  readonly media: DiaryMedia;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onRemove: (id: string) => void;
};

/**
 * One voice or video as a compact row: what it is and when, a play button, and a "지우기" that asks in the page before
 * it removes anything. Only while open does it mount its native player, so a closed row fetches nothing.
 */
export function MediaItem({ media, open, onToggle, onRemove }: Props) {
  const [asking, setAsking] = useState(false);
  const item = useRef<HTMLLIElement>(null);
  // The opened row is brought into the list's own window. Only the list moves: scrollIntoView would move the sheet too.
  useEffect(() => {
    const row = item.current;
    const list = row?.parentElement;
    if (!open || !row || !list) return;
    const rowBox = row.getBoundingClientRect();
    const listBox = list.getBoundingClientRect();
    const below = rowBox.bottom - listBox.bottom;
    const above = listBox.top - rowBox.top;
    if (below > 0) list.scrollTop += Math.min(below, -above);
    else if (above > 0) list.scrollTop -= above;
  }, [open]);
  const src = `/api/diary/media/${media.id}`;
  const label = `${MEDIA_WORDS.kind[media.kind]} · ${leftAt(media.occurredAt)}`;
  return (
    <li ref={item} className="day-media__item" data-testid="day-media-item" data-kind={media.kind} data-media-id={media.id}>
      <div className="day-media__item-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="day-media__kind" src={KIND_PICTURE[media.kind]} alt="" width={32} height={32} draggable={false} />
        <span className="day-media__label">{label}</span>
        <button
          type="button"
          className="day-media__play"
          data-open={open}
          aria-expanded={open}
          aria-label={`${label} ${open ? MEDIA_WORDS.close : MEDIA_WORDS.play[media.kind]}`}
          onClick={onToggle}
        >
          {open ? MEDIA_WORDS.close : MEDIA_WORDS.play[media.kind]}
        </button>
        {asking ? (
          <span className="day-media__confirm" role="group" aria-label={MEDIA_WORDS.confirmRemove[media.kind]}>
            <span className="day-media__ask">{MEDIA_WORDS.confirmRemove[media.kind]}</span>
            <button type="button" className="day-media__side" data-danger="true" onClick={() => onRemove(media.id)}>
              {MEDIA_WORDS.confirmYes}
            </button>
            {/* The safe answer takes the focus, so a stray Enter keeps the file. */}
            <button type="button" className="day-media__side" autoFocus onClick={() => setAsking(false)}>
              {MEDIA_WORDS.confirmNo}
            </button>
          </span>
        ) : (
          <button type="button" className="day-media__remove" aria-label={`${label} ${MEDIA_WORDS.remove}`} onClick={() => setAsking(true)}>
            {MEDIA_WORDS.remove}
          </button>
        )}
      </div>
      {open ? (
        media.kind === "audio" ? (
          <audio className="day-media__audio" controls autoPlay preload="none" src={src} />
        ) : (
          <video className="day-media__video" controls autoPlay preload="metadata" playsInline src={src} />
        )
      ) : null}
    </li>
  );
}
