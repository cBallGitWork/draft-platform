import { expect, test } from "vitest";
import {
  annsScoredGame,
  GAMEWEEK,
  HULL_KEEPER,
  HULL_SCORER,
  HULL_STARTERS,
  keepDeadline,
  lineupOf,
  nameOf,
  scoresLeague,
  slotOf,
  type ScoresLeague,
} from "../../support/convex/gameweekScores.harness";
import { liveRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { holdLines, storedLine } from "../../support/convex/matchPage.harness";
import { mergedHullEverton } from "../../support/convex/matchStats.harness";
import { setLines } from "../../support/convex/footballRows.harness";
import { categoryName, countedName } from "../../../convex/scoring/categories";
import { CLASSIC_SCORING, MIDFIELD_STAT } from "../../../convex/scoring/classicScoring";
import { BLOCKS, INTERCEPTIONS, RECOVERIES, SAVES, TACKLES } from "../../../convex/scoring/statKeys";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { api } from "../../../convex/_generated/api";
import { CLASSIC_SET_NAME } from "../../../convex/scoring/scoredUnder";

// A classic league's matchup (spec/22 S22.8, S22.22): each man at the line he held at the league's
// deadline, with no role, and no formation for either side.

test("S22.22 each starter carries his line at the deadline and no role, and neither side a formation", async () => {
  const league = await scoresLeague({ classic: true });
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "AM"]])));
  await keepDeadline(league);
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "FWD"]])));

  const game = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER)).toMatchObject({ line: "AM", area: "attackingMidfield", role: null });
  const { starters } = lineupOf(game.team);
  expect(starters).toHaveLength(HULL_STARTERS.length);
  expect(starters.filter(({ role }) => role !== null)).toEqual([]);
  for (const side of [game.team, game.opponent]) expect(side).toMatchObject({ formation: null });
});

test("S22.13 the matchup and the Last GW block say classic's own set scored the gameweek, never a site version", async () => {
  const league = await scoresLeague({ classic: true });
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "AM"]])));
  await keepDeadline(league);

  expect((await annsScoredGame(league, GAMEWEEK)).version).toBe(CLASSIC_SET_NAME);
  const last = await (await actingAs(league.t, ANN)).query(api.matchup.lastGameweek.ofPlayer, { leagueId: league.leagueId, playerId: HULL_SCORER });
  expect(last).toMatchObject({ kind: "scored", version: CLASSIC_SET_NAME });
});

/** Hull v Everton's records, Hull's scorer with `tackles` and nothing else his midfield stat
 *  counts, and Hull's keeper with `saves`. */
const live = (tackles: number, saves: number) =>
  mergedHullEverton().map((record) => {
    if (record.playerId === HULL_SCORER) return { ...record, stats: { ...record.stats, [TACKLES]: tackles, [INTERCEPTIONS]: 0, [BLOCKS]: 0, [RECOVERIES]: 0 } };
    if (record.playerId === HULL_KEEPER) return { ...record, stats: { ...record.stats, [SAVES]: saves } };
    return record;
  });

/** The league's matchup's commentary after two live reads: 3 tackles and 1 save, then at 58
 *  minutes 4 tackles and 2 saves. */
async function linesAfterTwoReads(league: ScoresLeague) {
  await holdLines(league, [storedLine(1, "KO HUL v EVE", 0, "start")]); // one-home-ok: the feed's event type, not words on screen
  await liveRecords(league, live(3, 1), 50);
  await liveRecords(league, live(4, 2), 58);
  const { commentary } = await annsScoredGame(league, GAMEWEEK);
  if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
  return commentary.lines.map(({ text, points, columns }) => ({ text, points, columns }));
}

test("S22.14 a CM's midfield stat going from 3 to 4 has its +1 line in a classic league, and none in a normal one", async () => {
  const classic = await scoresLeague({ classic: true });
  await classic.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "CM"]])));
  await keepDeadline(classic);
  const scorer = await nameOf(classic, HULL_SCORER);
  const midfieldStat = countedName(categoryName(MIDFIELD_STAT, CLASSIC_SCORING.ownStats), 4).toLowerCase();
  expect(await linesAfterTwoReads(classic)).toContainEqual({ text: `~58' ${scorer}: 4 ${midfieldStat}`, points: "+1", columns: ["+1", null] });

  const normal = await scoresLeague();
  expect((await linesAfterTwoReads(normal)).filter(({ text }) => text.includes(midfieldStat) || text.startsWith(`~58' ${scorer}`))).toEqual([]);
});

test("S22.13 a keeper's 2nd save has its +1 line in a classic league though the site's set, with no role, scores saves by threes", async () => {
  const league = await scoresLeague({ classic: true });
  await league.t.run((ctx) => setLines(ctx));
  await keepDeadline(league);
  const keeper = await nameOf(league, HULL_KEEPER);
  // He is on the bench, so his team's column stays empty (S10.38).
  expect(await linesAfterTwoReads(league)).toContainEqual({ text: `~58' ${keeper}: 2 ${countedName(categoryName(SAVES), 2).toLowerCase()}`, points: "+1", columns: [null, null] });
});

test("a league that isn't classic sends no line", async () => {
  const game = await annsScoredGame(await scoresLeague(), GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER)).not.toHaveProperty("line");
});
