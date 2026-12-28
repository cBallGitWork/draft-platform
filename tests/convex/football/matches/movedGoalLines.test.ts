// A goal the admin moved, named as his answer says wherever its scorer is (#3966; spec/07 S07.18): the
// match page's scorers and commentary, and the player card's goals. The match is
// sportmonksLeague.harness.ts's Hull v Everton, as tests/convex/admin/movedGoals.test.ts reads it: its
// 12th-minute goal (event 502), a rebound whose assist the site rules, is Hull's scorer's; Hull's keeper
// was on by then, and Dewsbury-Hall plays for Everton.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import { FEED_TYPE } from "../../../../convex/football/matches/commentary";
import { withGoalAnswers } from "../../../../convex/football/matches/movedGoalLines";
import { HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF, type ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../../support/convex/feeds.harness";
import { actingAs, ANN } from "../../../support/convex/leagues.harness";
import { HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../../support/convex/sportmonks.harness";
import { assistedBy, lateRunReads, readLeague, tickReads } from "../../../support/convex/sportmonksLeague.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";
import { DEWSBURY_HALL } from "../../../support/convex/teamPoints.harness";
import { silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const GOAL = { fixtureCode: HULL_EVERTON, eventId: 502 };
const { moveGoal, makeOwnGoal, giveGoalBack } = api.admin.matchStatEdits;

let league: ScoresLeague;
let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  league = await readLeague();
  ({ t } = league);
  silenceConsoleError();
  await tickReads(t, FULL_TIME, fullTimeRead());
});

const answer = async (mutation: typeof moveGoal, playerCode: number) => (await asAdmin(t)).mutation(mutation, { ...GOAL, playerCode });
const page = async () => (await (await actingAs(t, ANN)).query(api.match.matchPage.ofMatch, { leagueId: league.leagueId, fixtureCode: HULL_EVERTON }))!;
/** His name on the team sheet, as the commentary names him, and as the site holds him, as the scorers do. */
const namesOf = async (playerCode: number) => {
  const sheet = (await t.run((ctx) => ctx.db.query("sportmonksMatches").unique()))!.men.find(({ playerId }) => playerId === playerCode)!.name!;
  const site = (await t.run((ctx) => ctx.db.query("players").collect())).find(({ code }) => code === playerCode)!.name;
  return { sheet, site };
};
/** The 12th minute's line on the match page. */
const twelfth = async () => {
  const { commentary } = await page();
  return commentary.kind === "read" ? commentary.lines.find(({ text }) => text.startsWith("12'"))?.text : null;
};
const cardGoals = async (playerCode: number) =>
  (await (await actingAs(t, ANN)).query(api.stats.dubiousGoals.ruledGoalsOf, { leagueId: league.leagueId, playerCode, fixtureCode: HULL_EVERTON })).map(
    ({ minute }) => minute,
  );

test("S07.18: a goal the admin gave to another man is his on the match page's scorers and in its commentary, and Sportmonks' scorer's again once given back", async () => {
  const [scorer, keeper] = [await namesOf(HULL_SCORER), await namesOf(HULL_KEEPER)];
  expect((await page()).scorers.home[0]).toMatchObject({ name: scorer.site, minute: "12'", ownGoal: false });
  expect(await twelfth()).toBe(`12' GOAL ${scorer.sheet}, assist under review`);

  await answer(moveGoal, HULL_KEEPER);
  expect((await page()).scorers.home[0]).toMatchObject({ name: keeper.site, minute: "12'", ownGoal: false });
  expect(await twelfth()).toBe(`12' GOAL ${keeper.sheet}, assist under review`);

  await (await asAdmin(t)).mutation(giveGoalBack, GOAL);
  expect((await page()).scorers.home[0]).toMatchObject({ name: scorer.site, minute: "12'" });
  expect(await twelfth()).toBe(`12' GOAL ${scorer.sheet}, assist under review`);
});

test("S07.18: a goal the admin made an own goal shows as the other side's man's own goal, still counting for the side it went to", async () => {
  const everton = await namesOf(DEWSBURY_HALL);
  await answer(makeOwnGoal, DEWSBURY_HALL);
  expect((await page()).scorers.home[0]).toMatchObject({ name: everton.site, minute: "12'", ownGoal: true });
  expect(await twelfth()).toBe(`12' OWN GOAL ${everton.sheet}, assist under review`);
});

test("S07.18: the vidiprinter's goal lines name and price the man the admin gave each goal, a penalty still a penalty and the assister kept; a goal he didn't answer stays as sent", () => {
  const names = new Map([[9, "Nine"], [5, "Five"]]);
  const line = (sourceId: number, type: string, text: string, playerCodes: number[]) => ({ sourceId, text, minute: 60, addedMinute: null, type, playerCodes });
  const sent = [
    line(1, FEED_TYPE.penaltyGoal, "60' GOAL Seven, penalty", [7]),
    line(2, FEED_TYPE.goal, "60' GOAL Seven, assist Five", [7, 5]),
    line(3, FEED_TYPE.goal, "60' GOAL Seven", [7]),
  ];
  const answered = withGoalAnswers(sent, [{ eventId: 1, to: 9 }, { eventId: 2, to: 9 }], (code) => names.get(code)!);
  expect(answered.map(({ text, type, playerCodes }) => ({ text, type, playerCodes }))).toEqual([
    { text: "60' GOAL Nine, penalty", type: FEED_TYPE.penaltyGoal, playerCodes: [9] },
    { text: "60' GOAL Nine, assist Five", type: FEED_TYPE.goal, playerCodes: [9, 5] },
    { text: "60' GOAL Seven", type: FEED_TYPE.goal, playerCodes: [7] },
  ]);
});

test("S07.18: a goal line the admin gave to its own assister names nobody as the assister", () => {
  const sent = [{ sourceId: 2, text: "60' GOAL Seven, assist Five", minute: 60, addedMinute: null, type: FEED_TYPE.goal, playerCodes: [7, 5] }];
  const [line] = withGoalAnswers(sent, [{ eventId: 2, to: 5 }], (code) => (code === 5 ? "Five" : "Seven"));
  expect([line!.text, line!.playerCodes]).toEqual(["60' GOAL Five", [5]]);
});

test("S07.18, S24.18: a goal Sportmonks sent with the keeper as its assister, given to him, reads as his with its assist under review, and the man the admin then picks as its assister", async () => {
  const fortyFifth = async () => {
    const { commentary } = await page();
    return commentary.kind === "read" ? commentary.lines.find(({ text }) => text.startsWith("45+1'"))?.text : null;
  };
  const SECOND = { fixtureCode: HULL_EVERTON, eventId: 506 };
  const [scorer, keeper] = [await namesOf(HULL_SCORER), await namesOf(HULL_KEEPER)];
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead(assistedBy(SECOND.eventId, SM.schmeichel)));
  expect(await fortyFifth()).toBe(`45+1' GOAL ${scorer.sheet}, assist ${keeper.sheet}`);

  await (await asAdmin(t)).mutation(moveGoal, { ...SECOND, playerCode: HULL_KEEPER });
  expect(await fortyFifth()).toBe(`45+1' GOAL ${keeper.sheet}, assist under review`);
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, fullTimeRead(assistedBy(SECOND.eventId, SM.schmeichel)));
  expect(await fortyFifth()).toBe(`45+1' GOAL ${keeper.sheet}, assist under review`);

  await (await asAdmin(t)).mutation(api.stats.dubiousGoals.settle, { ...SECOND, assisterId: HULL_SCORER });
  expect(await fortyFifth()).toMatch(new RegExp(`^45\\+1' GOAL ${keeper.sheet}, .*${scorer.sheet}`));

  await (await asAdmin(t)).mutation(giveGoalBack, SECOND);
  expect(await fortyFifth()).toBe(`45+1' GOAL ${scorer.sheet}, assist ${keeper.sheet}`);
});

test("S07.18: the player card lists a moved goal among the goals of the man the admin gave it, and an own goal among nobody's", async () => {
  expect(await cardGoals(HULL_SCORER)).toContain("12'");
  await answer(moveGoal, HULL_KEEPER);
  expect([await cardGoals(HULL_SCORER), await cardGoals(HULL_KEEPER)]).toEqual([expect.not.arrayContaining(["12'"]), ["12'"]]);
  await answer(makeOwnGoal, DEWSBURY_HALL);
  expect([await cardGoals(HULL_KEEPER), await cardGoals(DEWSBURY_HALL)]).toEqual([[], expect.not.arrayContaining(["12'"])]);
});
