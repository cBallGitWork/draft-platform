import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { signedWords } from "../../../convex/shared/numberWords";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { MINUTES_STAT } from "../../../convex/stats/matchRecords";
import {
  annsScoredGame,
  GAMEWEEK,
  holdHullAndEverton,
  homeAt,
  HULL_BENCH,
  HULL_KEEPER,
  HULL_SCORER,
  LEAGUE_FULL_TIME_READ,
  LEAGUE_KICKOFF,
  losePlayer,
  nameOf,
  PHILLIPS,
  scoresLeague,
  slotOf,
} from "../../support/convex/gameweekScores.harness";
import { actingAs, ADMIN, CAT } from "../../support/convex/leagues.harness";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { MIDFIELD_GOAL } from "../../support/convex/gameweekScoresFixes.harness";
import { holdLines, notYetBegun, storedLine } from "../../support/convex/matchPage.harness";
import { EVERTON, HULL, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { MADE_UP_CODES } from "../../support/convex/test.harness";
import { GAMEWEEK_MATCHES_MOST } from "../../../convex/football/matches/fixtures";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// League home's matchday mode (#387; spec/12, League home): the head-to-heads scored once the
// gameweek has begun, and while a matchday is open, the Vidiprinter of the lines that move one of
// them. Ann fields Hull and Bob Everton, playing each other in gameweek 6's one match.

/** The scores league at full time, holding a goal by Hull's scorer, a booking for a Hull bench man
 *  who never came on, kick-off and full time. */
async function leagueWithLines() {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  const benchMan = HULL_BENCH.find((code) => code !== HULL_KEEPER)!;
  const goal = storedLine(3, `64' GOAL ${await nameOf(league, HULL_SCORER)}`, 64, "goal", [HULL_SCORER]);
  await holdLines(league, [
    storedLine(4, "FT HUL 1–2 EVE", 1, "end 14"),
    storedLine(2, "80' YELLOW Bench", 80, "yellow card", [benchMan]), // one-home-ok: the feed's event type, not words on screen
    goal,
    storedLine(1, "KO HUL v EVE", 0, "start"),
  ]);
  return { league, goal };
}

test("once the gameweek has begun, each head-to-head carries both sides' points, as the matchup has them", async () => {
  const { league } = await leagueWithLines();
  const { team, opponent } = await annsScoredGame(league, GAMEWEEK);
  const home = (await homeAt(league, LEAGUE_FULL_TIME_READ))!;
  expect(home.thisGameweek?.fixtures).toEqual([
    { teamId: league.annsTeam, game: 1, team: teamNumbered(1), opponent: teamNumbered(2), points: { team: team.points, opponent: opponent.points, provisional: team.provisional || opponent.provisional } },
  ]);
});

test("while the matchday is open, the Vidiprinter holds only the lines that move a head-to-head", async () => {
  const { league, goal } = await leagueWithLines();
  const home = (await homeAt(league, LEAGUE_FULL_TIME_READ + HOUR_MS))!;
  // Not kick-off nor full time, which move no one, nor the booking of a man on the bench who never
  // came on, whose points don't count.
  const men = [{ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) }];
  expect(home.matchday).toEqual({
    gameweek: GAMEWEEK,
    commentary: { kind: "read", lines: [{ key: `${HULL_EVERTON}:3`, fixtureCode: HULL_EVERTON, text: goal.text, points: `+${MIDFIELD_GOAL}`, men }], delayed: false },
  });
});

test("S12.37: each line names its match and the men it is about, the same while the live tick holds the lines", async () => {
  const { league } = await leagueWithLines();
  const name = await nameOf(league, HULL_SCORER);
  const linesNow = async () => {
    const { commentary } = (await homeAt(league, LEAGUE_FULL_TIME_READ + HOUR_MS))!.matchday!;
    return commentary.kind === "read" ? commentary.lines.map(({ fixtureCode, men }) => ({ fixtureCode, men })) : null;
  };
  const named = [{ fixtureCode: HULL_EVERTON, men: [{ playerCode: HULL_SCORER, name }] }];
  expect(await linesNow()).toEqual(named);
  await league.t.mutation(internal.table.liveScores.scoreLeague, { leagueId: league.leagueId, gameweeks: [GAMEWEEK] });
  const [row] = await league.t.run((ctx) => ctx.db.query("liveScores").collect());
  expect(row.vidiprinter.kind === "read" && row.vidiprinter.lines.map(({ fixtureCode, men }) => ({ fixtureCode, men }))).toEqual(named);
  expect(await linesNow()).toEqual(named);
});

test("it opens 3 hours before the first kickoff and closes 2 after the final whistle, its lines leaving with it", async () => {
  const { league } = await leagueWithLines();
  expect((await homeAt(league, LEAGUE_KICKOFF - 3 * HOUR_MS - MINUTE_MS))!.matchday).toBeNull();
  expect((await homeAt(league, LEAGUE_KICKOFF - 3 * HOUR_MS))!.matchday).not.toBeNull();
  expect((await homeAt(league, LEAGUE_FULL_TIME_READ + 2 * HOUR_MS - 1))!.matchday).not.toBeNull();

  const after = (await homeAt(league, LEAGUE_FULL_TIME_READ + 2 * HOUR_MS))!;
  expect(after.matchday).toBeNull();
  // The scores stay, and every line stays on the matchup (spec/10).
  expect(after.thisGameweek?.fixtures[0].points).not.toBeNull();
  const { commentary } = await annsScoredGame(league, GAMEWEEK);
  expect(commentary.kind === "read" && commentary.lines).toHaveLength(4);
});

test("open before the deadline, the matchday's Vidiprinter is empty: no lineup is locked, so nothing moves a head-to-head", async () => {
  const { league } = await leagueWithLines();
  await notYetBegun(league);
  expect((await homeAt(league, LEAGUE_KICKOFF - 2 * HOUR_MS))!.matchday).toEqual({ gameweek: GAMEWEEK, commentary: { kind: "read", lines: [], delayed: false } });
});

test("S20.26: gameweeks played one after another in a day, as test mode plays them, never stop League home opening", async () => {
  const { league } = await leagueWithLines();
  const [earlier, played] = [GAMEWEEK - 1, GAMEWEEK_MATCHES_MOST + 10];
  await league.t.run(async (ctx) => {
    for (let index = 0; index < played; index += 1)
      await ctx.db.insert("fixtures", { code: MADE_UP_CODES + index, gameweek: earlier - (index % earlier), homeClubCode: HULL, awayClubCode: EVERTON, kickoff: LEAGUE_KICKOFF - HOUR_MS });
  });
  expect((await homeAt(league, LEAGUE_FULL_TIME_READ))?.thisGameweek?.gameweek).toBe(GAMEWEEK);
});

test("spec/12 matchday mode: a day stays open from its early match to its late one, however long the gap, through clockOf (#4436)", async () => {
  const { league } = await leagueWithLines();
  // 23:00 the same UK day, so on its own its window would open only at 20:00.
  await league.t.run((ctx) => ctx.db.insert("fixtures", { code: MADE_UP_CODES, gameweek: GAMEWEEK, homeClubCode: EVERTON, awayClubCode: HULL, kickoff: LEAGUE_KICKOFF + 8 * HOUR_MS }));
  expect((await homeAt(league, LEAGUE_FULL_TIME_READ + 2 * HOUR_MS + 30 * MINUTE_MS))!.matchday?.gameweek).toBe(GAMEWEEK);
});

// spec/05, Auto-subs: a starter who didn't play and whom no sub could replace leaves "the slot scores
// nothing" (#4722), so his booking moves no head-to-head and has no line here (#4838); a
// commissioner's override of his points still counts (S14.2), and his lines show again.
test("S07.17 S14.2: a starter set to 0 minutes and booked, with no keeper to come on, has no line; with an override he has", async () => {
  const league = await scoresLeague();
  await holdHullAndEverton(league);
  await losePlayer(league, HULL_KEEPER);
  await fullTimeRecords(league);
  await holdLines(league, [storedLine(2, "80' YELLOW Keeper", 80, "yellow card", [PHILLIPS]), storedLine(1, "KO HUL v EVE", 0, "start")]); // one-home-ok: the feed's event type, not words on screen
  await (await actingAs(league.t, ADMIN)).mutation(api.admin.matchStatEdits.saveStats, {
    fixtureCode: HULL_EVERTON,
    playerCode: PHILLIPS,
    figures: [{ stat: MINUTES_STAT, value: 0 }, { stat: "yellow_cards", value: 1 }],
  });
  const phillipsLines = async () => {
    const { commentary } = (await homeAt(league, LEAGUE_FULL_TIME_READ + HOUR_MS))!.matchday!;
    if (commentary.kind !== "read") throw new Error("the matchday's commentary wasn't read");
    return commentary.lines.filter(({ men }) => men.some(({ playerCode }) => playerCode === PHILLIPS)).map(({ points }) => points);
  };
  expect(slotOf((await annsScoredGame(league, GAMEWEEK)).team, PHILLIPS)).toMatchObject({ autoSub: { kind: "unreplaced" }, points: 0 });
  expect(await phillipsLines()).toEqual([]);

  await league.t.run((ctx) =>
    ctx.db.insert("pointsOverrides", { leagueId: league.leagueId, gameweek: GAMEWEEK, fixtureCode: HULL_EVERTON, playerCode: PHILLIPS, points: 3, reason: "A save the feed missed", by: CAT, at: 0 }),
  );
  expect(await phillipsLines()).toEqual([signedWords(-1)]);
});
