/**
 * The single table that defines the board. Edit this file to change the routine.
 * Item ids are `<section>.<name>` and must stay stable: they are stored with every press.
 */

type SectionKey = "morning" | "outing" | "evening";

type ItemConfig<S extends SectionKey> = {
  readonly id: `${S}.${string}`;
  readonly label: string;
  readonly picture: string;
};

type SectionConfig<S extends SectionKey = SectionKey> = {
  readonly id: S;
  readonly label: string;
  readonly picture: string;
  readonly items: readonly ItemConfig<S>[];
};

export const ROUTINE = [
  {
    id: "morning",
    label: "오전",
    picture: "/pictures/tab-morning.svg",
    items: [
      { id: "morning.wakeup", label: "일어나기", picture: "/pictures/wakeup.svg" },
      { id: "morning.breakfast", label: "아침식사", picture: "/pictures/breakfast.svg" },
      { id: "morning.wash", label: "세수", picture: "/pictures/wash.svg" },
      { id: "morning.dress", label: "옷 갈아입기", picture: "/pictures/dress.svg" },
      { id: "morning.medicine", label: "약 먹기", picture: "/pictures/medicine.svg" },
      { id: "morning.brush", label: "양치", picture: "/pictures/brush.svg" },
      { id: "morning.bag", label: "준비물 확인", picture: "/pictures/bag.svg" },
    ],
  },
  {
    id: "outing",
    label: "외출 후",
    picture: "/pictures/tab-outing.svg",
    items: [
      { id: "outing.coat", label: "외투 걸기", picture: "/pictures/coat.svg" },
      { id: "outing.handwash", label: "손 씻기", picture: "/pictures/handwash.svg" },
    ],
  },
  {
    id: "evening",
    label: "오후",
    picture: "/pictures/tab-evening.svg",
    items: [
      { id: "evening.shower", label: "샤워", picture: "/pictures/shower.svg" },
      { id: "evening.dinner", label: "저녁식사", picture: "/pictures/dinner.svg" },
      { id: "evening.elihigh", label: "엘리하이", picture: "/pictures/elihigh.svg" },
      { id: "evening.medicine", label: "약 먹기", picture: "/pictures/medicine.svg" },
      { id: "evening.toys", label: "장난감 정리하기", picture: "/pictures/toys.svg" },
      { id: "evening.brush", label: "양치하기", picture: "/pictures/brush.svg" },
    ],
  },
] as const satisfies readonly [SectionConfig<"morning">, SectionConfig<"outing">, SectionConfig<"evening">];

export const READING_TAB = {
  id: "reading",
  label: "독서",
  picture: "/pictures/tab-reading.svg",
} as const;

export const FLASHCARD_TAB = {
  id: "flashcards",
  label: "단어",
  picture: "/pictures/tab-flashcards.svg",
} as const;

export const CALENDAR_TAB = {
  id: "calendar",
  label: "달력",
  picture: "/pictures/tab-calendar.svg",
} as const;

export const HISTORY_TAB = {
  id: "history",
  label: "기록",
  picture: "/pictures/tab-history.svg",
} as const;

/** Clock rules, Asia/Seoul. A new routine day starts at `rolloverHour`. */
export const CLOCK_RULES = {
  rolloverHour: 4,
  /** From rolloverHour until this hour the first screen is the morning section. */
  morningUntilHour: 11,
  /** From morningUntilHour until this hour it is the outing section, after that the evening one. */
  outingUntilHour: 18,
} as const;

/** A second press on the same button within this window is ignored. */
export const PRESS_COOLDOWN_MS = 1500;

/** Holding the gear this long opens the parent menu. */
export const PARENT_MENU_HOLD_MS = 2000;

/** Weeks counted as "well kept" and the streak that counts as success. */
export const SUCCESS_RULES = {
  keptDaysForKeptWeek: 6,
  restDaysThatSkipWeek: 3,
  successStreak: 3,
} as const;
