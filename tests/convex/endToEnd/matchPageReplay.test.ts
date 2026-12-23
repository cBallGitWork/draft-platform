import { expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { codesByOpta } from "../../../convex/football/feedIds";
import { matchSlots } from "../../../convex/football/premierLeague/plMatch";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/sportmonks/sportmonks";
import { LINEUP_BENCH, LINEUP_STARTER } from "../../../convex/football/sportmonks/sportmonksMatch";
import { SM_STATE, type RawFixture } from "../../../convex/football/sportmonks/sportmonksRaw";
import { METADATA } from "../../../convex/football/sportmonks/sportmonksTeamSheets";
import type { MatchPageData } from "../../../convex/match/matchPage";
import { matchPageAt } from "../../../convex/matchup/commentaryAt";
import { inTenths } from "../../../convex/scoring/values";
import { LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../../../convex/shared/time";
import { MATCH as GW6_MATCH, recordedGw6 } from "../../support/recorded/gw6.payloads";
import { HULL_POINTS } from "../../support/convex/gameweekScores.harness";
import { BOTH_ELEVENS, EVERTON, FULL_TIME_READ, HULL, HULL_EVERTON, KICKOFF } from "../../support/convex/matchStats.harness";
import { REPLAY_MINUTES, stagedGw6, stageTime } from "../../support/convex/liveStats.harness";
import { actingAs, teamName as teamNameOf, ANN } from "../../support/convex/leagues.harness";
import { PREMIER_LEAGUE, premierLeagueOn, TOKEN } from "../../support/convex/sportmonks.harness";
import { DEADLINE, ELEVENS, footballSyncAt, leagueWorld, liveTickAt, miniBetaLeague, type MiniBeta } from "../../support/convex/miniBeta.harness";

// #45's done: "A replayed match plays out on the page from its lineups to full time, the owned
// players carrying their teams and points." The four-team league's Hull v Everton, gameweek 6 as
// recorded: the team sheets half an hour before kickoff, as Sportmonks' live tick reads them (#1426),
// then the first half and full time through FPL's, the page read as Ann at each.

const HALF_AN_HOUR_BEFORE = KICKOFF - LINEUPS_OUT_BEFORE_KICKOFF_MS / 2;
const FIRST_HALF = 30;

async function pageAs(league: MiniBeta, email: string): Promise<MatchPageData> {
  const page = await (await actingAs(league.t, email)).query(api.match.matchPage.ofMatch, { leagueId: league.leagueId, fixtureCode: HULL_EVERTON });
  if (page === null) throw new Error("the match page found no match");
  return matchPageAt(page, Date.now());
}

/** Hull v Everton as Sportmonks sends it before kickoff, its recorded team sheets confirmed, every man
 *  under the id the league holds him by. */
function confirmedLineups(): RawFixture {
  const { fpl, pl } = recordedGw6();
  const sheets = pl.fixtures.find((each) => each.id === GW6_MATCH.hullEverton.pl)!;
  const everton = new Set(matchSlots({ ...sheets, teamLists: [null, sheets.teamLists![1]] }, codesByOpta(fpl.bootstrap.elements)).slots.map(({ playerCode }) => playerCode));
  return {
    id: HULL_EVERTON,
    round_id: null,
    state_id: SM_STATE.notStarted,
    starting_at: null,
    participants: [{ id: HULL, meta: { location: "home" } }, { id: EVERTON, meta: { location: "away" } }],
    lineups: matchSlots(sheets, codesByOpta(fpl.bootstrap.elements)).slots.map(({ playerCode, started }) => ({
      player_id: playerCode,
      team_id: everton.has(playerCode) ? EVERTON : HULL,
      type_id: started ? LINEUP_STARTER : LINEUP_BENCH,
      formation_field: null,
      formation_position: null,
    })),
    metadata: [{ type_id: METADATA.lineupConfirmed, values: { confirmed: true } }],
  };
}

/** Sportmonks' live tick at `time`, the match held as its Premier League one. */
async function sportmonksTickAt({ t }: MiniBeta, time: number) {
  await premierLeagueOn(t);
  await t.run(async (ctx) => {
    const held = await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", HULL_EVERTON)).unique();
    await ctx.db.patch("fixtures", held!._id, { competition: PREMIER_LEAGUE });
  });
  vi.setSystemTime(time);
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [confirmedLineups()] })));
  await t.action(internal.football.sportmonks.sportmonksLive.tick, {});
}

/** Ann's eleven as the page has them: each with her team's name, and the points that count. */
function annsMen(page: MatchPageData, teamName: string) {
  const eleven = new Set(ELEVENS[ANN].map((man) => man.playerCode));
  const men = page.men.filter((man) => eleven.has(man.playerCode));
  expect(men).toHaveLength(eleven.size);
  expect(men.every((man) => man.ownerTeamName === teamName)).toBe(true);
  return men;
}

test("the match page plays out from its team sheets before kickoff to full time, Ann's men carrying her team and points", async () => {
  const beforeKickoff = () => leagueWorld(recordedGw6(), { beforeKickoff: true });
  const league = await miniBetaLeague(beforeKickoff());
  const teamName = await teamNameOf(league.t, league.teams.get(ANN)!);
  await footballSyncAt(league.t, DEADLINE + MINUTE_MS, beforeKickoff());
  expect((await pageAs(league, ANN)).men).toEqual([]);

  // Half an hour before kickoff: both sheets, every man not yet played, and no record kept.
  await sportmonksTickAt(league, HALF_AN_HOUR_BEFORE);
  const sheets = await pageAs(league, ANN);
  expect(sheets.men.filter((man) => man.started)).toHaveLength(BOTH_ELEVENS);
  expect(sheets.men.every((man) => man.played === null)).toBe(true);
  annsMen(sheets, teamName);
  expect(await league.t.run((ctx) => ctx.db.query("playerMatchStats").collect())).toEqual([]);

  // In play, and at full time: the same men, now with what they have done, and Ann's points.
  for (const minute of [FIRST_HALF, REPLAY_MINUTES]) {
    await liveTickAt(league.t, stageTime(minute), leagueWorld(stagedGw6(minute)));
    const live = await pageAs(league, ANN);
    expect(live.men.map((man) => man.playerCode).toSorted()).toEqual(sheets.men.map((man) => man.playerCode).toSorted());
    expect(annsMen(live, teamName).every((man) => man.points !== null)).toBe(true);
  }
  await liveTickAt(league.t, FULL_TIME_READ, leagueWorld(recordedGw6()));
  const final = annsMen(await pageAs(league, ANN), teamName);
  expect(inTenths(final.reduce((sum, man) => sum + (man.counts ? man.points! : 0), 0))).toBe(HULL_POINTS);
});
