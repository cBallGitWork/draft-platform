// The admin's hand on a match's stats files a Mail letter in each league where it moves the points of
// a man fielded in a gameweek already begun (spec/15, The admin: his actions file a letter in a league
// when they change a score; spec/16 S16.5; #4445). The match is sportmonksLeague.harness.ts's recorded
// Hull v Everton, gameweek 6: Ann fields Hull's men, among them its scorer and keeper.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { WINNING_GOAL } from "../../../convex/football/feed/sportmonksWinningGoal";
import { adminByline, matchWords } from "../../../convex/mail/letterWords";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { HOUR_MS } from "../../../convex/shared/time";
import { winningScorerOf } from "../../../convex/stats/handSetStats";
import { ASSISTS, PENALTIES_SAVED, RED_CARDS, SAVES, YELLOW_CARDS } from "../../../convex/stats/matchRecords";
import { GAMEWEEK, HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF, nameOf, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../support/convex/feeds.harness";
import { ADMIN, ANN, BOB, lettersTo } from "../../support/convex/leagues.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { fullTimeRead, TOKEN } from "../../support/convex/sportmonks.harness";
import { readLeague, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { BELLOUMI } from "../../support/convex/teamPoints.harness";
import { elapse, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const PLAYED = matchWords(HULL_CITY.name, EVERTON_CLUB.name);
/** The 12th-minute goal, a rebound from Belloumi's shot, which the rules give Belloumi the assist of. */
const GOAL = { fixtureCode: HULL_EVERTON, eventId: 502 };

let league: ScoresLeague;
let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  league = await readLeague();
  ({ t } = league);
  // A lock makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  await tickReads(t, FULL_TIME, fullTimeRead());
});

const told = async (email: string) => (await lettersTo(t, email)).filter(({ subject }) => subject.startsWith(PLAYED));
const moveToKeeper = async () => {
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.moveGoal, { ...GOAL, playerCode: HULL_KEEPER });
  await elapse(t, 0);
};

test("S16.5: the admin giving a goal to another man files one letter in a league fielding either, saying what changed and that the admin did it", async () => {
  await moveToKeeper();
  // Giving it him again changes nothing, so tells no one.
  await moveToKeeper();

  const [scorer, keeper] = [await nameOf(league, HULL_SCORER), await nameOf(league, HULL_KEEPER)];
  for (const email of [ANN, BOB]) {
    const letters = await told(email);
    expect(letters).toHaveLength(1);
    expect(letters[0].subject).toBe(`${PLAYED}: a goal changed scorer`); // one-home-ok: pins the exact words a manager reads
    expect(letters[0].body).toMatch(new RegExp(`^${adminByline} gave a goal to a different scorer in ${PLAYED}, gameweek ${GAMEWEEK}\\.`)); // one-home-ok: pins the exact words a manager reads
    expect(letters[0].body).toContain(scorer);
    expect(letters[0].body).toContain(keeper);
  }
});

test("S16.5: a goal moved in a league fielding neither man tells no one", async () => {
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", row._id);
    for (const row of await ctx.db.query("lineups").collect()) await ctx.db.patch("lineups", row._id, { starters: [], bench: [] });
  });
  await moveToKeeper();
  expect(await told(ANN)).toEqual([]);
});

test("S16.5: settling an assist the way the rules had it files no letter, and giving it another man files one", async () => {
  const settle = async (assisterId: number) => {
    await (await asAdmin(t)).mutation(api.stats.dubiousGoals.settle, { ...GOAL, assisterId });
    await elapse(t, 0);
  };
  await settle(BELLOUMI);
  expect(await told(ANN)).toEqual([]);

  await settle(HULL_KEEPER);
  expect((await told(ANN)).map(({ subject }) => subject)).toEqual([`${PLAYED}: an assist was settled`]); // one-home-ok: pins the exact words a manager reads
});

/** One press of Save on the keeper's panel: each figure set, or cleared where null. */
const saveKeeper = async (figures: Record<string, number | null>) => {
  const saved = Object.entries(figures).map(([stat, value]) => ({ stat, value }));
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.saveStats, { fixtureCode: HULL_EVERTON, playerCode: HULL_KEEPER, figures: saved });
  await elapse(t, 0);
};
const subjectsTold = async (email: string) => (await told(email)).map(({ subject }) => subject);
const STATS_CHANGED = `${PLAYED}: a player's stats changed`; // one-home-ok: pins the exact words a manager reads

test("S16.5: the admin setting a stat by hand, and clearing it, each file a letter", async () => {
  await saveKeeper({ [SAVES]: 9 });
  await saveKeeper({ [SAVES]: null });
  expect(await subjectsTold(ANN)).toEqual([STATS_CHANGED, `${PLAYED}: a player's stats changed back`]); // one-home-ok: pins the exact words a manager reads
});

test("S16.5: one Save of five of a man's stats files one letter in the league, and so does one that sets some and clears others", async () => {
  await saveKeeper({ [SAVES]: 9, [ASSISTS]: 2, [YELLOW_CARDS]: 1, [RED_CARDS]: 1, [PENALTIES_SAVED]: 1 });
  expect(await subjectsTold(ANN)).toEqual([STATS_CHANGED]);
  expect(await subjectsTold(BOB)).toEqual([STATS_CHANGED]);

  await saveKeeper({ [SAVES]: null, [ASSISTS]: null, [YELLOW_CARDS]: 0 });
  expect(await subjectsTold(ANN)).toEqual([STATS_CHANGED, STATS_CHANGED]);
});

test("S16.5: a keeper's saves files a letter only where the points move: at one point for every three, 4 to 5 files none and 5 to 6 one", async () => {
  await saveKeeper({ [SAVES]: 4 });
  const before = (await told(ANN)).length;

  await saveKeeper({ [SAVES]: 5 });
  expect(await told(ANN)).toHaveLength(before);

  await saveKeeper({ [SAVES]: 6 });
  expect(await told(ANN)).toHaveLength(before + 1);
});

/** The keeper given the scorer's second goal, then that goal ticked as the winner, so the winning goal
 *  goes from the scorer to him: the letters the tick alone files Ann. */
const toldOfTick = async () => {
  const second = { fixtureCode: HULL_EVERTON, eventId: 506 };
  const winner = () => t.run((ctx) => winningScorerOf(ctx, HULL_EVERTON));
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.moveGoal, { ...second, playerCode: HULL_KEEPER });
  await elapse(t, 0);
  expect(await winner()).toBe(HULL_SCORER);
  const before = (await told(ANN)).length;

  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.tickWinningGoal, second);
  await elapse(t, 0);
  expect(await winner()).toBe(HULL_KEEPER);
  return (await subjectsTold(ANN)).slice(before);
};

test("S16.5: ticking the winning goal files no letter while the scoring gives nothing for one, and one where it does", async () => {
  expect(FIRST_SCORING.rules.some(({ stat }) => stat === WINNING_GOAL)).toBe(false);
  expect(await toldOfTick()).toEqual([]);

  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.tickWinningGoal, GOAL);
  await t.run((ctx) =>
    holdSiteScoring(ctx, { scoring: { ...FIRST_SCORING, rules: [...FIRST_SCORING.rules, { shape: "perAction", stat: WINNING_GOAL, values: { all: 1 } }] }, kind: "fix" }),
  );
  expect(await toldOfTick()).toEqual([`${PLAYED}: the winning goal changed`]); // one-home-ok: pins the exact words a manager reads
});

test("S16.5: a man whose points in the match the league has overridden files no letter, and isn't named beside one whose points do change", async () => {
  await t.run((ctx) =>
    ctx.db.insert("pointsOverrides", { leagueId: league.leagueId, gameweek: GAMEWEEK, fixtureCode: HULL_EVERTON, playerCode: HULL_KEEPER, points: 7, reason: "", by: ADMIN, at: 0 }),
  );
  await saveKeeper({ [SAVES]: 9 });
  expect(await told(ANN)).toEqual([]);

  await moveToKeeper();
  const letters = await told(ANN);
  expect(letters).toHaveLength(1);
  expect(letters[0].body).toContain(await nameOf(league, HULL_SCORER));
  expect(letters[0].body).not.toContain(await nameOf(league, HULL_KEEPER));
});
