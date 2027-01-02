import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { pickRefusals } from "../../../convex/draft/draftPicks";
import type { TradeRules } from "../../../convex/rules/leagueRulesShape";
import { offerRefusals } from "../../../convex/trades/tradeOffers";
import { pickTradeRefusals } from "../../../convex/trades/tradePicks";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import { HOUR_MS } from "../../../convex/shared/time";
import { ARSENAL, insertClubs, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { COMMISSIONER, eventsIn, lettersTo, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { tradesOf } from "../../support/convex/screenReads.harness";
import { pickOf, pickTradeSteps } from "../../support/convex/trades.harness";
import { expectRefused } from "../../support/convex/test.harness";
// Draft picks in trades (spec/04, The picks; #1096): before the draft starts only, one pick for one
// pick and nothing else. A traded pick is a team's pick in a round, not a fixed slot (Craig, 8 Nov
// 2026), so its new owner makes it wherever that team's turn falls. When the draft starts, a pick
// trade still open or in review closes without going through, both managers told why. `S04.2`
// `S04.3` `S04.4`

let t: TestConvex;
let leagueId: Id<"leagues">;
let ann: Id<"teams">, bob: Id<"teams">, cat: Id<"teams">;

const PLAYERS: HeldPlayer[] = [101, 102, 103, 104, 105, 106].map((code) => ({
  playerId: code,
  name: `Player ${code}`,
  fullName: `Player ${code}`,
  clubId: ARSENAL.clubId,
  positions: ["CM"],
}));

const { as, start, onTheClock, makePick, teamName } = pickTradeSteps(() => ({ t, leagueId }));
const offerPicks = async (email: string, toTeamId: Id<"teams">, gives: { round: number; teamId: Id<"teams"> }, gets: { round: number; teamId: Id<"teams"> }, players: number[] = []) =>
  (await as(email)).mutation(api.trades.tradeOffers.offer, { leagueId, toTeamId, gives: players, gets: [], picks: { gives, gets }, note: null });
const accept = async (email: string, offerId: Id<"tradeOffers">) => (await as(email)).mutation(api.trades.tradeOffers.accept, { leagueId, offerId });
const offers = () => t.run((ctx) => ctx.db.query("tradeOffers").collect());
const tradesAre =(trades: TradeRules) => changeEveryRules(t, leagueId, (rules) => ({ ...rules, trades }));

beforeEach(async () => {
  vi.useFakeTimers();
  ({ t, leagueId, teams: [ann, bob, cat] } = await freshLeague({ managers: [ANN, BOB, CAT], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, PLAYERS);
  });
  // Squads of 2, so a 2-round draft, and trades with no review unless a test says.
  await changeEveryRules(t, leagueId, (rules) => ({
    ...rules,
    squad: { size: { minimum: 1, maximum: 2 }, minimumByArea: null, maxPerClub: null },
    trades: { review: "none", deadline: null },
  }));
});

describe("a pick swap", () => {
  test("changes who is on the clock: each pick is made by the team that holds it now", async () => {
    // Ann's round-1 pick for Bob's round-2 pick. The snake is Ann, Bob, Cat, then Cat, Bob, Ann.
    const { offerId } = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    await accept(BOB, offerId);
    await start();

    expect(await onTheClock()).toEqual({ pick: 1, teamId: bob });
    await expectRefused(makePick(ANN, 101), pickRefusals.notYourTurn(await teamName(bob)));
    await makePick(BOB, 101);
    expect(await onTheClock()).toEqual({ pick: 2, teamId: bob });
    await makePick(BOB, 102);
    await makePick(CAT, 103);
    await makePick(CAT, 104);
    // Bob's round-2 turn is Ann's pick now.
    expect(await onTheClock()).toEqual({ pick: 5, teamId: ann });
    await makePick(ANN, 105);
    await makePick(ANN, 106);
    expect(await onTheClock()).toBeNull();
  });

  test("is on the board's read for the whole league, each pick with its team and its owner now", async () => {
    const { offerId } = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    expect((await (await as(CAT)).query(api.draft.draftBoard.ofLeague, { leagueId })).tradedPicks).toEqual([]);
    await accept(BOB, offerId);

    expect((await (await as(CAT)).query(api.draft.draftBoard.ofLeague, { leagueId })).tradedPicks).toEqual([
      { round: 1, teamId: ann, ownerId: bob },
      { round: 2, teamId: bob, ownerId: ann },
    ]);
  });

  test("is on the Trades screen: each team's picks it holds now, held while in review, none once the draft starts", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const picksOn = async (email: string) => {
      const view = await tradesOf(await as(email), leagueId);
      return new Map(view.teams.map((team) => [team.teamId, team.picks.map(({ round, teamId, held }) => ({ round, teamId, held }))]));
    };
    expect((await picksOn(ANN)).get(ann)).toEqual([
      { round: 1, teamId: ann, held: null },
      { round: 2, teamId: ann, held: null },
    ]);
    const { offerId } = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    // The open offer carries its picks for a counter to start with (#1471).
    const open = await tradesOf(await as(BOB), leagueId);
    expect(open.offers[0].pickTerms).toEqual({ gives: pickOf(ann, 1), gets: pickOf(bob, 2) });
    await accept(BOB, offerId);
    const inReview = await picksOn(CAT);
    expect(inReview.get(ann)?.[0]).toEqual({ round: 1, teamId: ann, held: "commissioner" });
    expect(inReview.get(cat)?.every(({ held }) => held === null)).toBe(true);

    vi.setSystemTime(Date.now() + REVIEW_MS);
    await t.mutation(internal.trades.tradeReview.finish, { offerId });
    const after = await picksOn(ANN);
    expect(after.get(ann)).toEqual([
      { round: 2, teamId: ann, held: null },
      { round: 2, teamId: bob, held: null },
    ]);
    expect(after.get(bob)).toEqual([
      { round: 1, teamId: ann, held: null },
      { round: 1, teamId: bob, held: null },
    ]);
    const view = await tradesOf(await as(ANN), leagueId);
    expect(view.teams[0].picks[1].teamName).toBe(await teamName(bob));

    await start();
    expect([...(await picksOn(ANN)).values()].flat()).toEqual([]);
  });

  test("is a team's pick in a round, not a slot: a new order moves it with its team", async () => {
    const { offerId } = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    await accept(BOB, offerId);
    await (await as(COMMISSIONER)).mutation(api.draft.draftOrder.setTeamOrder, { leagueId, teamIds: [cat, ann, bob] });
    await start();

    expect(await onTheClock()).toEqual({ pick: 1, teamId: cat });
    await makePick(CAT, 101);
    // Ann's round-1 turn, now second, is Bob's pick.
    expect(await onTheClock()).toEqual({ pick: 2, teamId: bob });
  });

  test("tells the whole league once it goes through, naming each pick by the team it came from", async () => {
    const { offerId } = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    await accept(BOB, offerId);
    const annsTeam = await teamName(ann);
    const bobsTeam = await teamName(bob);
    expect(await lettersTo(t, CAT)).toContainEqual({
      subject: `${annsTeam} and ${bobsTeam} traded`,
      body: `The ${annsTeam} round 1 pick to ${bobsTeam}; the ${bobsTeam} round 2 pick to ${annsTeam}.`,
    });
  });

  test("is filed as one trade, each pick named by the team whose pick it is, so the screens list it (#1491)", async () => {
    const { offerId } = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    await accept(BOB, offerId);
    expect((await eventsIn(t, leagueId)).filter((event) => event.kind === "tradeMade")).toEqual([
      expect.objectContaining({
        by: BOB,
        fromTeamId: ann,
        toTeamId: bob,
        gives: { players: [], picks: [{ round: 1, teamId: ann, teamName: await teamName(ann) }] },
        gets: { players: [], picks: [{ round: 2, teamId: bob, teamName: await teamName(bob) }] },
      }),
    ]);
  });

  test("can be traded on, and a pick back with its own team is its own again", async () => {
    const first = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    await accept(BOB, first.offerId);
    // Bob gives Ann's round-1 pick back for his own.
    const back = await offerPicks(BOB, ann, pickOf(ann, 1), pickOf(bob, 1));
    await accept(ANN, back.offerId);
    expect((await t.run((ctx) => ctx.db.query("drafts").first()))?.tradedPicks).toEqual([]);
    await start();
    expect(await onTheClock()).toEqual({ pick: 1, teamId: ann });
  });

  test("shows its picks, named, in both managers' offers", async () => {
    await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    const annsTeam = await teamName(ann);
    const bobsTeam = await teamName(bob);
    const { offers: [shown] } = await tradesOf(await as(BOB), leagueId);
    expect(shown.picks).toEqual({ gives: `the ${annsTeam} round 1 pick`, gets: `the ${bobsTeam} round 2 pick` });
    expect(shown.pickTerms).toEqual({ gives: { round: 1, teamId: ann }, gets: { round: 2, teamId: bob } });
    expect(shown.gives).toEqual([]);
  });
});

describe("a pick offer is refused", () => {
  test("once the draft has started", async () => {
    await start();
    await expectRefused(offerPicks(ANN, bob, pickOf(ann, 2), pickOf(bob, 2)), offerRefusals.draftLive);
  });

  test("with a player in it too: one pick for one pick, and nothing else", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: ann, playerId: 101 }));
    await expectRefused(offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1), [101]), pickTradeRefusals.pickAndMore);
  });

  test("for a pick its side doesn't hold, or a round the draft doesn't have", async () => {
    const bobsTeam = await teamName(bob);
    const catsTeam = await teamName(cat);
    await expectRefused(offerPicks(ANN, bob, pickOf(cat, 1), pickOf(bob, 1)), pickTradeRefusals.notHeld(`the ${catsTeam} round 1 pick`, await teamName(ann)));
    await expectRefused(offerPicks(ANN, bob, pickOf(ann, 1), pickOf(cat, 1)), pickTradeRefusals.notHeld(`the ${catsTeam} round 1 pick`, bobsTeam));
    await expectRefused(offerPicks(ANN, bob, pickOf(ann, 3), pickOf(bob, 1)), pickTradeRefusals.noRound(2));
  });

  test("while the same pick swap is open to the same team, but a swap of other picks is its own offer (#1539)", async () => {
    await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    await expectRefused(offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1)), offerRefusals.alreadyOffered(await teamName(bob)));
    await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 2));
    await offerPicks(ANN, bob, pickOf(ann, 2), pickOf(bob, 1));
    expect(await offers()).toHaveLength(3);
  });

  test("to accept while its pick is in another trade under review", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const toBob = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    const toCat = await offerPicks(ANN, cat, pickOf(ann, 1), pickOf(cat, 1));
    await accept(BOB, toBob.offerId);
    const annsTeam = await teamName(ann);
    await expectRefused(accept(CAT, toCat.offerId), `The ${annsTeam} round 1 pick is in another trade under review.`); // one-home-ok: pins the exact words a manager reads
  });
});

describe("closing pick offers", () => {
  test("another open offer holding a traded pick closes, with a letter saying why", async () => {
    const toBob = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    await offerPicks(ANN, cat, pickOf(ann, 1), pickOf(cat, 1));
    await accept(BOB, toBob.offerId);
    expect(await offers()).toEqual([]);
    const annsTeam = await teamName(ann);
    expect((await lettersTo(t, CAT)).map(({ body }) => body)).toContainEqual(expect.stringContaining(`Another trade took the ${annsTeam} round 1 pick.`));
  });

  test("the draft's start closes every pick trade open or in review, unmade, telling both managers", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const inReview = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    await accept(BOB, inReview.offerId);
    await offerPicks(CAT, ann, pickOf(cat, 2), pickOf(ann, 2));
    await start();

    expect(await offers()).toEqual([]);
    for (const email of [ANN, BOB, CAT]) {
      expect((await lettersTo(t, email)).map(({ body }) => body)).toContainEqual(expect.stringContaining("The draft started, and picks can't be traded once it has.")); // one-home-ok: pins the exact words a manager reads
    }
    // The review's end finds nothing to make, and every pick stays its own team's.
    vi.setSystemTime(Date.now() + REVIEW_MS);
    await t.mutation(internal.trades.tradeReview.finish, { offerId: inReview.offerId });
    expect(await onTheClock()).toEqual({ pick: 1, teamId: ann });
  });

  test("the letters and the Trades screen name the draft's start when it comes before the deadline and the review's end (S04.4)", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const startsAt = Date.now() + HOUR_MS;
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.setStart, { leagueId, startsAt });
    const open = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    const inReview = await offerPicks(CAT, ann, pickOf(cat, 2), pickOf(ann, 2));
    await accept(ANN, inReview.offerId);

    const { offers: shown } = await tradesOf(await as(ANN), leagueId);
    expect(shown.find(({ offerId }) => offerId === open.offerId)?.closes).toEqual({ draftStartsAt: startsAt });
    expect(shown.find(({ offerId }) => offerId === inReview.offerId)?.draft).toEqual({ startsAt });
    const bodies = (await lettersTo(t, ANN)).map(({ body }) => body);
    expect(bodies).toContainEqual(expect.stringContaining("If nobody answers, it closes when the draft starts on ")); // one-home-ok: pins the exact words a manager reads
    expect(bodies).toContainEqual(expect.stringMatching(/If nobody stops it, the picks move then\. But the draft starts first, on .+\. That closes the trade without the picks moving\./));
    expect(bodies.some((body) => body.includes("the players move"))).toBe(false); // one-home-ok: pins the exact words a manager reads
  });

  test("S04.4: the reviewer's To review and League settings' In review carry the pick trade's draft, as its managers' own read does (#4506)", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const startsAt = Date.now() + HOUR_MS;
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.setStart, { leagueId, startsAt });
    const inReview = await offerPicks(CAT, ann, pickOf(cat, 2), pickOf(ann, 2));
    await accept(ANN, inReview.offerId);

    const commissioner = await as(COMMISSIONER);
    expect(await commissioner.query(api.trades.reviewScreen.toReview, { leagueId })).toEqual([expect.objectContaining({ offerId: inReview.offerId, draft: { startsAt } })]);
    expect(await commissioner.query(api.trades.reviewScreen.inLeague, { leagueId })).toEqual([expect.objectContaining({ offerId: inReview.offerId, draft: { startsAt } })]);
  });

  test("S04.4: with no date set, To review and In review carry a draft with none set (#4506)", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const inReview = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    await accept(BOB, inReview.offerId);

    const commissioner = await as(COMMISSIONER);
    expect((await commissioner.query(api.trades.reviewScreen.toReview, { leagueId }))[0].draft).toEqual({ startsAt: null });
    expect((await commissioner.query(api.trades.reviewScreen.inLeague, { leagueId }))[0].draft).toEqual({ startsAt: null });
  });

  test("with no date set, the review letters say the draft's start closes it if that comes first (S04.4)", async () => {
    await tradesAre({ review: "veto", deadline: null });
    const inReview = await offerPicks(ANN, bob, pickOf(ann, 1), pickOf(bob, 1));
    await accept(BOB, inReview.offerId);
    const bodies = (await lettersTo(t, BOB)).map(({ body }) => body);
    expect(bodies).toContainEqual(expect.stringContaining("If the draft starts first, that closes the trade without the picks moving.")); // one-home-ok: pins the exact words a manager reads
    expect((await tradesOf(await as(BOB), leagueId)).offers[0].draft).toEqual({ startsAt: null });
  });
});
