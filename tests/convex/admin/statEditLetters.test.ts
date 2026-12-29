// The admin's hand on a match's stats files a Mail letter in each league where it moves the points of
// a man fielded in a gameweek already begun (spec/15, The admin: his actions file a letter in a league
// when they change a score; spec/16 S16.5; #4445). The match is sportmonksLeague.harness.ts's recorded
// Hull v Everton, gameweek 6: Ann fields Hull's men, among them its scorer and keeper.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { adminByline, matchWords } from "../../../convex/mail/letterWords";
import { HOUR_MS } from "../../../convex/shared/time";
import { GAMEWEEK, HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../support/convex/feeds.harness";
import { ANN, BOB, lettersTo } from "../../support/convex/leagues.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../support/convex/matchStats.harness";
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
const nameOf = (playerCode: number) => t.run(async (ctx) => (await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", playerCode)).unique())!.name);
const moveToKeeper = async () => {
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.moveGoal, { ...GOAL, playerCode: HULL_KEEPER });
  await elapse(t, 0);
};

test("S16.5: the admin giving a goal to another man files one letter in a league fielding either, saying what changed and that the admin did it", async () => {
  await moveToKeeper();
  // Giving it him again changes nothing, so tells no one.
  await moveToKeeper();

  const [scorer, keeper] = [await nameOf(HULL_SCORER), await nameOf(HULL_KEEPER)];
  for (const email of [ANN, BOB]) {
    const letters = await told(email);
    expect(letters).toHaveLength(1);
    expect(letters[0].subject).toBe(`${PLAYED}: a goal changed scorer`); // one-home-ok: pins the exact words a manager reads
    expect(letters[0].body).toMatch(new RegExp(`^${adminByline} gave a goal to a different scorer in ${PLAYED}, gameweek ${GAMEWEEK}\\.`));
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

test("S16.5: the admin setting a stat by hand, and clearing it, each file a letter", async () => {
  const admin = await asAdmin(t);
  const edit = { fixtureCode: HULL_EVERTON, playerCode: HULL_KEEPER, stat: "saves" };
  await admin.mutation(api.admin.matchStatEdits.setStat, { ...edit, value: 9 });
  await admin.mutation(api.admin.matchStatEdits.clearStat, edit);
  await elapse(t, 0);
  expect((await told(ANN)).map(({ subject }) => subject)).toEqual([`${PLAYED}: a stat changed`, `${PLAYED}: a stat changed back`]); // one-home-ok: pins the exact words a manager reads
});
