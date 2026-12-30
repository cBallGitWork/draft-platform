// When an offer closes (#1788): one answer, in its row's short form and its panel's long one, so
// the two never disagree; an offer with no deadline left has none, a greyed dash in both.

import { describe, expect, it } from "vitest";
import { closesOf } from "../../../src/trades/offerSides";
import { whenWords } from "../../../src/trades/words";
import { DEADLINE, screenOffer } from "../../support/src/trades.harness";

const REVIEW_ENDS = Date.parse("2026-11-12T09:30:00Z");

describe("when an offer closes", () => {
  it("at a known deadline: the time in its row, the gameweek's deadline and the time in its panel", () => {
    const closes = closesOf(screenOffer({ closes: { gameweek: 10, at: DEADLINE } }));
    expect(closes).toEqual({
      row: whenWords(DEADLINE),
      panel: `GW10 deadline, ${whenWords(DEADLINE)}`,
    });
  });

  it("in the trade deadline's gameweek: after its last match, the same in both", () => {
    expect(closesOf(screenOffer({ closes: { gameweek: 12, at: null } }))).toEqual({
      row: "After GW12's last match",
      panel: "After GW12's last match",
    });
  });

  it("in review: when its review ends, the same in both", () => {
    expect(
      closesOf(screenOffer({ reviewEndsAt: REVIEW_ENDS, closes: null })),
    ).toEqual({ row: whenWords(REVIEW_ENDS), panel: whenWords(REVIEW_ENDS) });
  });

  it("with no deadline left: nothing, in both", () => {
    expect(closesOf(screenOffer({ closes: null }))).toBeNull();
  });
});

describe("when a pick trade closes, the draft's start closing it (S04.4)", () => {
  const STARTS = Date.parse("2026-11-12T20:00:00Z");

  it("open, its date before the deadline: the draft's start", () => {
    expect(closesOf(screenOffer({ closes: { draftStartsAt: STARTS } }))).toEqual({
      row: whenWords(STARTS),
      panel: `When the draft starts, ${whenWords(STARTS)}`, // one-home-ok: pins the exact words a manager reads
    });
  });

  it("open, with no date set: the deadline, or the draft's start", () => {
    expect(closesOf(screenOffer({ closes: { gameweek: 10, at: DEADLINE, orDraftStart: true } }))?.panel).toBe(
      `GW10 deadline, ${whenWords(DEADLINE)}, or when the draft starts`, // one-home-ok: pins the exact words a manager reads
    );
    expect(closesOf(screenOffer({ closes: { draftStartsAt: null } }))?.panel).toBe("When the draft starts"); // one-home-ok: pins the exact words a manager reads
  });

  it("in review: the draft's start when it comes before the review's end, the review's end when after", () => {
    const inReview = (startsAt: number | null) => closesOf(screenOffer({ reviewEndsAt: REVIEW_ENDS, closes: null, draft: { startsAt } }));
    expect(inReview(REVIEW_ENDS - 1)?.panel).toBe(`When the draft starts, ${whenWords(REVIEW_ENDS - 1)}`); // one-home-ok: pins the exact words a manager reads
    expect(inReview(REVIEW_ENDS + 1)?.panel).toBe(whenWords(REVIEW_ENDS));
    expect(inReview(null)?.panel).toBe(`${whenWords(REVIEW_ENDS)}, or when the draft starts`); // one-home-ok: pins the exact words a manager reads
  });
});
