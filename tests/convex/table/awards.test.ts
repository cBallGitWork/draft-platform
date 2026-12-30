import { describe, expect, test } from "vitest";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { seasonGameweekCount } from "../../../convex/gameweeks/seasonGameweeks";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { WEEK_MS } from "../../../convex/shared/time";
import { seasonRules } from "../../../convex/rules/rulesHistory";
import { giveAwards, managerOfTheMonth, monthOf, monthsToAward } from "../../../convex/table/awards";
import { managerOfTheMonthLetter } from "../../../convex/table/awardWords";
import type { GameweekFixtures } from "../../../convex/table/roundRobin";
import type { GameweekScores } from "../../../convex/table/standings";
import { GAMEWEEK, LEAGUE_KICKOFF, readTable, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { changeEveryRules, setUsed } from "../../support/convex/leagueRules.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { holdHullEverton, playedAndLocked } from "../../support/convex/seasonChain.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// Manager of the Month (spec/09, Awards; #2677): the most points over the gameweeks that start in
// the month on UK time, level teams split by the league's tie-breaks over that month's games, and
// no award in a month in which no gameweek starts.

const [ANN, BOB, CAT, DAN] = ["Ann", "Bob", "Cat", "Dan"];
const TEAMS = [ANN, BOB, CAT, DAN];

const week = (gameweek: number, pairs: [string, string][]): GameweekFixtures<string> => ({
  gameweek,
  fixtures: pairs.map(([team, opponent]) => ({ team, opponent })),
  byes: [],
});

const scores = (byGameweek: Record<number, Record<string, number>>): GameweekScores<string> =>
  new Map(Object.entries(byGameweek).map(([gameweek, byTeam]) => [Number(gameweek), new Map(Object.entries(byTeam))]));

const SCHEDULE = [week(1, [[ANN, BOB], [CAT, DAN]]), week(2, [[ANN, CAT], [BOB, DAN]]), week(3, [[ANN, DAN], [BOB, CAT]])];

describe("the month's winner", () => {
  test("S09.11: head-to-head, the most table points over the month's games wins; total points, the most scored", () => {
    // Bob wins both games, but Cat scores the most points: table points give it to Bob (6),
    // points scored to Cat.
    const scored = scores({ 1: { [ANN]: 40, [BOB]: 50, [CAT]: 70, [DAN]: 80 }, 2: { [ANN]: 10, [BOB]: 60, [CAT]: 75.5, [DAN]: 20 } });
    expect(managerOfTheMonth("headToHead", TEAMS, SCHEDULE, scored, [], [1, 2])).toEqual({ team: BOB, points: 6 });
    expect(managerOfTheMonth("totalPoints", TEAMS, [], scored, [], [1, 2])).toEqual({ team: CAT, points: 145.5 });
  });

  test("S09.5: only the gameweeks of the month count", () => {
    // Ann beats Bob in gameweek 1, before the month; in gameweek 2 Bob wins and Ann draws.
    const scored = scores({ 1: { [ANN]: 90, [BOB]: 10, [CAT]: 10, [DAN]: 10 }, 2: { [ANN]: 10, [BOB]: 30, [CAT]: 10, [DAN]: 10 } });
    expect(managerOfTheMonth("headToHead", TEAMS, SCHEDULE, scored, [], [2])).toEqual({ team: BOB, points: 3 });
    expect(managerOfTheMonth("totalPoints", TEAMS, [], scored, [], [2])).toEqual({ team: BOB, points: 30 });
  });

  test("S09.6, S09.9: teams level are split by the league's tie-breaks in its order, over the month's games alone", () => {
    // Ann and Bob both win both games of gameweeks 2 and 3, the month, scoring 100 each; in
    // gameweek 1, before it, Ann beat Bob.
    const scored = scores({
      1: { [ANN]: 90, [BOB]: 10, [CAT]: 0, [DAN]: 0 },
      2: { [ANN]: 40, [BOB]: 50, [CAT]: 30, [DAN]: 20 },
      3: { [ANN]: 60, [BOB]: 50, [CAT]: 45, [DAN]: 50 },
    });
    // Points against over the month: Ann 30 + 50 = 80, Bob 20 + 45 = 65; the fewest wins.
    expect(managerOfTheMonth("headToHead", TEAMS, SCHEDULE, scored, ["pointsAgainst"], [2, 3])).toEqual({ team: BOB, points: 6 });
    // They didn't meet in the month, so head-to-head leaves them level and points against splits
    // them; gameweek 1's win, outside the month, would have given it to Ann.
    expect(managerOfTheMonth("headToHead", TEAMS, SCHEDULE, scored, ["headToHead", "pointsAgainst"], [2, 3])).toEqual({ team: BOB, points: 6 });
  });

  test("S09.7: a month with no gameweek scored has no winner", () => {
    const scored = scores({ 1: { [ANN]: 40, [BOB]: 50, [CAT]: 70, [DAN]: 80 } });
    expect(managerOfTheMonth("headToHead", TEAMS, SCHEDULE, scored, [], [])).toBeNull();
  });
});

describe("the months to award", () => {
  // UK time: 31 Oct 2026 23:30 UTC is still October; 31 Mar 2026 23:30 UTC is 1 April in the UK.
  const OCT_LATE = Date.UTC(2026, 9, 31, 23, 30);
  const APR_FIRST_UK = Date.UTC(2026, 2, 31, 23, 30);
  const deadlines = new Map<number, number | null>([
    [1, Date.UTC(2026, 9, 3, 10)],
    [2, OCT_LATE],
    [3, Date.UTC(2026, 11, 5, 10)],
    [4, null],
  ]);
  const deadlineIn = (gameweek: number) => deadlines.get(gameweek) ?? null;
  const allFinal = () => true;
  const OCTOBER = { month: "2026-10", gameweeks: [1, 2] };

  test("S09.10: a gameweek's month is the one its start falls in on UK time", () => {
    expect(monthOf(OCT_LATE)).toBe("2026-10");
    expect(monthOf(APR_FIRST_UK)).toBe("2026-04");
  });

  test("S09.5: a month is awarded once its gameweeks are final and the next starts in a later month", () => {
    expect(monthsToAward([1, 2, 3, 4], deadlineIn, allFinal)).toEqual([OCTOBER]);
    // Gameweek 1 not final yet: October waits.
    expect(monthsToAward([1, 2, 3, 4], deadlineIn, (gameweek) => gameweek !== 1)).toEqual([]);
  });

  test("S09.7: a month in which no gameweek starts is never awarded", () => {
    // November has no gameweek: December's gameweek 3 awards none for it, and waits on gameweek 4's start.
    expect(monthsToAward([1, 2, 3, 4], deadlineIn, allFinal)).toEqual([OCTOBER]);
    // The league's last gameweek ends its month.
    expect(monthsToAward([1, 2, 3], deadlineIn, allFinal)).toEqual([OCTOBER, { month: "2026-12", gameweeks: [3] }]);
  });

  test("S09.5: Mail names the team, the month and its points", () => {
    const { subject, body } = managerOfTheMonthLetter("Ann's XI", "2026-10", 145.5, false);
    expect(subject).toContain("Ann's XI");
    expect(subject).toContain("October 2026");
    expect(body).not.toContain("table points");
    expect(body).toContain("145.5");
  });

  test("S09.11: head-to-head, Mail says the points are table points", () => {
    const { body } = managerOfTheMonthLetter("Ann's XI", "2026-10", 9, true);
    expect(body).toContain("table points");
    expect(body).toContain("with 9.");
  });
});

describe("the awards a store gives", () => {
  /** The scores league playing no gameweek after `last`. */
  async function leagueUpTo(last: number) {
    const league = await scoresLeague();
    await league.t.run(async (ctx) => {
      const unusedGameweeks = seasonGameweeks(await seasonGameweekCount(ctx)).filter((gameweek) => gameweek > last);
      await ctx.db.patch("leagues", league.leagueId, { unusedGameweeks });
    });
    fakeClaude();
    return league;
  }
  const awardsOf = ({ t }: ScoresLeague) => t.run((ctx) => ctx.db.query("awards").collect());
  const monthsOf = async (league: ScoresLeague) => (await awardsOf(league)).flatMap((award) => ("month" in award ? [award.month] : []));

  test("S09.5: a month held back by its next gameweek is awarded at the next store once that gameweek is unticked", async () => {
    const [NEXT, LAST] = [GAMEWEEK + 1, GAMEWEEK + 2];
    const league = await leagueUpTo(LAST);
    const { t, leagueId } = league;
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: GAMEWEEK }));
    // Gameweek 6 is played on 27 October; gameweek 7, on the 31st, holds October back.
    const lastKickoff = Date.parse("2026-11-07T15:00:00Z");
    await holdHullEverton(t, NEXT, 7001, Date.parse("2026-10-31T15:00:00Z"));
    await holdHullEverton(t, LAST, 8001, lastKickoff);
    await fullTimeRecords(league);
    await lockMatch(league);
    await storeLeague(league);
    expect(await monthsOf(league)).toEqual([]);

    await setUsed(t, leagueId, NEXT, false);
    await playedAndLocked(t, 8001, lastKickoff);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    await storeLeague(league);
    expect(await monthsOf(league)).toEqual(["2026-10", "2026-11"]);
  });

  test("S09.5, S09.7: a wholly postponed gameweek holds neither award once a later one is final, but does until then", async () => {
    const [BLANK, LAST] = [GAMEWEEK + 1, GAMEWEEK + 2];
    const league = await leagueUpTo(LAST);
    const { t, leagueId } = league;
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: GAMEWEEK }));
    const lastKickoff = Date.parse("2026-11-07T15:00:00Z");
    await holdHullEverton(t, BLANK, 7001, null);
    await holdHullEverton(t, LAST, 8001, lastKickoff);
    await fullTimeRecords(league);
    await lockMatch(league);
    await storeLeague(league);
    await everyJobRuns(t);
    // Gameweek 7 could still be given a date in October, before gameweek 8.
    expect(await awardsOf(league)).toEqual([]);

    await playedAndLocked(t, 8001, lastKickoff);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    await storeLeague(league);
    await everyJobRuns(t);
    expect(await monthsOf(league)).toEqual(["2026-10", "2026-11"]);
    expect((await awardsOf(league)).filter((award) => "playerCode" in award)).toHaveLength(1);
  });

  test("S09.6, S03.16: teams dead level over the month go by the reverse of the draft order, as the Table has them, not by who joined first", async () => {
    const league = await leagueUpTo(GAMEWEEK);
    const { t, leagueId, annsTeam, bobsTeam } = league;
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
    // Bob joined second and drafts second; both score 61.5 in the league's only gameweek.
    await t.run(async (ctx) => {
      await ctx.db.patch("leagues", leagueId, { scoringStart: GAMEWEEK, draftOrder: [annsTeam, bobsTeam] });
      const level = { points: 61.5, provisional: false };
      const results = new Map([[GAMEWEEK, new Map([[annsTeam, level], [bobsTeam, level]])]]);
      await giveAwards(ctx, (await ctx.db.get("leagues", leagueId))!, await seasonRules(ctx, leagueId), results, [GAMEWEEK]);
    });
    const tableTop = (await readTable(league))!.table[0].teamId;
    expect(tableTop).toBe(bobsTeam);
    expect((await awardsOf(league)).filter((award) => "month" in award)).toEqual([expect.objectContaining({ teamId: tableTop, points: 61.5 })]);
  });

  test("S09.5, S09.12: a league made mid-season, with no scoring start set, gets its first month's award and its Player of the Season", async () => {
    const league = await leagueUpTo(GAMEWEEK);
    const { t } = league;
    // A match a week in the gameweeks before; gameweek 5's, on 13 October, is before the league was made.
    const codeOf = (gameweek: number) => 5000 + gameweek;
    for (let gameweek = 1; gameweek < GAMEWEEK; gameweek += 1) {
      await holdHullEverton(t, gameweek, codeOf(gameweek), LEAGUE_KICKOFF - (GAMEWEEK - gameweek + 1) * WEEK_MS);
    }
    await fullTimeRecords(league);
    // Gameweek 5's match was played too, by the same men with the same lines.
    await t.run(async (ctx) => {
      const records = await ctx.db.query("playerMatchStats").withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", HULL_EVERTON)).collect();
      for (const { _id, _creationTime, ...record } of records) await ctx.db.insert("playerMatchStats", { ...record, fixtureCode: codeOf(GAMEWEEK - 1) });
    });
    await lockMatch(league);
    await storeLeague(league);
    await everyJobRuns(t);
    expect(await monthsOf(league)).toEqual(["2026-10"]);
    // Only gameweek 6 counts: one game, not two.
    expect((await awardsOf(league)).filter((award) => "playerCode" in award)).toEqual([expect.objectContaining({ games: 1 })]);
  });
});
