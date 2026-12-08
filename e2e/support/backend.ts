import type { BrowserContext, Request } from "@playwright/test";

/** An in-memory stand-in for the server functions, installed with request interception. */

export type StoredEvent = {
  id: string;
  day: string;
  kind: string;
  section: string | null;
  itemId: string | null;
  occurredAt: string;
};

export type StoredReading = {
  id: string;
  day: string;
  kind: "note" | "remove";
  noteId: string | null;
  title: string | null;
  line: string | null;
  occurredAt: string;
};

export type StoredFlashcard = {
  id: string;
  day: string;
  kind: "card" | "review" | "remove";
  occurredAt: string;
  cardId?: string;
  lang?: "ko" | "en";
  word?: string;
  meaning?: string | null;
  picture?: "drawn" | "photo";
  result?: "knew" | "missed";
};

export type StoredDiary = { id: string; day: string; text: string; occurredAt: string };

export type StoredMedia = { id: string; day: string; kind: "audio" | "video"; mimeType: string; occurredAt: string };

export type StartedMedia = { id: string; day: string; kind: string; mimeType: string; bytes: number };

export type Panel<T> = { kind: "ok"; data: T } | { kind: "fail"; status: number; code: string };

export type CalendarData = { events: { title: string; allDay: boolean; startsAt: string | null }[]; unreadCalendars?: number; fetchedAt: string };
export type WeatherData = {
  pictures: string[];
  summary: {
    maxPrecipitationPercent: number | null;
    minApparentC: number | null;
    maxApparentC: number | null;
    maxPm25: number | null;
    minTempC?: number | null;
    maxTempC?: number | null;
  };
  condition?: string | null;
  pm25Level?: string | null;
  airQualityAvailable: boolean;
  fetchedAt: string;
};

export type DaysData = {
  days: { day: string; kind: "holiday" | "trip"; title: string }[];
  holidaysRead: boolean;
  fetchedAt: string;
};

export type Backend = {
  events: StoredEvent[];
  calendar: Panel<CalendarData>;
  /** The holidays and trips the days function lists; only those inside the range asked for go out. */
  days: Panel<DaysData>;
  weather: Panel<WeatherData>;
  postCount: number;
  /** What the reading function holds, and every body posted to it (in order). */
  reading: StoredReading[];
  readingPosts: { entries: StoredReading[] }[];
  /** While true, reading the log fails with a server error; saving still works. */
  readingReadFails: boolean;
  /** What the flashcards function holds (the whole log), and every body posted to it (in order). */
  flashcards: StoredFlashcard[];
  flashcardPosts: { entries: StoredFlashcard[] }[];
  /** The fake drawer: the pictures it has stored by card id, how many times it was asked to draw, and whether a first request for a picture fails (only the ones that come back after a failure, marked `attempt`, succeed). */
  flashcardPictures: Record<string, string>;
  flashcardDraws: number;
  flashcardFirstTriesFail: boolean;
  /** The photos the server holds by card id, and how many times a photo was put (a put for a card the server does not hold yet is turned away and still counted). */
  flashcardPhotos: Record<string, Buffer>;
  flashcardPhotoPuts: number;
  /** What the diary function holds, and every body posted to it (in order). */
  diary: StoredDiary[];
  diaryPosts: { entries: StoredDiary[] }[];
  /** While true, reading the diary fails with a server error; saving still works. */
  diaryReadFails: boolean;
  /** Whether Drive is set up: when false the list says so and every other media route answers 503. */
  mediaConfigured: boolean;
  /** The ready voices and videos the media function lists. */
  media: StoredMedia[];
  /** Every body posted to start an upload, in order. */
  mediaStarts: StartedMedia[];
  /** Ids whose bytes reached the upload URL, and how many of the next puts fail with a server error. */
  mediaUploaded: string[];
  mediaPutFailures: number;
  /** Ids the media function was asked to remove. */
  mediaRemoved: string[];
  /** While set, listing the media answers with this status (401 sends the parent to unlock). */
  mediaListStatus: number | null;
};

export const FETCHED_AT = "2026-11-25T07:30:00+09:00";

export function createBackend(overrides: Partial<Backend> = {}): Backend {
  return {
    events: [],
    calendar: { kind: "ok", data: { events: [], fetchedAt: FETCHED_AT } },
    days: { kind: "ok", data: { days: [], holidaysRead: true, fetchedAt: FETCHED_AT } },
    weather: {
      kind: "ok",
      data: {
        pictures: ["umbrella"],
        summary: { maxPrecipitationPercent: 70, minApparentC: 10, maxApparentC: 14, maxPm25: 10, minTempC: 11, maxTempC: 16 },
        condition: "rain",
        pm25Level: "good",
        airQualityAvailable: true,
        fetchedAt: FETCHED_AT,
      },
    },
    postCount: 0,
    reading: [],
    readingPosts: [],
    readingReadFails: false,
    flashcards: [],
    flashcardPosts: [],
    flashcardPictures: {},
    flashcardDraws: 0,
    flashcardFirstTriesFail: false,
    flashcardPhotos: {},
    flashcardPhotoPuts: 0,
    diary: [],
    diaryPosts: [],
    diaryReadFails: false,
    mediaConfigured: true,
    media: [],
    mediaStarts: [],
    mediaUploaded: [],
    mediaPutFailures: 0,
    mediaRemoved: [],
    mediaListStatus: null,
    ...overrides,
  };
}

const ok = (data: unknown) => ({ status: 200, json: { ok: true, data, error: null } });
const fail = (status: number, code: string) => ({ status, json: { ok: false, data: null, error: { code } } });

function answer<T>(panel: Panel<T>) {
  return panel.kind === "ok" ? ok(panel.data) : fail(panel.status, panel.code);
}

const PICTURE_COLOURS = ["#ff8a3d", "#5ec8e5", "#2fae6a", "#ff5fa8"];

/** The fake drawer: draws once per card (a flat circle, never the word), stores it, and answers every later request from the store. */
/** The page asks again by itself twice before it gives up; a try the parent asks for by hand is the fourth. */
const TRIES_THAT_FAIL = 3;

function drawPicture(backend: Backend, cardId: string, attempt: number) {
  let svg = backend.flashcardPictures[cardId];
  if (svg === undefined) {
    backend.flashcardDraws += 1;
    if (backend.flashcardFirstTriesFail && attempt < TRIES_THAT_FAIL) return fail(502, "draw_failed");
    const colour = PICTURE_COLOURS[backend.flashcardDraws % PICTURE_COLOURS.length];
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="70" fill="${colour}" stroke="#3d4f86" stroke-width="6"/></svg>`;
    backend.flashcardPictures[cardId] = svg;
  }
  return { status: 200, contentType: "image/svg+xml", body: svg };
}

/** The picture route: a photo card is answered from the stored photo and never drawn; any other card is drawn. */
function pictureAnswer(backend: Backend, request: Request, cardId: string) {
  const isPhotoCard = backend.flashcards.some((entry) => entry.id === cardId && entry.kind === "card" && entry.picture === "photo");
  if (request.method() === "PUT") {
    backend.flashcardPhotoPuts += 1;
    if (!backend.flashcards.some((entry) => entry.id === cardId && entry.kind === "card")) return fail(404, "not_found");
    if (!isPhotoCard) return fail(409, "not_a_photo_card");
    const bytes = request.postDataBuffer();
    if (request.headers()["content-type"] !== "image/jpeg" || !bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) return fail(400, "invalid_photo");
    backend.flashcardPhotos[cardId] ??= bytes;
    return ok({ saved: true });
  }
  if (isPhotoCard) {
    const photo = backend.flashcardPhotos[cardId];
    return photo ? { status: 200, contentType: "image/jpeg", body: photo } : fail(404, "photo_pending");
  }
  return drawPicture(backend, cardId, Number(new URL(request.url()).searchParams.get("attempt") ?? 0));
}

export async function installBackend(context: BrowserContext, backend: Backend): Promise<void> {
  await context.route("**/api/events**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = JSON.parse(request.postData() ?? "{}") as { events: StoredEvent[] };
      backend.postCount += 1;
      for (const event of body.events) if (!backend.events.some((known) => known.id === event.id)) backend.events.push(event);
      return route.fulfill(ok({ acceptedIds: body.events.map((event) => event.id) }));
    }
    const query = new URL(request.url()).searchParams;
    const from = query.get("from") ?? "";
    const to = query.get("to") ?? "";
    const events = backend.events.filter((event) => event.day >= from && event.day <= to);
    return route.fulfill(ok({ events, dayConfigs: [] }));
  });
  await context.route("**/api/reading**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = JSON.parse(request.postData() ?? "{}") as { entries: StoredReading[] };
      backend.readingPosts.push(body);
      for (const entry of body.entries) if (!backend.reading.some((known) => known.id === entry.id)) backend.reading.push(entry);
      return route.fulfill(ok({ acceptedIds: body.entries.map((entry) => entry.id) }));
    }
    if (backend.readingReadFails) return route.fulfill(fail(500, "read_failed"));
    const query = new URL(request.url()).searchParams;
    const from = query.get("from") ?? "";
    const to = query.get("to") ?? "";
    return route.fulfill(ok({ entries: backend.reading.filter((entry) => entry.day >= from && entry.day <= to) }));
  });
  await context.route("**/api/flashcards**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/picture")) return route.fulfill(pictureAnswer(backend, request, path.split("/").at(-2) ?? ""));
    if (request.method() === "POST") {
      const body = JSON.parse(request.postData() ?? "{}") as { entries: StoredFlashcard[] };
      backend.flashcardPosts.push(body);
      for (const entry of body.entries) if (!backend.flashcards.some((known) => known.id === entry.id)) backend.flashcards.push(entry);
      return route.fulfill(ok({ acceptedIds: body.entries.map((entry) => entry.id) }));
    }
    return route.fulfill(ok({ entries: backend.flashcards }));
  });
  await context.route("**/api/diary**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = JSON.parse(request.postData() ?? "{}") as { entries: StoredDiary[] };
      backend.diaryPosts.push(body);
      for (const entry of body.entries) if (!backend.diary.some((known) => known.id === entry.id)) backend.diary.push(entry);
      return route.fulfill(ok({ acceptedIds: body.entries.map((entry) => entry.id) }));
    }
    if (backend.diaryReadFails) return route.fulfill(fail(500, "read_failed"));
    const query = new URL(request.url()).searchParams;
    const from = query.get("from") ?? "";
    const to = query.get("to") ?? "";
    return route.fulfill(ok({ entries: backend.diary.filter((entry) => entry.day >= from && entry.day <= to) }));
  });
  // Registered after the diary route, so it answers first for /api/diary/media.
  await context.route("**/api/diary/media**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const [, , , , id, step] = url.pathname.split("/");
    if (!backend.mediaConfigured) {
      return route.fulfill(!id && request.method() === "GET" ? ok({ configured: false, media: [] }) : fail(503, "drive_not_configured"));
    }
    if (!id && request.method() === "GET") {
      if (backend.mediaListStatus !== null) return route.fulfill(fail(backend.mediaListStatus, "unauthorized"));
      const from = url.searchParams.get("from") ?? "";
      const to = url.searchParams.get("to") ?? "";
      return route.fulfill(ok({ configured: true, media: backend.media.filter((media) => media.day >= from && media.day <= to) }));
    }
    if (!id) {
      const body = JSON.parse(request.postData() ?? "{}") as StartedMedia;
      backend.mediaStarts.push(body);
      return route.fulfill(ok({ uploadUrl: `${url.origin}/e2e-fake-drive/upload/${body.id}` }));
    }
    if (step === "complete") {
      const started = backend.mediaStarts.find((start) => start.id === id);
      if (!started || !backend.mediaUploaded.includes(id)) return route.fulfill(fail(409, "upload_incomplete"));
      const media: StoredMedia = { id, day: started.day, kind: started.kind as StoredMedia["kind"], mimeType: started.mimeType, occurredAt: "2026-11-25T07:31:00+09:00" };
      if (!backend.media.some((known) => known.id === id)) backend.media.push(media);
      return route.fulfill(ok(media));
    }
    if (request.method() === "DELETE") {
      backend.mediaRemoved.push(id);
      backend.media = backend.media.filter((media) => media.id !== id);
      return route.fulfill(ok({ removed: true }));
    }
    const known = backend.media.find((media) => media.id === id);
    return known ? route.fulfill({ status: 200, contentType: known.mimeType, body: "fake bytes" }) : route.fulfill(fail(404, "not_found"));
  });
  await context.route("**/e2e-fake-drive/upload/**", async (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    if (backend.mediaPutFailures > 0) {
      backend.mediaPutFailures -= 1;
      return route.fulfill({ status: 500, body: "" });
    }
    backend.mediaUploaded.push(id);
    return route.fulfill({ status: 200, body: "{}" });
  });
  await context.route("**/api/calendar", (route) => route.fulfill(answer(backend.calendar)));
  await context.route("**/api/weather", (route) => route.fulfill(answer(backend.weather)));
  await context.route("**/api/days**", (route) => {
    const { days } = backend;
    if (days.kind === "fail") return route.fulfill(fail(days.status, days.code));
    const query = new URL(route.request().url()).searchParams;
    const from = query.get("from") ?? "";
    const to = query.get("to") ?? "";
    return route.fulfill(ok({ ...days.data, days: days.data.days.filter((entry) => entry.day >= from && entry.day <= to) }));
  });
}
