// The clubs, players and fixtures tables can hold more than one competition's rows (S20.39), and
// every league plays the Premier League's for now (schema/leagues.ts), so each shared read, and each
// read made straight from those tables, answers the same whatever another competition holds beside
// it (shared/competitions.ts).

import { expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../../convex/_generated/server";
import { draftListRefusals } from "../../../convex/draft/draftLists";
import { dueSheetsAt } from "../../../convex/football/sportmonks/sportmonksTeamSheets";
import { seasonGameweekCount } from "../../../convex/gameweeks/seasonGameweeks";
import { clockHourOf } from "../../../convex/home/homeAt";
import { homeRecap } from "../../../convex/home/recaps";
import { TIMED_JOBS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { checkScoutingPlayersHeld, keepScoutingPlayer, scoutingPlayerByCode } from "../../../convex/scouting/scoutingPlayers";
import { lastGameweeksTotals } from "../../../convex/scouting/period";
import { inPremierLeague, PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { CURRENT_FIXTURES_MOST, currentFixtures, fixtureByCode, gameweekFixtures, heldFixturesSeason } from "../../../convex/shared/fixtures";
import { CURRENT_CLUBS_MOST, currentClubs, currentPlayersAt, hasLeft, playerByCode, playersNamed } from "../../../convex/shared/players";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { liveMatches } from "../../../convex/stats/liveStats";
import { ARSENAL, CHELSEA, insertClubs, insertLockedStatus, insertPlayers, PALMER, SAKA } from "../../support/convex/footballRows.harness";
import { actingAs, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { premierLeagueOn, SCOTTISH } from "../../support/convex/sportmonks.harness";
import { expectRefused, MADE_UP_CODES, pendingJobs, type TestConvex } from "../../support/convex/test.harness";

const NOW = Date.parse("2026-10-10T14:00:00Z");
const THIS_GAMEWEEK = 6;
/** The Premier League's matches: one played, one being played, one half an hour off, one in the next gameweek and one waiting for a date. */
const PLAYED = 100;
const PLAYING = 101;
const UP_NEXT = 102;
const NEXT_WEEK = 103;
const POSTPONED = 104;
/** Another competition's club, man and first match, by ids the Premier League holds none of. */
const CELTIC = { code: MADE_UP_CODES, name: "Celtic", shortName: "CEL" };
const CELTIC_SAKA = { code: MADE_UP_CODES, name: "Saka", fullName: "Bukayo Saka", clubCode: CELTIC.code };
const THEIR_MATCH = MADE_UP_CODES;
/** Their match being played, in the Premier League's gameweek number. */
const THEIR_MATCH_ON = THEIR_MATCH + 1;

const addMatchOf = (ctx: MutationCtx, match: Pick<Doc<"fixtures">, "code" | "gameweek" | "kickoff">, competition: number | undefined, clubs = [ARSENAL.code, CHELSEA.code]) =>
  ctx.db.insert("fixtures", { ...match, homeClubCode: clubs[0], awayClubCode: clubs[1], competition });

/** A league with the Premier League's rows held: some naming it, some from before rows named one. */
async function premierLeagueHeld() {
  const { t, leagueId } = await freshLeague({ managers: [ANN], morning: NOW });
  await premierLeagueOn(t);
  await t.run(async (ctx) => {
    await insertClubs(ctx, [{ ...ARSENAL, competition: PREMIER_LEAGUE }, CHELSEA]);
    await insertPlayers(ctx, [{ ...SAKA, competition: PREMIER_LEAGUE }, PALMER]);
    for (const { code } of [SAKA, PALMER]) await keepScoutingPlayer(ctx, code);
    await addMatchOf(ctx, { code: PLAYED, gameweek: THIS_GAMEWEEK - 1, kickoff: NOW - WEEK_MS }, PREMIER_LEAGUE);
    await insertLockedStatus(ctx, PLAYED, NOW - DAY_MS);
    await addMatchOf(ctx, { code: PLAYING, gameweek: THIS_GAMEWEEK, kickoff: NOW - HOUR_MS }, PREMIER_LEAGUE);
    await addMatchOf(ctx, { code: UP_NEXT, gameweek: THIS_GAMEWEEK, kickoff: NOW + 30 * MINUTE_MS }, PREMIER_LEAGUE);
    await addMatchOf(ctx, { code: NEXT_WEEK, gameweek: THIS_GAMEWEEK + 1, kickoff: NOW + WEEK_MS }, undefined);
    await addMatchOf(ctx, { code: POSTPONED, gameweek: null, kickoff: null }, PREMIER_LEAGUE);
    await ctx.db.insert("playerSeasonStats", { season: 2026, playerCode: SAKA.code, stats: { minutes: 90 } });
    await ctx.db.insert("recaps", { leagueId, gameweek: THIS_GAMEWEEK, state: "written", text: "A recap.", writtenAt: NOW, teamPoints: [] });
  });
  return { t, leagueId };
}

/** Another competition's rows beside them: enough of each to pass every cap, and in every read's
 *  way, with a match in the last gameweek, this one and the next, one waiting for a date and one next season. */
async function anotherCompetitionHeld(t: TestConvex) {
  await t.run(async (ctx) => {
    const theirs = [CELTIC.code, CELTIC.code + 1];
    for (let index = 0; index < CURRENT_CLUBS_MOST; index += 1) await ctx.db.insert("clubs", { ...CELTIC, code: CELTIC.code + index, competition: SCOTTISH });
    await ctx.db.insert("players", { ...CELTIC_SAKA, competition: SCOTTISH });
    let code = THEIR_MATCH;
    const hold = (gameweek: number | null, kickoff: number | null) => addMatchOf(ctx, { code: code++, gameweek, kickoff }, SCOTTISH, theirs);
    await hold(THIS_GAMEWEEK - 1, NOW - WEEK_MS);
    await hold(THIS_GAMEWEEK, NOW - HOUR_MS);
    await hold(THIS_GAMEWEEK, NOW + 5 * MINUTE_MS);
    await hold(THIS_GAMEWEEK + 1, NOW + DAY_MS);
    await hold(THIS_GAMEWEEK + 40, NOW + 365 * DAY_MS);
    for (let index = 0; index < CURRENT_FIXTURES_MOST; index += 1) await hold(null, null);
  });
}

type Reads = (ctx: QueryCtx, leagueId: Id<"leagues">) => Promise<unknown>;
const codes = (rows: readonly { code: number }[]) => rows.map(({ code }) => code).toSorted((one, other) => one - other);

/** Each shared read, and each read made straight from the tables, with what it finds in the Premier League alone. */
const READS: [string, Reads, unknown][] = [
  ["the current clubs", async (ctx) => codes(await currentClubs(ctx)), [ARSENAL.code, CHELSEA.code]],
  ["the players a search finds", async (ctx) => codes(await playersNamed(ctx, "Saka")), [SAKA.code]],
  ["a gameweek's matches", async (ctx) => codes(await gameweekFixtures(ctx, THIS_GAMEWEEK, "")), [PLAYING, UP_NEXT]],
  ["the current matches", async (ctx) => codes(await currentFixtures(ctx)), [PLAYED, PLAYING, UP_NEXT, NEXT_WEEK, POSTPONED]],
  ["the season the matches are for", (ctx) => heldFixturesSeason(ctx), 2026],
  ["how many gameweeks the season has", (ctx) => seasonGameweekCount(ctx), THIS_GAMEWEEK + 1],
  ["the matches being played", async (ctx) => (await liveMatches(ctx, NOW)).map(({ fixtureCode }) => fixtureCode), [PLAYING]],
  ["the matches whose team sheets are due", async (ctx) => (await dueSheetsAt(ctx, NOW)).map(({ fixtureCode }) => fixtureCode), [UP_NEXT]],
  ["Scouting's last gameweeks", async (ctx) => (await lastGameweeksTotals(ctx, 1)).matches.map(({ fixture }) => fixture.code), [PLAYED]],
  ["when the recap goes for the next matchday", async (ctx, leagueId) => (await homeRecap(ctx, leagueId, new Map()))!.until! > NOW + 5 * DAY_MS, true],
];

test.each(READS)("S20.39: %s are the Premier League's alone, another competition's rows beside them", async (_name, read, found) => {
  const { t, leagueId } = await premierLeagueHeld();
  expect(await t.run((ctx) => read(ctx, leagueId))).toEqual(found);
  await anotherCompetitionHeld(t);
  expect(await t.run((ctx) => read(ctx, leagueId))).toEqual(found);
});

test("S20.39: league home's clock, a player card and My team's squad read the same with another competition's rows held", async () => {
  const { t, leagueId } = await premierLeagueHeld();
  const ann = await actingAs(t, ANN);
  const screens = async () => ({
    clock: await ann.query(api.home.homeClock.clockOf, { leagueId, hour: clockHourOf(NOW) }),
    card: await ann.query(api.playerCard.playerCard.card, { leagueId, playerCode: SAKA.code, now: NOW }),
    squad: await ann.query(api.squads.teamSquad.ofMyTeam, { leagueId, hour: clockHourOf(NOW) }),
  });
  const before = await screens();
  expect(before.clock.matches.map(({ fixtureCode }) => fixtureCode)).toEqual([PLAYING, UP_NEXT]);
  await anotherCompetitionHeld(t);
  expect(await screens()).toEqual(before);
});

test("S20.39: another competition's match, club and players at it are not found by asking for them", async () => {
  const { t, leagueId } = await premierLeagueHeld();
  await anotherCompetitionHeld(t);
  const ann = await actingAs(t, ANN);
  expect(await t.run((ctx) => fixtureByCode(ctx, THEIR_MATCH))).toBeNull();
  expect(await t.run((ctx) => currentPlayersAt(ctx, CELTIC.code))).toEqual([]);
  expect(await ann.query(api.football.clubPage.ofClub, { leagueId, clubCode: CELTIC.code })).toBeNull();
  expect(await ann.query(api.scouting.clubSquad.ofClub, { leagueId, clubCode: CELTIC.code })).toBeNull();
});

test("S20.39: another competition's score never reaches a Premier League screen: the table, a gameweek's matches and the match page read the same with it held", async () => {
  const { t, leagueId } = await premierLeagueHeld();
  await anotherCompetitionHeld(t);
  const score = (fixtureCode: number, homeGoals: number) => ({ fixtureCode, state: "live" as const, homeGoals, awayGoals: 0, minutes: 60, clockLabel: null });
  const write = (competition: number, reads: ReturnType<typeof score>[]) =>
    t.mutation(internal.football.matchScores.upsertScores, { feed: "sportmonksLive", competition, readAt: NOW, reads });
  await write(PREMIER_LEAGUE, [score(PLAYING, 1)]);
  const ann = await actingAs(t, ANN);
  const screens = async () => ({
    table: await ann.query(api.football.plStandings.ofSeason, {}),
    matches: await ann.query(api.football.matchScores.ofGameweek, { gameweek: THIS_GAMEWEEK }),
    page: await ann.query(api.match.matchPage.ofMatch, { leagueId, fixtureCode: PLAYING }),
    theirPage: await ann.query(api.match.matchPage.ofMatch, { leagueId, fixtureCode: THEIR_MATCH_ON }),
  });
  const before = await screens();
  // The Premier League's own score shows, as the screen's own fields and no more.
  expect(before.matches.map(({ fixtureCode, score: shown }) => [fixtureCode, shown?.homeGoals ?? null])).toEqual([[PLAYING, 1], [UP_NEXT, null]]);
  expect(before.page?.score).toEqual({ state: "live", homeGoals: 1, awayGoals: 0, minutes: 60, clockLabel: null });
  expect(before.theirPage).toBeNull();

  await write(SCOTTISH, [score(THEIR_MATCH, 5), score(THEIR_MATCH_ON, 5)]);
  expect(await screens()).toEqual(before);
});

test("S20.39: a man another competition holds has left the Premier League: still named, never picked up, queued or listed in Scouting", async () => {
  const { t, leagueId } = await premierLeagueHeld();
  await anotherCompetitionHeld(t);
  const { code: playerCode, name } = CELTIC_SAKA;
  const man = (await t.run((ctx) => playerByCode(ctx, playerCode)))!;
  expect({ name: man.name, inPremierLeague: inPremierLeague(man), hasLeft: hasLeft(man) }).toEqual({ name, inPremierLeague: false, hasLeft: true });

  const ann = await actingAs(t, ANN);
  expect(await ann.query(api.waivers.waivers.cardActionOn, { leagueId, playerCode })).toEqual({ kind: "none" });
  await expectRefused(ann.mutation(api.draft.draftLists.add, { leagueId, playerCode, list: "doNotDraft" }), draftListRefusals.playerGone(name));
  await t.run((ctx) => keepScoutingPlayer(ctx, playerCode));
  expect(await t.run((ctx) => scoutingPlayerByCode(ctx, playerCode))).toBeNull();
});

test("S20.39: holding only another competition's players asks for no Scouting rebuild, and its kickoffs arm no Premier League tick", async () => {
  vi.stubEnv(TIMED_JOBS_SETTING, "true");
  const { t } = await freshLeague({ morning: NOW });
  await anotherCompetitionHeld(t);
  await expect(t.run((ctx) => checkScoutingPlayersHeld(ctx))).resolves.not.toThrow();
  await t.mutation(internal.stats.liveTicks.arrange, { feed: "liveStats", ranTick: false, busy: null });
  expect(await pendingJobs(t, internal.stats.liveStatsSync.tick)).toEqual([]);
  vi.unstubAllEnvs();
});
