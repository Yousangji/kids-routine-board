import { recordedDiaryEntrySchema } from "@/lib/api/diarySchemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryEntry } from "@/lib/diary/types";
import { createEntryStore, type EntryRecord } from "./entryStore";

export type DiaryRecord = EntryRecord<DiaryEntry>;

const store = createEntryStore<DiaryEntry>("diary:v1", recordedDiaryEntrySchema);

/** Every diary entry this device has written, in the order they were saved. */
export const loadLocalDiary = (): Promise<DiaryRecord> => store.load();

/** Adds an entry on this device. Safe to call again with the same entry, and prunes entries older than the server keeps. */
export const appendDiary = (entry: DiaryEntry, today: RoutineDay): Promise<void> => store.append(entry, today);
