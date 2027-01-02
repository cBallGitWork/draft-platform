import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { CLASSIC_SCORING, DEFENDER_STAT, MIDFIELD_STAT } from "../../../convex/scoring/classicScoring";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { BLOCKS, CLEARANCES, INTERCEPTIONS, RECOVERIES, TACKLES } from "../../../convex/scoring/statKeys";
import { scoredStats } from "../../../convex/scoring/scoringSet";
import type { PlayersSort } from "../../../convex/scouting/playersList";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { PALMER, RICE, SAKA } from "../../support/convex/footballRows.harness";
import { holdSeasonTotals, scoutingLeague } from "../../support/convex/scouting.harness";
import { playersListed } from "../../support/convex/playersList.harness";

// In a classic league Scouting's players list and per-90 panel read classic's own set for the
// stat box's Scored group and its own stats, as the stat race does (spec/22 `S22.13`, `S22.14`;
// spec/19 `S19.5`; #4455).

const MOST_FIRST: PlayersSort = { by: "stat", descending: true };

/** A league, classic when asked, where Rice, Saka and Palmer have defensive totals this season. */
async function leagueWithTotals(classic: boolean) {
  const { t, leagueId } = await scoutingLeague([SAKA, RICE, PALMER], [ANN], classic);
  await t.run(async (ctx) => {
    await holdSeasonTotals(ctx, RICE.playerId, { minutes: 900, [TACKLES]: 10, [INTERCEPTIONS]: 4, [BLOCKS]: 2, [RECOVERIES]: 8, [CLEARANCES]: 20 });
    await holdSeasonTotals(ctx, SAKA.playerId, { minutes: 900, [TACKLES]: 12, [RECOVERIES]: 4, [CLEARANCES]: 4 });
  });
  return { t, leagueId };
}

const statOf = (players: readonly { name: string; stat: number | null }[]) => players.map(({ name, stat }) => [name, stat]);

test("a classic league's list offers the Midfield and Defender stats under Scored and sorts by each (S22.13, S22.14, S19.5)", async () => {
  const { t, leagueId } = await leagueWithTotals(true);
  const ann = await actingAs(t, ANN);

  const midfield = await playersListed(ann, leagueId, { sort: MOST_FIRST, stat: MIDFIELD_STAT });
  expect(midfield.scored).toEqual(scoredStats(CLASSIC_SCORING));
  expect(midfield.scored).toEqual(expect.arrayContaining([MIDFIELD_STAT, DEFENDER_STAT]));
  expect(midfield.ownStats).toEqual([
    { stat: MIDFIELD_STAT, name: "Midfield stat", shortCode: "MIDS" },
    { stat: DEFENDER_STAT, name: "Defender stat", shortCode: "DEFS" },
  ]);
  // Rice: 10 + 4 + 2 + ¼ of 8 = 18; Saka: 12 + ¼ of 4 = 13; Palmer none.
  expect(statOf(midfield.players)).toEqual([
    ["Rice", 18],
    ["Saka", 13],
    ["Palmer", 0],
  ]);
  // Rice: 16 + ¼ of 20 = 21; Saka: 12 + ¼ of 4 = 13.
  expect(statOf((await playersListed(ann, leagueId, { sort: MOST_FIRST, stat: DEFENDER_STAT })).players)).toEqual([
    ["Rice", 21],
    ["Saka", 13],
    ["Palmer", 0],
  ]);
});

test("a classic league's per-90 panel weighs its Midfield stat (S22.13, S22.14)", async () => {
  const { t, leagueId } = await leagueWithTotals(true);
  const everyone = await (await actingAs(t, ANN)).query(api.scouting.per90.everyone, { leagueId, stat: MIDFIELD_STAT, period: "season" });
  expect(everyone.find(({ playerId }) => playerId === RICE.playerId)!.totals[MIDFIELD_STAT]).toBe(18);
});

test("a normal league's list is unchanged: the site's set is Scored, and classic's own stats are refused (S19.5, S22.13)", async () => {
  const { t, leagueId } = await leagueWithTotals(false);
  const ann = await actingAs(t, ANN);

  const list = await playersListed(ann, leagueId, {});
  expect(list.scored).toEqual(scoredStats(FIRST_SCORING));
  expect(list.ownStats).toEqual([]);
  await expect(playersListed(ann, leagueId, { stat: MIDFIELD_STAT })).rejects.toThrow(`No stat ${MIDFIELD_STAT}`);
  await expect(ann.query(api.scouting.per90.everyone, { leagueId, stat: DEFENDER_STAT, period: "season" })).rejects.toThrow(`No stat ${DEFENDER_STAT}`);
});
