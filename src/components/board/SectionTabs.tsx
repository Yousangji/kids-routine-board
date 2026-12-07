import { CALENDAR_TAB, FLASHCARD_TAB, HISTORY_TAB, READING_TAB, ROUTINE } from "@/config/routine";
import type { Tab } from "@/hooks/useRoutineClock";
import "./board.css";

type Props = {
  readonly tab: Tab;
  readonly onSelect: (tab: Tab) => void;
};

const TABS = [
  ...ROUTINE.map(({ id, label, picture }) => ({ id: id as Tab, label, picture })),
  { id: READING_TAB.id as Tab, label: READING_TAB.label, picture: READING_TAB.picture },
  { id: FLASHCARD_TAB.id as Tab, label: FLASHCARD_TAB.label, picture: FLASHCARD_TAB.picture },
  { id: CALENDAR_TAB.id as Tab, label: CALENDAR_TAB.label, picture: CALENDAR_TAB.picture },
  { id: HISTORY_TAB.id as Tab, label: HISTORY_TAB.label, picture: HISTORY_TAB.picture },
];

export function SectionTabs({ tab, onSelect }: Props) {
  return (
    <nav aria-label="섹션">
      <div className="section-tabs" role="tablist">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            className="section-tab"
            data-tab={entry.id}
            aria-selected={tab === entry.id}
            onClick={() => onSelect(entry.id)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={entry.picture} alt="" width={52} height={52} draggable={false} />
            <span className="section-tab__label">{entry.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
