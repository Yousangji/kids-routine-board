import { describe, expect, it } from "vitest";
import { EVENT_LIMIT, moreEventsLabel } from "./eventList";

describe("moreEventsLabel", () => {
  it("says nothing when every event fits", () => {
    expect(moreEventsLabel(3, 3)).toBeNull();
    expect(moreEventsLabel(0, 3)).toBeNull();
  });

  it("counts the events left out", () => {
    expect(moreEventsLabel(6, 3)).toBe("외 3개");
    expect(moreEventsLabel(4, 3)).toBe("외 1개");
  });

  it("keeps the portrait list shorter than the landscape column", () => {
    expect(EVENT_LIMIT.port).toBeLessThan(EVENT_LIMIT.land);
    expect(EVENT_LIMIT.port).toBe(3);
  });
});
