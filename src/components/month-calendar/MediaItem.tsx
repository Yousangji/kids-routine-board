import { useState } from "react";
import type { DiaryMedia } from "@/lib/diary/media";
import { leftAt, MEDIA_WORDS } from "./mediaWords";

type Props = {
  readonly media: DiaryMedia;
  readonly onRemove: (id: string) => void;
};

/** One voice or video with its native player, and a "지우기" that asks in the page before it removes anything. */
export function MediaItem({ media, onRemove }: Props) {
  const [asking, setAsking] = useState(false);
  const src = `/api/diary/media/${media.id}`;
  const label = `${MEDIA_WORDS.kind[media.kind]} · ${leftAt(media.occurredAt)}`;
  return (
    <li className="day-media__item" data-testid="day-media-item" data-kind={media.kind} data-media-id={media.id}>
      <div className="day-media__item-head">
        <span className="day-media__label">{label}</span>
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
      {media.kind === "audio" ? (
        <audio className="day-media__audio" controls preload="none" src={src} />
      ) : (
        <video className="day-media__video" controls preload="metadata" playsInline src={src} />
      )}
    </li>
  );
}
