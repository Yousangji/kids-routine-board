// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import type { DiaryMedia } from "@/lib/diary/media";
import type { MediaFlow } from "@/lib/diary/mediaFlow";
import { DayDiaryMedia, type DayMediaProps } from "./DayDiaryMedia";

const DAY = asRoutineDay("2026-11-24");

afterEach(cleanup);

// jsdom has no layout, so it has no scrollIntoView.
Element.prototype.scrollIntoView = vi.fn();

function props(flow: MediaFlow): DayMediaProps {
  return {
    day: DAY,
    items: [],
    flow,
    recorderSupported: true,
    recordProblem: null,
    onRecord: vi.fn(),
    onStop: vi.fn(),
    onCancel: vi.fn(),
    onPickVideo: vi.fn(() => null),
    onRetry: vi.fn(),
    onDismiss: vi.fn(),
    onRemove: vi.fn(async () => true),
  };
}

describe("DayDiaryMedia when the sheet closes", () => {
  it("ends and keeps a recording that is running", () => {
    const shown = props({ phase: "recording", day: DAY, seconds: 3 });
    render(<DayDiaryMedia {...shown} />).unmount();
    expect(shown.onStop).toHaveBeenCalledOnce();
    expect(shown.onCancel).not.toHaveBeenCalled();
  });

  it("drops a recording that is still waiting for the microphone", () => {
    const shown = props({ phase: "starting", day: DAY });
    render(<DayDiaryMedia {...shown} />).unmount();
    expect(shown.onCancel).toHaveBeenCalledOnce();
    expect(shown.onStop).not.toHaveBeenCalled();
  });

  it("does nothing for another day's recording, an upload or an idle sheet", () => {
    const other = asRoutineDay("2026-11-23");
    for (const flow of [{ phase: "recording", day: other, seconds: 1 }, { phase: "starting", day: other }, { phase: "idle" }] as const) {
      const shown = props(flow);
      render(<DayDiaryMedia {...shown} />).unmount();
      expect(shown.onStop).not.toHaveBeenCalled();
      expect(shown.onCancel).not.toHaveBeenCalled();
    }
  });

  it("keeps the voice button off while the microphone is being asked for", () => {
    const view = render(<DayDiaryMedia {...props({ phase: "starting", day: DAY })} />);
    expect(view.container.querySelector<HTMLButtonElement>('[data-kind="audio"]')?.disabled).toBe(true);
  });
});

const item = (n: number, kind: "audio" | "video"): DiaryMedia => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  day: DAY,
  kind,
  mimeType: kind === "audio" ? "audio/mp4" : "video/mp4",
  occurredAt: `2026-11-24T1${n}:00:00+09:00`,
});

const A = item(1, "audio");
const V = item(2, "video");
const B = item(3, "audio");
const idle = { phase: "idle" } as const;
const players = (container: HTMLElement) => [...container.querySelectorAll("audio, video")];
const srcOf = (media: DiaryMedia) => `/api/diary/media/${media.id}`;
const rowOf = (media: DiaryMedia): HTMLElement => {
  const row = document.querySelector<HTMLElement>(`[data-media-id="${media.id}"]`);
  if (!row) throw new Error(`no row for ${media.id}`);
  return row;
};
const playButton = (media: DiaryMedia): HTMLElement => {
  const button = rowOf(media).querySelector<HTMLElement>("button[aria-expanded]");
  if (!button) throw new Error(`no play button for ${media.id}`);
  return button;
};

describe("DayDiaryMedia with several items", () => {
  it("shows every item as a row with no player until one is opened, and counts them", () => {
    const view = render(<DayDiaryMedia {...props(idle)} items={[A, V, B]} />);
    expect(screen.getAllByTestId("day-media-item")).toHaveLength(3);
    expect(players(view.container)).toHaveLength(0);
    expect(screen.getByText("모두 3개")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /듣기/ })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /보기/ })).toHaveLength(1);
  });

  it("does not count a single item", () => {
    render(<DayDiaryMedia {...props(idle)} items={[A]} />);
    expect(screen.queryByText(/모두/)).toBeNull();
  });

  it("opens one item's player on tap, moves it to another, and closes it on the same", () => {
    const view = render(<DayDiaryMedia {...props(idle)} items={[A, V, B]} />);
    fireEvent.click(playButton(A));
    expect(players(view.container).map((p) => p.getAttribute("src"))).toEqual([srcOf(A)]);
    expect((rowOf(A).querySelector("audio") as HTMLAudioElement).autoplay).toBe(true);

    fireEvent.click(playButton(V));
    expect(players(view.container).map((p) => [p.tagName, p.getAttribute("src")])).toEqual([["VIDEO", srcOf(V)]]);
    expect(playButton(A).getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: /닫기/ }));
    expect(players(view.container)).toHaveLength(0);
  });

  it("leaves nothing open when the open item is removed", () => {
    const view = render(<DayDiaryMedia {...props(idle)} items={[A, V, B]} />);
    fireEvent.click(playButton(V));
    expect(players(view.container)).toHaveLength(1);
    view.rerender(<DayDiaryMedia {...props(idle)} items={[A, B]} />);
    expect(players(view.container)).toHaveLength(0);
  });
});
