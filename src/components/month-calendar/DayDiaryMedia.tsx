"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { RecordProblem } from "@/lib/client/audioRecorder";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryMedia, MediaRefusal } from "@/lib/diary/media";
import { flowDay, type MediaFlow } from "@/lib/diary/mediaFlow";
import { CAN_RETRY, countText, FAIL_TEXT, MEDIA_WORDS, RECORD_PROBLEM_TEXT, recordingText, REFUSAL_TEXT, uploadingText } from "./mediaWords";
import { MediaItem } from "./MediaItem";
import "./day-media.css";

export type DayMediaProps = {
  readonly day: RoutineDay;
  readonly items: readonly DiaryMedia[];
  /** The one recording or upload the board has under way, which may belong to another day. */
  readonly flow: MediaFlow;
  readonly recorderSupported: boolean;
  readonly recordProblem: RecordProblem | null;
  readonly onRecord: () => void;
  readonly onStop: () => void;
  readonly onCancel: () => void;
  /** Starts uploading a picked video. Returns why it was refused, or null. */
  readonly onPickVideo: (file: File) => MediaRefusal | null;
  readonly onRetry: () => void;
  readonly onDismiss: () => void;
  readonly onRemove: (id: string) => Promise<boolean>;
};

/**
 * The voices and videos of one day, under the diary box: two big buttons to leave one, what is happening to the one
 * being left, and the day's own as compact rows, one of which at a time opens its native player. A recording still running when the sheet closes is ended and kept; one still waiting for the microphone is dropped.
 */
export function DayDiaryMedia({ day, items, flow, recorderSupported, recordProblem, onRecord, onStop, onCancel, onPickVideo, onRetry, onDismiss, onRemove }: DayMediaProps) {
  const [refusal, setRefusal] = useState<MediaRefusal | null>(null);
  const [removeFailed, setRemoveFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  // Only an item that is still in the list can be open, so removing the open one leaves nothing open.
  const openItem = items.some((media) => media.id === openId) ? openId : null;

  const mine = flowDay(flow) === day;
  const recording = flow.phase === "recording" && mine;
  const busy = flow.phase !== "idle";

  // Closing the sheet keeps a recording that runs. One still waiting for the microphone is dropped: when the
  // microphone arrives there would be nobody to show it to.
  const starting = flow.phase === "starting" && mine;
  const leaving = useRef({ recording, starting, onStop, onCancel });
  useEffect(() => {
    leaving.current = { recording, starting, onStop, onCancel };
  });
  useEffect(
    () => () => {
      if (leaving.current.recording) leaving.current.onStop();
      else if (leaving.current.starting) leaving.current.onCancel();
    },
    [],
  );

  const picked = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared so the same file can be picked again after it was refused or failed.
    event.target.value = "";
    if (file) setRefusal(onPickVideo(file));
  };

  const remove = async (id: string) => {
    setRemoveFailed(false);
    if (!(await onRemove(id))) setRemoveFailed(true);
  };

  return (
    <section className="day-media" aria-label={MEDIA_WORDS.area} data-testid="day-media">
      <div className="day-media__buttons">
        {recorderSupported ? (
          <button
            type="button"
            className="day-media__button"
            data-kind="audio"
            data-active={recording}
            disabled={busy && !recording}
            onClick={() => {
              setRefusal(null);
              if (recording) onStop();
              else onRecord();
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pictures/diary-voice.svg" alt="" width={44} height={44} draggable={false} />
            <span>{recording ? MEDIA_WORDS.stop : MEDIA_WORDS.voice}</span>
          </button>
        ) : null}
        {recording ? (
          <button type="button" className="day-media__side" onClick={onCancel}>
            {MEDIA_WORDS.cancel}
          </button>
        ) : null}
        <button type="button" className="day-media__button" data-kind="video" disabled={busy} onClick={() => picker.current?.click()}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pictures/diary-video.svg" alt="" width={44} height={44} draggable={false} />
          <span>{MEDIA_WORDS.video}</span>
        </button>
        <input ref={picker} className="day-media__picker" type="file" accept="video/*" tabIndex={-1} aria-hidden="true" onChange={picked} />
      </div>

      <div className="day-media__says">
        {flow.phase === "recording" && mine ? (
          <p className="day-media__status" role="timer" data-testid="media-status" data-state="recording">
            {recordingText(flow.seconds)}
            <span className="day-media__hint">{MEDIA_WORDS.recordingLimit}</span>
          </p>
        ) : null}
        {flow.phase === "uploading" && mine ? (
          <p className="day-media__status" role="status" data-testid="media-status" data-state="uploading">
            {uploadingText(flow.step, flow.progress)}
            <progress className="day-media__progress" max={1} value={flow.progress} aria-hidden="true" />
          </p>
        ) : null}
        {flow.phase === "failed" && mine ? (
          <div className="day-media__failed" role="status" data-testid="media-status" data-state="failed">
            <p className="day-media__status">{FAIL_TEXT[flow.reason]}</p>
            {CAN_RETRY[flow.reason] ? (
              <button type="button" className="day-media__side" data-primary="true" onClick={onRetry}>
                {MEDIA_WORDS.retry}
              </button>
            ) : null}
            <button type="button" className="day-media__side" onClick={onDismiss}>
              {MEDIA_WORDS.dismiss}
            </button>
          </div>
        ) : null}
        {busy && !mine ? (
          <p className="day-media__status" role="status">
            {MEDIA_WORDS.busyElsewhere}
          </p>
        ) : null}
        {!busy && recordProblem ? (
          <p className="day-media__status" role="status" data-problem={recordProblem}>
            {RECORD_PROBLEM_TEXT[recordProblem]}
          </p>
        ) : null}
        {!busy && refusal ? (
          <p className="day-media__status" role="status" data-problem={refusal}>
            {REFUSAL_TEXT[refusal]}
          </p>
        ) : null}
        {removeFailed ? (
          <p className="day-media__status" role="status">
            {MEDIA_WORDS.removeFailed}
          </p>
        ) : null}
      </div>

      {items.length > 0 ? (
        <>
          {items.length > 1 ? <p className="day-media__count">{countText(items.length)}</p> : null}
          <ul className="day-media__list" aria-label={MEDIA_WORDS.area}>
            {items.map((media) => (
              <MediaItem key={media.id} media={media} open={media.id === openItem} onToggle={() => setOpenId(media.id === openItem ? null : media.id)} onRemove={remove} />
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
