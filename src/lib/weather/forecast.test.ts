import { describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { asCalendarDay } from "@/lib/day/seoulDay";
import { fetchOutingForecast } from "./forecast";

const DAY = asCalendarDay("2026-11-25");

/** A service that never answers: the call only ends when its signal aborts it. */
const hangingFetch = (async (_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  })) as unknown as typeof fetch;

const HOURS = Array.from({ length: 24 }, (_, hour) => `2026-11-25T${String(hour).padStart(2, "0")}:00`);

type Extra = { temperature?: (number | null)[]; codes?: (number | null)[] };

function forecastBody(precip: (number | null)[], apparent: (number | null)[], extra: Extra = {}) {
  return {
    hourly: {
      time: HOURS,
      precipitation_probability: precip,
      apparent_temperature: apparent,
      ...(extra.temperature ? { temperature_2m: extra.temperature } : {}),
      ...(extra.codes ? { weather_code: extra.codes } : {}),
    },
  };
}

function airBody(pm: (number | null)[]) {
  return { hourly: { time: HOURS, pm2_5: pm } };
}

const flat = (value: number | null) => HOURS.map(() => value);
const at = (base: number | null, overrides: Record<number, number | null>) => HOURS.map((_, hour) => (hour in overrides ? overrides[hour]! : base));

type Reply = { status?: number; body?: unknown; throws?: boolean };

function fetchBy(forecast: Reply, air: Reply) {
  const calls: string[] = [];
  const fetchImpl = vi.fn(async (url: string) => {
    calls.push(url);
    const reply = url.includes("air-quality") ? air : forecast;
    if (reply.throws) throw new TypeError("Load failed");
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof UpstreamError ? error.code : "not-upstream-error";
  }
  return undefined;
}

describe("fetchOutingForecast", () => {
  it("asks both services for Yeongdeungpo on that Seoul day", async () => {
    const { fetchImpl, calls } = fetchBy({ body: forecastBody(flat(0), flat(20)) }, { body: airBody(flat(10)) });
    await fetchOutingForecast(DAY, { fetchImpl });
    expect(calls).toHaveLength(2);
    const forecastUrl = new URL(calls.find((url) => url.includes("api.open-meteo.com/v1/forecast"))!);
    expect(forecastUrl.searchParams.get("latitude")).toBe("37.5264");
    expect(forecastUrl.searchParams.get("start_date")).toBe("2026-11-25");
    expect(forecastUrl.searchParams.get("timezone")).toBe("Asia/Seoul");
    expect(forecastUrl.searchParams.get("hourly")?.split(",")).toEqual(
      expect.arrayContaining(["precipitation_probability", "apparent_temperature", "temperature_2m", "weather_code"]),
    );
    expect(calls.some((url) => url.includes("air-quality-api.open-meteo.com/v1/air-quality"))).toBe(true);
  });

  it("reduces the 08:00 to 19:00 hours to a maximum and a range", async () => {
    const precip = at(0, { 7: 90, 8: 10, 13: 55, 19: 20, 20: 95 });
    const apparent = at(12, { 3: -9, 8: 6, 13: 11, 19: 9, 22: 30 });
    const pm = at(5, { 6: 99, 9: 40, 18: 22 });
    const temperature = at(13, { 2: -5, 8: 7.4, 15: 14.6, 19: 10, 23: 25 });
    const codes = at(1, { 5: 95, 9: 3, 14: 61, 21: 71 });
    const { fetchImpl } = fetchBy({ body: forecastBody(precip, apparent, { temperature, codes }) }, { body: airBody(pm) });
    expect(await fetchOutingForecast(DAY, { fetchImpl })).toEqual({
      maxPrecipitationPercent: 55,
      minApparentC: 6,
      maxApparentC: 12,
      minTempC: 7.4,
      maxTempC: 14.6,
      condition: "rain",
      maxPm25: 40,
      airQualityAvailable: true,
    });
  });

  it("answers no condition and no temperature range when the service leaves those hours empty", async () => {
    const { fetchImpl } = fetchBy(
      { body: forecastBody(flat(0), flat(20), { temperature: flat(null), codes: at(null, { 3: 95 }) }) },
      { body: airBody(flat(10)) },
    );
    expect(await fetchOutingForecast(DAY, { fetchImpl })).toMatchObject({ minTempC: null, maxTempC: null, condition: null });
  });

  it("keeps the bring/wear values when the reply has no temperature or weather code lists", async () => {
    const { fetchImpl } = fetchBy({ body: forecastBody(flat(70), flat(3)) }, { body: airBody(flat(10)) });
    expect(await fetchOutingForecast(DAY, { fetchImpl })).toMatchObject({
      maxPrecipitationPercent: 70,
      minApparentC: 3,
      minTempC: null,
      condition: null,
    });
  });

  it("fails with 'weather_shape' when the weather code list has a different length", async () => {
    const { fetchImpl } = fetchBy({ body: forecastBody(flat(1), flat(1), { codes: [0, 1] }) }, { body: airBody(flat(1)) });
    expect(await codeOf(fetchOutingForecast(DAY, { fetchImpl }))).toBe("weather_shape");
  });

  it("ignores missing hours and reports null when a value has no data at all", async () => {
    const { fetchImpl } = fetchBy({ body: forecastBody(flat(null), at(null, { 10: 8 })) }, { body: airBody(flat(null)) });
    expect(await fetchOutingForecast(DAY, { fetchImpl })).toMatchObject({
      maxPrecipitationPercent: null,
      minApparentC: 8,
      maxApparentC: 8,
      maxPm25: null,
      airQualityAvailable: true,
    });
  });

  it("still returns the forecast when only the air quality service fails, and says so", async () => {
    const { fetchImpl } = fetchBy({ body: forecastBody(flat(70), flat(20)) }, { status: 500 });
    expect(await fetchOutingForecast(DAY, { fetchImpl })).toMatchObject({ maxPrecipitationPercent: 70, maxPm25: null, airQualityAvailable: false });
  });

  it("fails with 'weather_http' when the forecast service answers with an error", async () => {
    const { fetchImpl } = fetchBy({ status: 503 }, { body: airBody(flat(1)) });
    expect(await codeOf(fetchOutingForecast(DAY, { fetchImpl }))).toBe("weather_http");
  });

  it("fails with 'weather_network' when the forecast service cannot be reached", async () => {
    const { fetchImpl } = fetchBy({ throws: true }, { body: airBody(flat(1)) });
    expect(await codeOf(fetchOutingForecast(DAY, { fetchImpl }))).toBe("weather_network");
  });

  it("fails with 'weather_shape' when the forecast has an unexpected shape", async () => {
    const { fetchImpl } = fetchBy({ body: { hourly: { time: HOURS } } }, { body: airBody(flat(1)) });
    expect(await codeOf(fetchOutingForecast(DAY, { fetchImpl }))).toBe("weather_shape");
  });

  it("fails with 'weather_shape' when the hourly lists have different lengths", async () => {
    const { fetchImpl } = fetchBy({ body: forecastBody(flat(1).slice(0, 5), flat(1)) }, { body: airBody(flat(1)) });
    expect(await codeOf(fetchOutingForecast(DAY, { fetchImpl }))).toBe("weather_shape");
  });

  it("treats an air quality reply of the wrong shape like a missing air quality service", async () => {
    const { fetchImpl } = fetchBy({ body: forecastBody(flat(0), flat(20)) }, { body: { hourly: { pm2_5: "x" } } });
    expect(await fetchOutingForecast(DAY, { fetchImpl })).toMatchObject({ airQualityAvailable: false, maxPm25: null });
  });

  it("gives up on services that do not answer in time and fails with 'weather_network'", async () => {
    expect(await codeOf(fetchOutingForecast(DAY, { fetchImpl: hangingFetch, timeoutMs: 20 }))).toBe("weather_network");
  });
});
