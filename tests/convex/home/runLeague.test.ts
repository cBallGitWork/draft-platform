import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { draftStarted } from "../../support/convex/draft.harness";
import { askToJoin, makeLink } from "../../support/convex/joining.harness";
import { ADMIN, actingAs, ANN, BOB, CAT, CO_COMMISSIONER, COMMISSIONER, freshLeague, managerGoes, MANAGERS, noCommissionerLeague, OUTSIDER, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { NEXT } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { tradeLeague } from "../../support/convex/trades.harness";

// League home's Run the league (spec/12 S12.17): what needs whoever runs the league, for them alone; in
// a league with no commissioner, for every manager in it (spec/01 S01.2).

type League = { t: TestConvex; leagueId: Id<"leagues"> };
const jobsOf = async ({ t, leagueId }: League, email = COMMISSIONER, gameweek: number | null = NEXT) =>
  (await actingAs(t, email)).query(api.home.runLeague.jobs, { leagueId, gameweek });

describe("who may read it", () => {
  test("the commissioner, the co-commissioner and the admin", async () => {
    const league = await freshLeague({ managers: [ANN] });
    await (await actingAs(league.t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId: league.leagueId, email: CO_COMMISSIONER });
    for (const email of [COMMISSIONER, CO_COMMISSIONER, ADMIN]) expect((await jobsOf(league, email)).noManager).toEqual([]);
  });

  test("a manager who doesn't run it, and anyone outside it, are refused", async () => {
    const league = await freshLeague({ managers: [ANN] });
    await expectRefused(jobsOf(league, ANN), refusals.notRunner);
    await expectRefused(jobsOf(league, OUTSIDER), refusals.notRunner);
  });

  test("S01.2 in a league with no commissioner, any manager in it, and still no one outside it", async () => {
    const league = await noCommissionerLeague();
    expect(await jobsOf(league, MANAGERS[1])).toMatchObject({ joinRequests: 0, noManager: [] });
    await expectRefused(jobsOf(league, OUTSIDER), refusals.notRunner);
  });
});

test("counts the join requests waiting for an answer", async () => {
  const league = await freshLeague({ managers: [ANN] });
  const token = await makeLink(league.t, league.leagueId);
  await askToJoin(league.t, league.leagueId, token, BOB);
  await askToJoin(league.t, league.leagueId, token, OUTSIDER);
  expect(await jobsOf(league)).toMatchObject({ joinRequests: 2, joinRequestsCut: false });
});

test("names each team with no manager", async () => {
  const league = await freshLeague({ managers: [ANN, BOB] });
  await managerGoes(league.t, "leaves", league.leagueId, league.teams[1], BOB);
  expect((await jobsOf(league)).noManager).toEqual([await teamName(league.t, league.teams[1])]);
});

describe("the draft order", () => {
  test("needs setting until it is, and never once the draft has started", async () => {
    const league = await freshLeague({ managers: [ANN, BOB] });
    expect((await jobsOf(league)).draftOrderNotSet).toBe(true);
    await league.t.run((ctx) => ctx.db.patch("leagues", league.leagueId, { draftOrder: league.teams }));
    expect((await jobsOf(league)).draftOrderNotSet).toBe(false);

    const live = await freshLeague({ managers: [ANN, BOB] });
    await draftStarted(live.t, live.leagueId, live.teams, 15);
    expect((await jobsOf(live)).draftOrderNotSet).toBe(false);
  });
});

describe("the line-ups", () => {
  test("none is asked for before the draft is over, or with no gameweek", async () => {
    expect((await jobsOf(await freshLeague({ managers: [ANN, BOB] }))).noLineup).toBe(0);
    const drafted = await freshLeague({ managers: [ANN, BOB] });
    await draftStarted(drafted.t, drafted.leagueId, drafted.teams);
    expect((await jobsOf(drafted, COMMISSIONER, null)).noLineup).toBe(0);
  });

  test("after it, counts the teams with none, one saved for an earlier gameweek still standing", async () => {
    const league = await freshLeague({ managers: [ANN, BOB] });
    await draftStarted(league.t, league.leagueId, league.teams);
    expect((await jobsOf(league)).noLineup).toBe(2);
    await league.t.run((ctx) => ctx.db.insert("lineups", { leagueId: league.leagueId, teamId: league.teams[0], fromGameweek: NEXT - 1, starters: [], bench: [] }));
    expect((await jobsOf(league)).noLineup).toBe(1);
  });
});

test("counts the trades in review the reader may block", async () => {
  const league = await tradeLeague();
  expect((await jobsOf(league)).tradesToReview).toBe(0);
  await league.annTradesForSaka();
  expect((await jobsOf(league)).tradesToReview).toBe(1);
});

test("S08.47 S01.2 under a league vote, counts the trades the reader can still vote on, until he votes Against", async () => {
  const league = await tradeLeague();
  await league.tradesAre({ review: "vote", deadline: null });
  // With no commissioner every manager reads Run the league (S01.2), so a voter's count shows.
  await league.t.run((ctx) => ctx.db.patch("leagues", league.leagueId, { commissionerEmail: undefined, coCommissionerEmail: undefined }));
  const offerId = await league.annTradesForSaka();
  expect((await jobsOf(league, CAT)).tradesToReview).toBe(1);
  expect((await jobsOf(league, ANN)).tradesToReview).toBe(0);

  await league.against(CAT, offerId);
  expect((await jobsOf(league, CAT)).tradesToReview).toBe(0);
  await league.takeBack(CAT, offerId);
  expect((await jobsOf(league, CAT)).tradesToReview).toBe(1);
});
