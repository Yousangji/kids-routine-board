import { describe, expect, it } from "vitest";
import { conditionForCode, mostSevereCondition, pm25LevelOf, precipitationLabel } from "./conditions";

describe("conditionForCode", () => {
  it.each([
    [0, "clear"],
    [1, "partlyCloudy"],
    [2, "partlyCloudy"],
    [3, "cloudy"],
    [45, "fog"],
    [48, "fog"],
    [51, "rain"],
    [55, "rain"],
    [57, "rain"],
    [61, "rain"],
    [65, "rain"],
    [67, "rain"],
    [80, "rain"],
    [82, "rain"],
    [71, "snow"],
    [75, "snow"],
    [77, "snow"],
    [85, "snow"],
    [86, "snow"],
    [95, "thunder"],
    [96, "thunder"],
    [99, "thunder"],
  ] as const)("maps WMO code %i to %s", (code, condition) => {
    expect(conditionForCode(code)).toBe(condition);
  });

  it("answers null for a code that is not in the table", () => {
    expect(conditionForCode(42)).toBeNull();
    expect(conditionForCode(-1)).toBeNull();
  });
});

describe("mostSevereCondition", () => {
  it("picks the most severe condition of the window, not the latest or the most frequent", () => {
    expect(mostSevereCondition([0, 0, 1, 3, 61, 2, 0])).toBe("rain");
    expect(mostSevereCondition([61, 71, 3])).toBe("snow");
    expect(mostSevereCondition([0, 95, 71])).toBe("thunder");
    expect(mostSevereCondition([0, 1, 45])).toBe("fog");
  });

  it("ignores unknown codes and answers null when nothing is known", () => {
    expect(mostSevereCondition([42, 0])).toBe("clear");
    expect(mostSevereCondition([42])).toBeNull();
    expect(mostSevereCondition([])).toBeNull();
  });
});

describe("pm25LevelOf", () => {
  it.each([
    [0, "good"],
    [15, "good"],
    [15.9, "good"],
    [16, "moderate"],
    [35.9, "moderate"],
    [36, "bad"],
    [75.9, "bad"],
    [76, "veryBad"],
    [180, "veryBad"],
  ] as const)("reads %d ug/m3 as %s (Korean PM2.5 bands)", (value, level) => {
    expect(pm25LevelOf(value)).toBe(level);
  });

  it("answers null when there is no value", () => {
    expect(pm25LevelOf(null)).toBeNull();
  });
});

describe("precipitationLabel", () => {
  it.each([
    ["snow", "눈 올 확률"],
    ["rain", "비 올 확률"],
    ["thunder", "비 올 확률"],
    ["clear", "강수 확률"],
    ["cloudy", "강수 확률"],
    [null, "강수 확률"],
  ] as const)("names the chance for %s as %s", (condition, label) => {
    expect(precipitationLabel(condition)).toBe(label);
  });
});
