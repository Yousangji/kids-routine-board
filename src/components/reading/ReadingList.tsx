"use client";

import type { ReadingApi } from "@/hooks/useReading";
import { formatDayHeading } from "@/lib/day/formatDay";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { bookCount } from "./readingWords";

type Props = {
  readonly reading: Pick<ReadingApi, "status" | "days" | "remove">;
  readonly today: RoutineDay;
};

/** Notes by day, today first and then the earlier days. It scrolls inside the card, never the page. */
export function ReadingList({ reading, today }: Props) {
  return (
    <section className="reading-list stamp-card" aria-label="읽은 책">
      {reading.status === "failed" ? (
        <p className="history__note" role="status">
          서버에서 기록을 가져오지 못했어요. 이 기기에서 남긴 것만 보여요.
        </p>
      ) : null}
      {reading.status === "loading" ? (
        <p className="history__note" role="status">
          불러오는 중…
        </p>
      ) : null}
      {reading.days.length === 0 && reading.status !== "loading" ? <p className="reading-list__empty">아직 남긴 책이 없어요.</p> : null}
      <div className="reading-list__scroll" data-testid="reading-list">
        {reading.days.map(({ day, notes }) => {
          const { date, weekday } = formatDayHeading(day);
          return (
            <section className="reading-day" key={day} data-day={day} aria-labelledby={`reading-day-${day}`}>
              <h3 className="reading-day__heading" id={`reading-day-${day}`}>
                {day === today ? (
                  <>
                    <span className="reading-day__today">오늘</span>{" "}
                  </>
                ) : null}
                {date} {weekday}
                {notes.length >= 2 ? (
                  <>
                    {" "}
                    <span className="reading-day__count">{bookCount(notes.length)}</span>
                  </>
                ) : null}
              </h3>
              <ul className="reading-day__notes">
                {notes.map((note) => (
                  <li className="reading-note" key={note.id} data-testid="reading-note">
                    <div className="reading-note__text">
                      <strong className="reading-note__title">{note.title}</strong>
                      <p className="reading-note__line">{note.line}</p>
                    </div>
                    <button
                      type="button"
                      className="reading-note__remove"
                      aria-label={`${note.title} 지우기`}
                      onClick={() => reading.remove(note)}
                    >
                      지우기
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
