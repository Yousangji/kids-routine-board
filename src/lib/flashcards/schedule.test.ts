import { describe, expect, it } from "vitest";
import { addDays, asRoutineDay } from "@/lib/day/seoulDay";
import { deriveDeck, REVIEW_INTERVAL_DAYS, sessionCards } from "./schedule";
import { enCard, koCard, removal, review } from "./testing";
import type { FlashcardReview } from "./types";

const day = asRoutineDay;

describe("deriveDeck", () => {
  it("makes a card added today due today, at step 0", () => {
    const card = koCard("2026-11-25");
    const [sut] = deriveDeck([card], day("2026-11-25"));
    expect(sut).toEqual({ card, step: 0, dueDay: "2026-11-25", status: "due" });
  });

  it.each([1, 2, 3, 4, 5, 6])("after a knew on each due day up to step %i, the card is due its interval after that last review", (step) => {
    const card = koCard("2026-01-01");
    const reviews: FlashcardReview[] = [];
    let reviewDay = day("2026-01-01");
    for (let reached = 1; reached <= step; reached += 1) {
      reviews.push(review(card, reviewDay, "knew", reached));
      reviewDay = addDays(reviewDay, REVIEW_INTERVAL_DAYS[reached] ?? 0);
    }
    const lastReviewDay = reviews.at(-1)?.day ?? day("2026-01-01");
    const [sut] = deriveDeck([card, ...reviews], day("2026-12-31"));
    expect(sut?.step).toBe(step);
    expect(sut?.dueDay).toBe(addDays(lastReviewDay, REVIEW_INTERVAL_DAYS[step] ?? 0));
  });

  it("moves a card up one step for a knew on its due day and anchors the next due day on the review day", () => {
    const card = koCard("2026-11-20");
    const [sut] = deriveDeck([card, review(card, "2026-11-20", "knew", 1)], day("2026-11-20"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-11-21", status: "waiting" });
  });

  it("anchors on the review day, not the due day, when the knew came late", () => {
    const card = koCard("2026-11-20");
    const [sut] = deriveDeck([card, review(card, "2026-11-24", "knew", 1)], day("2026-11-24"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-11-25" });
  });

  it("caps the step at the last interval", () => {
    const card = koCard("2026-01-01");
    const knews = Array.from({ length: 9 }, (_, index) => review(card, `2026-${String(index + 2).padStart(2, "0")}-01`, "knew", index + 1));
    const [sut] = deriveDeck([card, ...knews], day("2026-12-31"));
    expect(sut?.step).toBe(REVIEW_INTERVAL_DAYS.length - 1);
  });

  it("changes nothing for a knew before the due day (extra practice)", () => {
    const card = koCard("2026-11-20");
    const first = review(card, "2026-11-20", "knew", 1);
    const extra = review(card, "2026-11-20", "knew", 2);
    const [sut] = deriveDeck([card, first, extra], day("2026-11-20"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-11-21" });
  });

  it("sends a missed card to step 1, due the day after the miss", () => {
    const card = koCard("2026-01-01");
    const entries = [card, review(card, "2026-01-01", "knew", 1), review(card, "2026-01-02", "knew", 2), review(card, "2026-01-05", "missed", 3)];
    const [sut] = deriveDeck(entries, day("2026-01-05"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-01-06", status: "waiting" });
  });

  it("lets a missed review before the due day still reset the card", () => {
    const card = koCard("2026-01-01");
    const entries = [card, review(card, "2026-01-01", "knew", 1), review(card, "2026-01-01", "knew", 2), review(card, "2026-01-01", "missed", 3)];
    const [sut] = deriveDeck(entries, day("2026-01-01"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-01-02" });
  });

  it("folds reviews in time order, whatever order the log lists them", () => {
    const card = koCard("2026-11-20");
    const missed = review(card, "2026-11-22", "missed", 20);
    const knew = review(card, "2026-11-20", "knew", 10);
    const [sut] = deriveDeck([missed, knew, card], day("2026-11-22"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-11-23" });
  });

  it("counts a review stamped before its card, as a slow device clock makes", () => {
    const card = koCard("2026-11-25", 50);
    const [sut] = deriveDeck([review(card, "2026-11-25", "knew", 10), card], day("2026-11-25"));
    expect(sut).toMatchObject({ step: 1, dueDay: "2026-11-26" });
  });

  it("turns a card due once its due day is reached", () => {
    const card = koCard("2026-11-20");
    const entries = [card, review(card, "2026-11-20", "knew", 1)];
    expect(deriveDeck(entries, day("2026-11-20"))[0]?.status).toBe("waiting");
    expect(deriveDeck(entries, day("2026-11-21"))[0]?.status).toBe("due");
  });

  it("lists due cards most overdue first, then the waiting ones by their due day", () => {
    const old = koCard("2026-11-10", 1, "오래");
    const recent = koCard("2026-11-24", 2, "최근");
    const waiting = koCard("2026-11-25", 3, "대기");
    const done = review(waiting, "2026-11-25", "knew", 4);
    const sut = deriveDeck([recent, waiting, done, old], day("2026-11-25"));
    expect(sut.map(({ card, status }) => [card.word, status])).toEqual([
      ["오래", "due"],
      ["최근", "due"],
      ["대기", "waiting"],
    ]);
  });

  it("breaks a tie on the due day by the order the cards were added", () => {
    const second = koCard("2026-11-25", 9, "둘째");
    const first = koCard("2026-11-25", 1, "첫째");
    expect(deriveDeck([second, first], day("2026-11-25")).map(({ card }) => card.word)).toEqual(["첫째", "둘째"]);
  });

  it("drops a removed card, and ignores reviews of a card it does not know", () => {
    const gone = koCard("2026-11-20");
    const kept = enCard("2026-11-20");
    const stranger = koCard("2026-11-20");
    const entries = [gone, kept, removal(gone, "2026-11-21", 5), review(stranger, "2026-11-21", "knew", 6)];
    expect(deriveDeck(entries, day("2026-11-21")).map(({ card }) => card.id)).toEqual([kept.id]);
  });

  it("counts a card, a review and a removal held twice once", () => {
    const card = koCard("2026-11-20");
    const knew = review(card, "2026-11-20", "knew", 1);
    const [sut] = deriveDeck([card, card, knew, knew], day("2026-11-20"));
    expect(sut).toMatchObject({ step: 1 });
    expect(deriveDeck([card, removal(card, "2026-11-21"), card], day("2026-11-21"))).toEqual([]);
  });
});

describe("sessionCards", () => {
  it("shows the due cards, then a card missed this session once more at the end", () => {
    const first = koCard("2026-11-25", 1, "하나");
    const second = koCard("2026-11-25", 2, "둘");
    const missed = review(first, "2026-11-25", "missed", 10);
    const deck = deriveDeck([first, second, missed], day("2026-11-25"));
    expect(sessionCards(deck, [first.id]).map(({ card }) => card.word)).toEqual(["둘", "하나"]);
  });

  it("drops a card from the end once it is known again, and keeps the miss order", () => {
    const first = koCard("2026-11-25", 1, "하나");
    const second = koCard("2026-11-25", 2, "둘");
    const entries = [first, second, review(second, "2026-11-25", "missed", 10), review(first, "2026-11-25", "missed", 11)];
    const deck = deriveDeck(entries, day("2026-11-25"));
    expect(sessionCards(deck, [second.id, first.id]).map(({ card }) => card.word)).toEqual(["둘", "하나"]);
    const known = deriveDeck([...entries, review(second, "2026-11-25", "knew", 12)], day("2026-11-25"));
    expect(sessionCards(known, [first.id]).map(({ card }) => card.word)).toEqual(["하나"]);
  });

  it("ignores a missed id whose card is gone or is due on its own", () => {
    const card = koCard("2026-11-25");
    const deck = deriveDeck([card], day("2026-11-25"));
    expect(sessionCards(deck, [card.id, "no-such-card"])).toHaveLength(1);
  });
});
