import { z } from "zod";
import { pm25Levels, weatherConditions } from "@/lib/weather/conditions";
import { recordedDiaryEntrySchema } from "./diarySchemas";
import { recordedFlashcardEntrySchema } from "./flashcardSchemas";
import { recordedReadingEntrySchema } from "./readingSchemas";
import { calendarDaySchema, recordedDayConfigSchema, recordedEventSchema } from "./schemas";

/** What the server functions answer, as the screens parse it. */

export const eventsReplySchema = z.object({
  events: z.array(recordedEventSchema),
  dayConfigs: z.array(recordedDayConfigSchema),
});

export const readingReplySchema = z.object({ entries: z.array(recordedReadingEntrySchema) });

export const flashcardReplySchema = z.object({ entries: z.array(recordedFlashcardEntrySchema) });

export const diaryReplySchema = z.object({ entries: z.array(recordedDiaryEntrySchema) });

export const calendarReplySchema = z.object({
  events: z.array(
    z.object({
      title: z.string(),
      allDay: z.boolean(),
      /** ISO instant for timed events, null for all-day events. */
      startsAt: z.string().nullable(),
    }),
  ),
  /** How many configured calendars could not be read. Added later: a reply without it means "all read". */
  unreadCalendars: z.number().int().nonnegative().default(0),
  fetchedAt: z.iso.datetime({ offset: true }),
});

export const daysReplySchema = z.object({
  /** Holidays and the family's trips inside the range asked for, one entry per day, in day order. */
  days: z.array(z.object({ day: calendarDaySchema, kind: z.enum(["holiday", "trip"]), title: z.string() })),
  /** False when the public holidays could not be read: the trips are still listed, the holidays may be missing. */
  holidaysRead: z.boolean(),
  fetchedAt: z.iso.datetime({ offset: true }),
});

export const weatherPictureIds = ["umbrella", "thickCoat", "lightJacket", "mask", "unknown"] as const;

export const weatherReplySchema = z.object({
  pictures: z.array(z.enum(weatherPictureIds)),
  summary: z.object({
    maxPrecipitationPercent: z.number().nullable(),
    minApparentC: z.number().nullable(),
    maxApparentC: z.number().nullable(),
    maxPm25: z.number().nullable(),
    /** Added later than the fields above: a reply without them still parses, as "not known". */
    minTempC: z.number().nullable().default(null),
    maxTempC: z.number().nullable().default(null),
  }),
  condition: z.enum(weatherConditions).nullable().default(null),
  pm25Level: z.enum(pm25Levels).nullable().default(null),
  airQualityAvailable: z.boolean(),
  fetchedAt: z.iso.datetime({ offset: true }),
});

export type EventsReply = z.output<typeof eventsReplySchema>;
export type ReadingReply = z.output<typeof readingReplySchema>;
export type FlashcardReply = z.output<typeof flashcardReplySchema>;
export type DiaryReply = z.output<typeof diaryReplySchema>;
export type CalendarReply = z.output<typeof calendarReplySchema>;
export type WeatherReply = z.output<typeof weatherReplySchema>;
export type DaysReply = z.output<typeof daysReplySchema>;
export type TodayEvent = CalendarReply["events"][number];
export type WeatherPictureId = (typeof weatherPictureIds)[number];
export type { Pm25Level, WeatherCondition } from "@/lib/weather/conditions";
