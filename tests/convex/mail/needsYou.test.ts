import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { pickColoursLetter } from "../../../convex/mail/letterWords";
import { LATEST_LETTERS } from "../../../convex/mail/mailLimits";
import { MINUTE_MS } from "../../../convex/shared/time";
import { actingAs, addManagers, adminCreatesLeague, ANN, BOB, CAT, COMMISSIONER, LEAGUE_NAME, TEAM_1, TEST_LEAGUE_TEAMS } from "../../support/convex/leagues.harness";
import { holdPlayers, passNextDeadline, STARTERS } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, RICE, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// Regression BG-205 to BG-211 (#2300): each letter's one link (S16.2), the Needs you and Unread
// views (S16.3) and the deadline letter's words (S16.4), with Craig's answers on #1030 (14 Nov
// 2026): a letter leaves Needs you once nothing waits on him; a deadline letter needs him only for
// an empty slot, or a doubt or an injured player in the eleven; a letter with nothing to do links
// to where its change shows, or has no link.
//
// The trade letters' link is built (#2361), their place in Needs you (#2443), and the deadline
// letter (#2971), filed here a day before gameweek 5's deadline. The catalogue puts BG-205, BG-206
// and BG-207 in a browser (E2E) and BG-211 in a unit test; each is checked here through Mail's own
// reads.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
  await w.tradesAre({ review: "veto", deadline: null });
});

/** `email`'s letters in the league, newest first, as Mail lists them. */
const mailOf = async (email: string) => (await actingAs(w.t, email)).query(api.mail.mail.letters, { leagueId: w.leagueId });
/** The subjects of `email`'s letters in Needs you, and in Unread. */
const needsYouOf = async (email: string) => (await mailOf(email)).filter((letter) => letter.needsYou).map(({ subject }) => subject);
const unreadOf = async (email: string) => (await mailOf(email)).filter((letter) => !letter.read).map(({ subject }) => subject);
/** Asked of every manager here, as none has saved his team's colours (S12.33; coloursLetter tests). */
const PICK_COLOURS = pickColoursLetter(TEAM_1, false).subject;
/** `email`'s one letter whose subject matches `subject`. */
const letterAbout = async (email: string, subject: RegExp) => {
  const found = (await mailOf(email)).filter((letter) => subject.test(letter.subject));
  expect(found).toHaveLength(1);
  return found[0];
};
/** `email`'s deadline letter for the next gameweek. */
const deadlineLetterOf = async (email: string) => {
  const found = (await mailOf(email)).filter((letter) => letter.kind === "deadline");
  expect(found).toHaveLength(1);
  return found[0];
};
/** Ann offers her first drop for Bob's Saka: an offer letter to Bob. The offer's id. */
const annOffersForSaka = async () => (await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA])).offerId;

describe("each letter ends with one link (S16.2)", () => {
  // Mail opens a letter's `{ offer }` link on Trades with that offer or trade in review selected
  // (src/trades/paths.ts, `offerLink`).
  test("BG-205 S16.2 S08.2: the offer letter links to Trades, the review letter to the trade's panel", async () => {
    const offerId = await annOffersForSaka();
    expect((await letterAbout(BOB, /^Trade offer: /)).link).toEqual({ offer: offerId });

    await w.accept(BOB, offerId);
    expect((await letterAbout(COMMISSIONER, /^Stop the trade/)).link).toEqual({ offer: offerId });
  });

  // A claim shows in My team's Transactions, so its letter links there (S16.10).
  test("BG-206 S16.2 S16.10: a claim letter with nothing to do links to where the claim shows, My team's Transactions (#1030)", async () => {
    await holdPlayers(w.t, [9100]);
    await w.onWaivers([9100]);
    await w.claim(ANN, 9100);
    await w.runWaivers();

    expect((await letterAbout(ANN, /signed Player 9100 with a bid$/)).link).toEqual({ to: "transactions" });
  });
});

describe("Needs you and Unread (S16.3)", () => {
  test("BG-207 S16.3: Needs you holds the offer, the lineup letter and the colours to pick only; Unread holds every unread letter", async () => {
    await w.deadlineLettersDue();
    await annOffersForSaka();
    await holdPlayers(w.t, [9100]);
    await w.onWaivers([9100]);
    await w.claim(CAT, 9100);
    await w.runWaivers();

    const needs = await needsYouOf(BOB);
    expect(needs).toHaveLength(3);
    expect(needs).toContain(PICK_COLOURS);
    expect(needs).toContain((await letterAbout(BOB, /^Trade offer: /)).subject);
    expect(needs).toContain((await deadlineLetterOf(BOB)).subject);
    expect(await unreadOf(BOB)).toContain((await letterAbout(BOB, /signed Player 9100 with a bid$/)).subject);
  });

  test("BG-208 S16.3: the offer letter leaves Needs you once it is answered, and stays in All (#1030)", async () => {
    const offerId = await annOffersForSaka();
    const offer = await letterAbout(BOB, /^Trade offer: /);
    expect(await needsYouOf(BOB)).toContain(offer.subject);

    await w.accept(BOB, offerId);
    expect(await needsYouOf(BOB)).not.toContain(offer.subject);
    expect((await mailOf(BOB)).map(({ subject }) => subject)).toContain(offer.subject);
  });

  test("S16.3 S16.8: an offer left unanswered leaves Needs you once the deadline passes, before the timed job clears it, and a trade in review stays (#4197)", async () => {
    await w.accept(BOB, await annOffersForSaka());
    const { offerId } = await w.offer(ANN, w.catsTeam, [], [RICE]);
    const offer = await letterAbout(CAT, /^Trade offer: /);
    const review = await letterAbout(COMMISSIONER, /^Stop the trade/);
    expect(await needsYouOf(CAT)).toContain(offer.subject);

    await passNextDeadline(w.t, { firingTimers: false });

    expect((await w.offers()).map(({ _id }) => _id)).toContain(offerId);
    expect(await needsYouOf(CAT)).not.toContain(offer.subject);
    expect(await needsYouOf(COMMISSIONER)).toContain(review.subject);
  });

  test(`S16.3 S12.15: a Mail widget holds the letters in Needs you, past its newest ${LATEST_LETTERS}`, async () => {
    await annOffersForSaka();
    const offer = await letterAbout(BOB, /^Trade offer: /);
    const commissioner = await actingAs(w.t, COMMISSIONER);
    for (let letter = 0; letter < LATEST_LETTERS; letter += 1) {
      vi.advanceTimersByTime(MINUTE_MS);
      await commissioner.mutation(api.mail.mail.writeToLeague, { leagueId: w.leagueId, subject: `Letter ${letter}`, body: "Hello" });
    }

    const latest = (await (await actingAs(w.t, BOB)).query(api.mail.mail.latest, { leagueId: w.leagueId }))!;
    expect(latest.letters.map(({ letterId }) => letterId)).not.toContain(offer.letterId);
    expect(latest.needsYou).toEqual([offer, await letterAbout(BOB, /^Pick your team/)]);
  });

  /** What `email`'s Mail widget lists of bids failed and offers closed, and what it counts. */
  const cameToNothingOf = async (email: string) => {
    const latest = (await (await actingAs(w.t, email)).query(api.mail.mail.latest, { leagueId: w.leagueId }))!;
    return { subjects: latest.cameToNothing.map(({ subject }) => subject), unread: latest.unread, needsYou: latest.needsYou.map(({ subject }) => subject) };
  };

  test("S16.27 S16.28: a failed bid's letter is listed to its manager alone till he opens it, and isn't in Needs you", async () => {
    await holdPlayers(w.t, [9100]);
    await w.onWaivers([9100]);
    await w.claim(ANN, 9100);
    await w.claim(BOB, 9100);
    await w.runWaivers();

    const failed = await letterAbout(ANN, /^Your bid for Player 9100 failed$/);
    expect(await cameToNothingOf(ANN)).toMatchObject({ subjects: [failed.subject], needsYou: [PICK_COLOURS] });
    expect(failed.needsYou).toBe(false);
    // Nobody else, the winner included.
    for (const other of [BOB, CAT]) expect((await cameToNothingOf(other)).subjects).toEqual([]);

    await (await actingAs(w.t, ANN)).mutation(api.mail.mail.open, { letterId: failed.letterId });
    expect((await cameToNothingOf(ANN)).subjects).toEqual([]);
  });

  test("S16.27: an offer that runs out is listed to both managers, one turned down to the one who made it", async () => {
    await w.reject(BOB, await annOffersForSaka());
    const rejected = await letterAbout(ANN, /^Offer closed: /);
    expect((await cameToNothingOf(ANN)).subjects).toEqual([rejected.subject]);
    // His own doing, so his copy is filed read.
    expect((await cameToNothingOf(BOB)).subjects).toEqual([]);

    await w.offer(ANN, w.catsTeam, [], [RICE]);
    await passNextDeadline(w.t);
    await w.closeDue();
    expect((await cameToNothingOf(CAT)).subjects).toEqual([(await letterAbout(CAT, /^Offer closed: /)).subject]);
    expect((await cameToNothingOf(ANN)).subjects).toHaveLength(2);
    expect((await cameToNothingOf(COMMISSIONER)).subjects).toEqual([]);
  });

  test("S16.27: a trade stopped once agreed is listed to its two managers, not to the rest of the league told of it", async () => {
    const offerId = await annOffersForSaka();
    await w.accept(BOB, offerId);
    await w.block(COMMISSIONER, offerId);

    for (const dealer of [ANN, BOB]) expect((await cameToNothingOf(dealer)).subjects).toHaveLength(1);
    const [stopped] = (await cameToNothingOf(ANN)).subjects;
    expect(await unreadOf(CAT)).toContain(stopped);
    expect((await cameToNothingOf(CAT)).subjects).toEqual([]);
  });

  test(`S16.27: one past the newest ${LATEST_LETTERS} is still listed`, async () => {
    await w.reject(BOB, await annOffersForSaka());
    const commissioner = await actingAs(w.t, COMMISSIONER);
    for (let letter = 0; letter <= LATEST_LETTERS; letter += 1) {
      vi.advanceTimersByTime(MINUTE_MS);
      await commissioner.mutation(api.mail.mail.writeToLeague, { leagueId: w.leagueId, subject: `Letter ${letter}`, body: "Hello" });
    }
    expect((await cameToNothingOf(ANN)).subjects).toHaveLength(1);
  });

  test("S16.1 S16.3: a Mail widget in another league holds none of this league's letters, Needs you's included (#2575)", async () => {
    await annOffersForSaka();
    const otherLeague = await adminCreatesLeague(w.t, TEST_LEAGUE_TEAMS, "Other");
    await addManagers(w.t, otherLeague, [BOB]);

    const bob = await actingAs(w.t, BOB);
    const here = (await bob.query(api.mail.mail.latest, { leagueId: w.leagueId }))!;
    const there = (await bob.query(api.mail.mail.latest, { leagueId: otherLeague }))!;
    expect(here.needsYou.map(({ leagueName }) => leagueName)).toEqual([LEAGUE_NAME, LEAGUE_NAME]);
    expect(there.needsYou.map(({ subject, leagueName }) => ({ subject, leagueName }))).toEqual([{ subject: PICK_COLOURS, leagueName: "Other" }]);
    expect(there.letters.map(({ leagueName }) => leagueName)).toEqual(["Other", "Other"]);
  });

  test("BG-210 S16.3: under a veto the trade to review is in the commissioner's Needs you, never the manager's", async () => {
    await w.accept(BOB, await annOffersForSaka());
    const review = await letterAbout(COMMISSIONER, /^Stop the trade/);

    expect(await needsYouOf(COMMISSIONER)).toContain(review.subject);
    expect((await needsYouOf(ANN)).filter((subject) => /^Stop the trade/.test(subject))).toEqual([]);
  });

  test("S08.47 S16.3: under a league vote the trade is in a voter's Needs you until he votes Against or the 24 hours are up, never a manager's in it", async () => {
    await w.tradesAre({ review: "vote", deadline: null });
    const offerId = await annOffersForSaka();
    await w.accept(BOB, offerId);
    const vote = (await letterAbout(CAT, /^Vote on the trade/)).subject;
    expect(await needsYouOf(CAT)).toContain(vote);
    expect((await needsYouOf(ANN)).filter((subject) => /^Vote on the trade/.test(subject))).toEqual([]);

    await w.against(CAT, offerId);
    expect(await needsYouOf(CAT)).not.toContain(vote);
    await w.takeBack(CAT, offerId);
    expect(await needsYouOf(CAT)).toContain(vote);

    await w.reviewEnds(offerId);
    expect(await needsYouOf(CAT)).not.toContain(vote);
  });
});

describe("the deadline letter (S16.4)", () => {
  test("BG-209 S16.3 S16.4: a legal lineup with no doubts isn't in Needs you; one with an injured starter is (#1030)", async () => {
    await w.deadlineLettersDue();
    await w.playerIs(SAKA, "out");

    expect(await needsYouOf(ANN)).not.toContain((await deadlineLetterOf(ANN)).subject);
    expect(await needsYouOf(BOB)).toContain((await deadlineLetterOf(BOB)).subject);
  });

  test("S16.9: a starter out puts the deadline letter in Needs you (#2971)", async () => {
    await w.deadlineLettersDue();
    await w.playerIs(STARTERS[0], "out");

    expect(await needsYouOf(ANN)).toContain((await deadlineLetterOf(ANN)).subject);
  });

  test("BG-211 S16.4: with one doubt in the eleven it reads 'Lineup set, 1 doubt in your eleven'", async () => {
    await w.deadlineLettersDue();
    await w.playerIs(STARTERS[0], "doubtful");

    const letter = await deadlineLetterOf(ANN);
    expect(`${letter.subject} ${letter.body}`).toContain("Lineup set, 1 doubt in your eleven");
  });
});
