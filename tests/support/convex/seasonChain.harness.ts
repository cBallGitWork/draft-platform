// One season chain through the entry points the app and the crons call (#2131): the four mini beta
// managers draft their elevens from the recorded gameweek 6 world, the draft's end leaving each team
// its first lineup; three save theirs and Dan, gone quiet, is on the auto team at the deadline;
// gameweek 6, Hull v Everton as recorded, is scored and locked into the table; a waiver run hands a
// dropped man out in reverse table order; and in gameweek 7 he scores for his new team. Gameweek 7
// is Hull v Everton again a week on, held as the football sync holds a fixture and read at full
// time from the same recorded lines, so his points there are known man by man. The chain's own test
// is tests/convex/endToEnd/seasonChain.test.ts; clockChange.test.ts beside it carries it on across
// the clocks going back (#2134). The in-memory backend only.

import { expect, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { keepGameweekKickoffs } from "../../../convex/gameweeks/gameweekKickoffs";
import { FIRST_GAMEWEEK } from "../../../convex/gameweeks/usedGameweeks";
import { pickFirstLineupAgain, saveFirstLineup } from "../../../convex/lineup/lineups";
import { positionOfSlot } from "../../../convex/lineup/pitch";
import { latestRules } from "../../../convex/rules/rulesHistory";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { inTenths } from "../../../convex/scoring/values";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { MATCHUP_POINTS } from "../../../convex/table/standings";
import { recordedGw6 } from "../recorded/gw6.payloads";
import { draftSteps } from "./draft.harness";
import { changeEveryRules } from "./leagueRules.harness";
import { annsScoredGame, EVERTON_POINTS, HULL_POINTS, sideTotal, slotOf } from "./gameweekScores.harness";
import { actingAs, addManagers, adminCreatesLeague, ADMIN, lettersTo } from "./leagues.harness";
import { EVERTON, FULL_TIME_READ, GAMEWEEK, HULL, KICKOFF, mergedHullEverton } from "./matchStats.harness";
import { ANN, BOB, CAT, DAN, DEADLINE, ELEVENS, seasonSyncAt, leagueWorld, liveTickAt, standInShape, WEEK_BEFORE_GW6, tableOf } from "./miniBeta.harness";
import { signInDeployment } from "./signIn.harness";
import { BELLOUMI } from "./teamPoints.harness";
import { clockRunsTo, MADE_UP_CODES, type TestConvex } from "./test.harness";
import { dropPlayer } from "./waivers.harness";

/** Gameweek 7, Hull v Everton's return a week on, and its code, one no feed sends. */
export const NEXT_GAMEWEEK = GAMEWEEK + 1;
const RETURN_MATCH = MADE_UP_CODES + 1;
const RETURN_KICKOFF = KICKOFF + WEEK_MS;
/** The Wednesday after gameweek 6, 18:00 UK time: the first waiver run by the league's default. */
const WEDNESDAY_RUN = Date.parse("2026-10-14T17:00:00Z");
/** Each manager's squad, in the order he drafts it: his eleven as the mini beta assigns it. */
const PICKS = new Map([ANN, BOB, CAT, DAN].map((email) => [email, ELEVENS[email].map(({ playerCode }) => playerCode)]));

/** The team's squad, by code. */
export const heldSquad = (t: TestConvex, teamId: Id<"teams">) =>
  t.run(async (ctx) => (await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect()).map(({ playerCode }) => playerCode));
const teamLineups = (t: TestConvex, teamId: Id<"teams">) => t.run(async (ctx) => (await ctx.db.query("lineups").collect()).filter((row) => row.teamId === teamId));
const storedIn = async (t: TestConvex, gameweek: number, emailOf: Map<Id<"teams">, string>) =>
  new Map((await t.run((ctx) => ctx.db.query("finalScores").collect())).filter((row) => row.gameweek === gameweek).map((row) => [emailOf.get(row.teamId)!, row.points]));

/** The league's deadline, under the first rules, for a gameweek whose one match kicks off at `kickoff`. */
export const firstRulesDeadline =(kickoff: number) => kickoff - FIRST_RULES.deadline.minutesBeforeFirstKickoff * MINUTE_MS;

/** Hull v Everton again in `gameweek`, coded `code`, held as the football sync holds a fixture:
 *  with no `kickoff`, postponed there. */
export const holdHullEverton = (t: TestConvex, gameweek: number, code: number, kickoff: number | null) =>
  t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code, gameweek, homeClubCode: HULL, awayClubCode: EVERTON, kickoff });
    await keepGameweekKickoffs(ctx, [gameweek]);
  });

/** That match read at full time, its score and lines as gameweek 6's recorded ones (2-2), and an
 *  hour on, locked: the lines it was read with. Its score at full time ends the waiver lock (S08.14). */
export async function playedAndLocked(t: TestConvex, code: number, kickoff: number) {
  const fullTime = kickoff + 2 * HOUR_MS;
  await clockRunsTo(t, fullTime);
  const records = mergedHullEverton().map((record) => ({ ...record, fixtureCode: code }));
  await t.mutation(internal.stats.matchStats.upsertMatch, { fixtureCode: code, competition: PREMIER_LEAGUE, readAt: fullTime, records });
  const score = { fixtureCode: code, state: "fullTime" as const, homeGoals: 2, awayGoals: 2, minutes: 90 };
  await t.mutation(internal.football.matches.matchScores.upsertScores, { readBy: "live", competition: PREMIER_LEAGUE, readAt: fullTime, reads: [score] });
  await clockRunsTo(t, fullTime + HOUR_MS + MINUTE_MS);
  return records;
}

/** The season chain to gameweek 7 locked, each step checked on the way: what the clock-change
 *  weekend's chain carries on from. */
export async function chainToGameweekSeven() {
  const beforeKickoff = () => leagueWorld(recordedGw6(), { beforeKickoff: true });
  const t = await signInDeployment(WEEK_BEFORE_GW6);
  expect((await seasonSyncAt(t, WEEK_BEFORE_GW6, beforeKickoff())).outcome.ok).toBe(true);
  const leagueId = await adminCreatesLeague(t);
  const managers = [...PICKS.keys()];
  const teamIds = await addManagers(t, leagueId, managers);
  const [annsTeam, bobsTeam, catsTeam, dansTeam] = teamIds;
  const emailOf = new Map(teamIds.map((teamId, index) => [teamId, managers[index]]));
  const admin = await actingAs(t, ADMIN);
  for (const starter of Object.values(ELEVENS).flat()) {
    await admin.mutation(api.positions.playerPositions.setPosition, { code: starter.playerCode, position: positionOfSlot(starter) });
  }

  // The draft, run to its end: each manager picks his eleven when the room puts him on the clock.
  // The elevens stand in shapes no default preset has, and every finished squad must field eleven
  // in one of the league's formations (spec/04 `S04.74`), so the league holds each eleven's shape
  // while it drafts.
  const draft = draftSteps(() => ({ t, leagueId }));
  await draft.setSquadSize(ELEVENS[ANN].length);
  const ownPresets = await t.run(async (ctx) => (await latestRules(ctx, leagueId)).presets);
  const shapesOfElevens = Object.entries(ELEVENS).map(([email, eleven]) => ({ name: email, cells: eleven.map(({ area, lane }) => ({ area, lane })), backLine: null }));
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, presets: [...ownPresets, ...shapesOfElevens] }));
  await draft.start();
  const left = new Map([...PICKS].map(([email, codes]) => [email, [...codes]]));
  for (let room = await draft.read(); room?.status === "live"; room = await draft.read()) {
    const email = emailOf.get(room.onTheClock.teamId)!;
    await draft.pickAndWait(email, left.get(email)!.shift()!);
  }
  expect(await draft.read()).toMatchObject({ status: "over", picksMade: PICKS.size * ELEVENS[ANN].length });
  for (const teamId of teamIds) expect(new Set(await heldSquad(t, teamId))).toEqual(new Set(PICKS.get(emailOf.get(teamId)!)));
  // The league's own presets again, and each team's first lineup picked under them, as the season
  // after is scored: the elevens' shapes were only the draft's.
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, presets: ownPresets }));
  await t.run(async (ctx) => {
    for (const teamId of teamIds) {
      for (const row of (await ctx.db.query("lineups").collect()).filter((each) => each.teamId === teamId)) await ctx.db.patch("lineups", row._id, { firstLineup: true });
      await pickFirstLineupAgain(ctx, leagueId, teamId);
      await saveFirstLineup(ctx, leagueId, teamId);
    }
  });

  // Each team holds the first lineup its picks filled, from gameweek 1, saved as the draft ended
  // (S05.49, #1040): every man in his squad on it, nobody twice.
  for (const teamId of teamIds) {
    const [first] = await teamLineups(t, teamId);
    expect(first).toMatchObject({ fromGameweek: FIRST_GAMEWEEK });
    expect(first.firstLineup).toBeUndefined();
    expect([...first.starters.map(({ playerCode }) => playerCode), ...first.bench].sort()).toEqual([...PICKS.get(emailOf.get(teamId)!)!].sort());
  }

  // Ann, Bob and Cat save their elevens. Dan switches the auto team on and plays no more; one of
  // his midfielders is then ruled out.
  for (const email of [ANN, BOB, CAT]) {
    await standInShape(t, teamIds[managers.indexOf(email)], ELEVENS[email]);
    await (await actingAs(t, email)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: ELEVENS[email], bench: [] } });
  }
  await (await actingAs(t, DAN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: dansTeam, on: true });
  const [dansFirst] = await teamLineups(t, dansTeam);
  const ruledOut = dansFirst.starters.find(({ area }) => area === "midfield")!;
  await admin.mutation(api.availability.availability.set, { code: ruledOut.playerCode, availability: "out" });

  // The deadline (S03.3) passes and the football sync records it. The auto team keeps Dan's lineup
  // and swaps the man who is out for the first bench player who fits, from gameweek 6 (S09.3).
  expect((await seasonSyncAt(t, DEADLINE + MINUTE_MS, beforeKickoff())).outcome.ok).toBe(true);
  await clockRunsTo(t, Date.now());
  const dansSix = (await teamLineups(t, dansTeam)).find((row) => row.fromGameweek === GAMEWEEK)!;
  const startersOf = (row: typeof dansFirst) => row.starters.map(({ playerCode }) => playerCode).sort();
  const swapped = startersOf(dansFirst).map((code) => (code === ruledOut.playerCode ? dansFirst.bench[0] : code)).sort();
  expect(startersOf(dansSix)).toEqual(swapped);
  expect(dansSix.bench).toContain(ruledOut.playerCode);

  // Gameweek 6 is played and read at full time; an hour on it locks (S07.2) and each team's score
  // is stored. Ann fields Hull and Bob Everton, as the whole-gameweek golden prices them.
  expect((await liveTickAt(t, FULL_TIME_READ, leagueWorld(recordedGw6()))).outcome.ok).toBe(true);
  await clockRunsTo(t, FULL_TIME_READ + HOUR_MS + MINUTE_MS);
  const six = await storedIn(t, GAMEWEEK, emailOf);
  expect([...six.keys()].sort()).toEqual([...managers].sort());
  expect(six.get(ANN)).toBe(HULL_POINTS);
  expect(six.get(BOB)).toBe(EVERTON_POINTS);

  // The table: one game each on the stored scores. Bob and Ann both won, level on points, Bob
  // above on the tie-breaks (S03.2), and Cat below them; Dan marked as on the auto team (spec/09).
  // The draw is seeded by the league's id, which any row written before the league moves in
  // convex-test, so a new such row can move these places (#2500).
  const table = (await tableOf({ t, leagueId }))!.table;
  for (const row of table) {
    expect(row.pointsFor).toBe(six.get(emailOf.get(row.teamId)!));
    expect(row.played).toBe(1);
    expect(row.points).toBe(row.won === 1 ? MATCHUP_POINTS.win : row.drawn === 1 ? MATCHUP_POINTS.draw : MATCHUP_POINTS.loss);
  }
  expect(table.map(({ teamId }) => emailOf.get(teamId))).toEqual([BOB, ANN, CAT, DAN]);
  expect(table[0].points).toBe(table[1].points);
  expect(table.find((row) => row.teamId === dansTeam)?.onAutoTeam).toBe(true);
  expect(table.filter((row) => row.onAutoTeam)).toHaveLength(1);

  // Gameweek 7's match is held before the waivers open, as the football sync holds the season's.
  await holdHullEverton(t, NEXT_GAMEWEEK, RETURN_MATCH, RETURN_KICKOFF);

  // After the lock Cat drops Belloumi, Hull's scorer off the bench, and both Ann and Bob claim him,
  // each naming a midfielder to go. Bob's claim is in first, and the draft order's reverse puts Bob
  // above Ann; but the run goes in reverse table order (S08.18), and Ann is below Bob, so Belloumi
  // is hers and her named man goes; Bob keeps his (S08.19).
  const annsDrop = ELEVENS[ANN].find(({ area, lane }) => area === "midfield" && lane === "left")!;
  const bobsDrop = ELEVENS[BOB].find(({ area }) => area === "midfield")!;
  await dropPlayer(t, leagueId, CAT, BELLOUMI);
  vi.setSystemTime(Date.now() + MINUTE_MS);
  await (await actingAs(t, BOB)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerCode: BELLOUMI, dropCode: bobsDrop.playerCode });
  vi.setSystemTime(Date.now() + MINUTE_MS);
  await (await actingAs(t, ANN)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerCode: BELLOUMI, dropCode: annsDrop.playerCode });
  vi.setSystemTime(WEDNESDAY_RUN);
  await t.mutation(internal.waivers.waiverRun.run, { leagueId, at: WEDNESDAY_RUN });
  expect(await heldSquad(t, annsTeam)).toContain(BELLOUMI);
  expect(await heldSquad(t, annsTeam)).not.toContain(annsDrop.playerCode);
  expect(await heldSquad(t, bobsTeam)).toContain(bobsDrop.playerCode);
  expect(await heldSquad(t, bobsTeam)).not.toContain(BELLOUMI);
  expect(await heldSquad(t, catsTeam)).not.toContain(BELLOUMI);
  expect((await lettersTo(t, BOB)).map(({ subject }) => subject)).toContain("Your bid for Belloumi failed");

  // Ann puts Belloumi in her dropped man's place from gameweek 7, the next not yet begun.
  const annsSeven = ELEVENS[ANN].map((starter) => (starter.playerCode === annsDrop.playerCode ? { ...starter, playerCode: BELLOUMI } : starter));
  expect(await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: annsSeven, bench: [] } })).toBe(NEXT_GAMEWEEK);

  // Gameweek 7: its deadline passes, the match is read at full time, and an hour on it locks. A
  // match counts in the gameweek it kicks off in (S07.9), so Belloumi's points are Ann's now: his
  // recorded line priced at the cell she put him in, and her score her eleven's with him in it.
  vi.setSystemTime(firstRulesDeadline(RETURN_KICKOFF) + MINUTE_MS);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  const records = await playedAndLocked(t, RETURN_MATCH, RETURN_KICKOFF);

  const belloumi = records.find(({ playerCode }) => playerCode === BELLOUMI)!;
  const hisPoints = inTenths(scoreMatch(belloumi.stats, FIRST_SCORING, annsDrop).total!);
  expect(hisPoints).toBeGreaterThan(0);
  const game = await annsScoredGame({ t, leagueId, annsTeam, bobsTeam }, NEXT_GAMEWEEK);
  expect(slotOf(game.team, BELLOUMI)).toMatchObject({ points: hisPoints, counts: true });
  const seven = await storedIn(t, NEXT_GAMEWEEK, emailOf);
  expect(seven.get(ANN)).toBe(sideTotal(records, annsSeven));
  expect(seven.get(ANN)).not.toBe(six.get(ANN));
  return { t, leagueId, annsTeam, bobsTeam, annsDrop, bobsDrop };
}
