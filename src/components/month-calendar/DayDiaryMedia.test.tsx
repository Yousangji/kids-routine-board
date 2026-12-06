// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import type { MediaFlow } from "@/lib/diary/mediaFlow";
import { DayDiaryMedia, type DayMediaProps } from "./DayDiaryMedia";

const DAY = asRoutineDay("2026-11-24");

afterEach(cleanup);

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
