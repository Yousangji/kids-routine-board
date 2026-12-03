import { recordedDiaryEntrySchema } from "@/lib/api/diarySchemas";
import type { DiaryEntry } from "@/lib/diary/types";
import { createEntryQueue } from "./entryQueue";
import type { SendQueue, SendQueueOptions } from "./sendQueue";

export type DiaryQueue = SendQueue<DiaryEntry>;

/** Diary entries wait here until the server confirms them by id, on the same loop the reading queue uses. */
export function createDiaryQueue(options: SendQueueOptions = {}): DiaryQueue {
  return createEntryQueue<DiaryEntry>({ key: "diary-queue:v1", url: "/api/diary", schema: recordedDiaryEntrySchema }, options);
}

/** The diary queue this device uses. */
export const sharedDiaryQueue = createDiaryQueue();
