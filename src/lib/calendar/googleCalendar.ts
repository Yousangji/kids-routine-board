import { JWT } from "google-auth-library";
import { z } from "zod";
import type { TodayEvent } from "@/lib/api/contracts";
import { UPSTREAM_TIMEOUT_MS, UpstreamError } from "@/lib/api/upstream";
import { addDays, type CalendarDay } from "@/lib/day/seoulDay";
import { loadGoogleEnv, type GoogleEnv } from "@/lib/env";

const SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const MAX_EVENTS = 50;

const eventTime = z
  .object({ date: z.string().optional(), dateTime: z.string().optional() })
  .refine((time) => time.date !== undefined || time.dateTime !== undefined);

const replySchema = z.object({
  items: z
    .array(z.object({ summary: z.string().optional(), status: z.string().optional(), start: eventTime }))
    .optional(),
});

export type CalendarDeps = {
  readonly fetchImpl?: typeof fetch;
  readonly calendarIds?: readonly string[];
  readonly getAccessToken?: () => Promise<string>;
  readonly timeoutMs?: number;
};

let tokenProvider: { readonly key: string; readonly get: () => Promise<string> } | undefined;

/** One JWT client per service account, so its access token is reused until it expires. */
function defaultTokenProvider(env: GoogleEnv): () => Promise<string> {
  const key = `${env.serviceAccount.client_email}:${env.serviceAccount.private_key.length}`;
  if (tokenProvider?.key !== key) {
    const client = new JWT({ email: env.serviceAccount.client_email, key: env.serviceAccount.private_key, scopes: [SCOPE] });
    tokenProvider = {
      key,
      get: async () => {
        const { token } = await client.getAccessToken();
        if (!token) throw new Error("no token");
        return token;
      },
    };
  }
  return tokenProvider.get;
}

function statusCode(status: number): string {
  if (status === 401 || status === 403) return "google_denied";
  return status === 404 ? "calendar_not_found" : "google_http";
}

type Item = NonNullable<z.infer<typeof replySchema>["items"]>[number];

function toTodayEvent(item: Item): TodayEvent {
  const title = item.summary?.trim() || "(제목 없음)";
  return item.start.dateTime ? { title, allDay: false, startsAt: item.start.dateTime } : { title, allDay: true, startsAt: null };
}

/** All-day events first, then timed ones by start. */
function byStart(a: TodayEvent, b: TodayEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return (a.startsAt ?? "").localeCompare(b.startsAt ?? "");
}

/** The same event seen through two calendars (an invitation, say) is listed once. */
function withoutRepeats(events: readonly TodayEvent[]): readonly TodayEvent[] {
  const seen = new Set<string>();
  return events.filter((event) => {
    const key = JSON.stringify([event.title, event.startsAt]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type Call = { readonly fetchImpl: typeof fetch; readonly token: string; readonly timeoutMs: number };

async function fetchCalendarDay(calendarId: string, calendarDay: CalendarDay, call: Call): Promise<readonly TodayEvent[]> {
  const query = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeZone: "Asia/Seoul",
    timeMin: `${calendarDay}T00:00:00+09:00`,
    timeMax: `${addDays(calendarDay, 1)}T00:00:00+09:00`,
    maxResults: String(MAX_EVENTS),
    fields: "items(summary,status,start)",
  });
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query}`;

  let response: Response;
  try {
    response = await call.fetchImpl(url, {
      headers: { Authorization: `Bearer ${call.token}` },
      signal: AbortSignal.timeout(call.timeoutMs),
    });
  } catch {
    throw new UpstreamError("google_network");
  }
  if (!response.ok) throw new UpstreamError(statusCode(response.status));

  const reply = replySchema.safeParse(await response.json().catch(() => null));
  if (!reply.success) throw new UpstreamError("google_shape");
  return (reply.data.items ?? []).filter((item) => item.status !== "cancelled").map(toTodayEvent);
}

/**
 * Events of one Seoul calendar day from every shared calendar, merged into one list. If any calendar
 * cannot be read the whole call fails, so a missing event is never mistaken for a free day.
 * Throws UpstreamError with a reason code only.
 */
export async function fetchTodayEvents(calendarDay: CalendarDay, deps: CalendarDeps = {}): Promise<readonly TodayEvent[]> {
  const env = deps.calendarIds && deps.getAccessToken ? undefined : loadGoogleEnv();
  const calendarIds = deps.calendarIds ?? env?.calendarIds ?? [];
  const getAccessToken = deps.getAccessToken ?? (env ? defaultTokenProvider(env) : async () => "");

  let token: string;
  try {
    token = await getAccessToken();
  } catch {
    throw new UpstreamError("google_auth");
  }

  const call: Call = { fetchImpl: deps.fetchImpl ?? fetch, token, timeoutMs: deps.timeoutMs ?? UPSTREAM_TIMEOUT_MS };
  const perCalendar = await Promise.all(calendarIds.map((id) => fetchCalendarDay(id, calendarDay, call)));
  return [...withoutRepeats(perCalendar.flat())].sort(byStart);
}
