import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asCalendarDay } from "@/lib/day/seoulDay";

const getAccessToken = vi.fn();
const constructed: unknown[] = [];

vi.mock("google-auth-library", () => ({
  JWT: class {
    constructor(options: unknown) {
      constructed.push(options);
    }
    getAccessToken = getAccessToken;
  },
}));

const { fetchTodayEvents } = await import("./googleCalendar");

const DAY = asCalendarDay("2026-11-25");

beforeEach(() => {
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_KEY", JSON.stringify({ client_email: "board@project.iam.example", private_key: "fake-key-material" }));
  vi.stubEnv("GOOGLE_CALENDAR_ID", "family@example.test");
  getAccessToken.mockReset();
  constructed.length = 0;
});

afterEach(() => vi.unstubAllEnvs());

const okFetch = () => vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

describe("fetchTodayEvents with settings from the environment", () => {
  it("signs in as the service account with the read-only calendar scope and calls the configured calendar", async () => {
    getAccessToken.mockResolvedValue({ token: "access-token-for-test" });
    const fetchImpl = okFetch();
    await fetchTodayEvents(DAY, { fetchImpl });
    expect(constructed[0]).toMatchObject({
      email: "board@project.iam.example",
      scopes: ["https://www.googleapis.com/auth/calendar.readonly"],
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain(encodeURIComponent("family@example.test"));
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer access-token-for-test");
  });

  it("calls every calendar in the setting with one sign-in", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_ID", "family@example.test,daycare@example.test");
    getAccessToken.mockResolvedValue({ token: "t" });
    const fetchImpl = okFetch();
    await fetchTodayEvents(DAY, { fetchImpl });
    const urls = fetchImpl.mock.calls.map((call) => String(call[0]));
    expect(urls).toHaveLength(2);
    expect(urls.some((url) => url.includes(encodeURIComponent("daycare@example.test")))).toBe(true);
    expect(getAccessToken).toHaveBeenCalledTimes(1);
  });

  it("keeps one sign-in client per service account across calls", async () => {
    getAccessToken.mockResolvedValue({ token: "t" });
    await fetchTodayEvents(DAY, { fetchImpl: okFetch() });
    const afterFirst = constructed.length;
    await fetchTodayEvents(DAY, { fetchImpl: okFetch() });
    expect(constructed).toHaveLength(afterFirst);
    expect(getAccessToken).toHaveBeenCalledTimes(2);
  });

  it("reports 'google_auth' when Google gives no token", async () => {
    getAccessToken.mockResolvedValue({ token: null });
    await expect(fetchTodayEvents(DAY, { fetchImpl: okFetch() })).rejects.toMatchObject({ code: "google_auth" });
  });
});
