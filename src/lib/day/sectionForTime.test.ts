import { describe, expect, it } from "vitest";
import { CLOCK_RULES } from "@/config/routine";
import { sectionForTime } from "./sectionForTime";

const at = (hhmm: string) => `2026-11-25T${hhmm}:00+09:00`;

describe("sectionForTime", () => {
  it("shows morning from 04:00 until 10:59", () => {
    expect(sectionForTime(at("04:00"), CLOCK_RULES)).toBe("morning");
    expect(sectionForTime(at("10:59"), CLOCK_RULES)).toBe("morning");
  });

  it("shows outing from 11:00 until 17:59", () => {
    expect(sectionForTime(at("11:00"), CLOCK_RULES)).toBe("outing");
    expect(sectionForTime(at("17:59"), CLOCK_RULES)).toBe("outing");
  });

  it("shows evening from 18:00 through the night until 03:59", () => {
    expect(sectionForTime(at("18:00"), CLOCK_RULES)).toBe("evening");
    expect(sectionForTime(at("23:30"), CLOCK_RULES)).toBe("evening");
    expect(sectionForTime(at("03:59"), CLOCK_RULES)).toBe("evening");
  });

  it("uses boundaries from the config it is given", () => {
    const rules = { ...CLOCK_RULES, morningUntilHour: 9 };
    expect(sectionForTime(at("09:30"), rules)).toBe("outing");
  });
});
