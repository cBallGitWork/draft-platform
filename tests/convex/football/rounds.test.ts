// One `rounds` table keyed on competition, season and number (S20.39, #3468), in place of
// `gameweeks` and `sportmonksRounds`: each competition's rounds kept apart, a league reading the
// Premier League's alone, and no deadline a league has moved by which feed wrote them.

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { ActionCtx } from "../../../convex/_generated/server";
import { syncTable } from "../../../convex/football/matches/footballRows";
import { mapSportmonks } from "../../../convex/football/feed/sportmonks";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { heldGameweeksSeason, seasonGameweekCount } from "../../../convex/gameweeks/seasonGameweeks";
import schema from "../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS, JULY, SECOND_MS, WEEK_MS } from "../../../convex/shared/time";
import { insertSeasonGameweeks, PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { held } from "../../support/convex/seasonSync.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { freshLeague } from "../../support/convex/leagues.harness";
import { LIVE_NOW, premierLeagueOn, SCOTTISH, sync, syncs, useSportmonks } from "../../support/convex/sportmonks.harness";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";
import { recordedOpening } from "../../support/recorded/season.payloads";
import { sportmonksSeason } from "../../support/recorded/sportmonks.payloads";

useSportmonks();
let t: TestConvex;
beforeEach(() => {
  t = freshConvex();
});

const SEASON = 2026;
/** The recorded rounds 11 and 12, as the season's first two. */
function fromRoundOne() {
  const season = sportmonksSeason();
  for (const round of season.schedule.flatMap((stage) => stage.rounds ?? [])) round.name = String(Number(round.name) - 10);
  return season;
}
/** Each round held in `competition`, by number, with whether it is marked. */
const roundsOf = async (competition: number) =>
  (await held(t)).rounds.filter((round) => round.competition === competition).map(({ season, number, droppedAt }) => ({ season, number, dropped: droppedAt !== undefined }));
const inSeason = (...numbers: number[]) => numbers.map((number) => ({ season: SEASON, number, dropped: false }));
const kept = () => t.run((ctx) => ctx.db.query("keptDeadlines").collect());
const deadlinesOf = (leagueId: Id<"leagues">) => t.run(async (ctx) => [...(await leagueDeadlines(ctx, leagueId))].map(([gameweek, deadline]) => ({ gameweek, deadline })));
const deadlineOf = async (leagueId: Id<"leagues">, gameweek: number) => (await deadlinesOf(leagueId)).find((each) => each.gameweek === gameweek)?.deadline;

test("S20.39: a Sportmonks read writes rounds for two competitions, each with its own round 1, and neither gameweeks nor Sportmonks' own rounds table is left", async () => {
  await premierLeagueOn(t);
  await sync(t, { season: fromRoundOne(), premierLeague: fromRoundOne() });

  expect(await roundsOf(SCOTTISH)).toEqual(inSeason(1, 2));
  expect(await roundsOf(PREMIER_LEAGUE)).toEqual(inSeason(1, 2));
  expect(Object.keys(schema.tables)).not.toContain("gameweeks");
  expect(Object.keys(schema.tables)).not.toContain("sportmonksRounds");

  await sync(t, { season: fromRoundOne(), premierLeague: fromRoundOne() });
  for (const { outcome } of (await syncs(t)).slice(2)) expect(outcome).toMatchObject({ ok: true, rounds: { received: 2, inserted: 0, updated: 0, marked: 0, unmarked: 0 } });
});

test("S20.39: a league's season is the Premier League's rounds, whatever another competition holds", async () => {
  await t.run(async (ctx) => {
    await insertSeasonGameweeks(ctx, 34);
    await ctx.db.insert("rounds", { competition: SCOTTISH, season: SEASON + 1, number: PL_GAMEWEEKS, deadline: 0 });
  });

  expect(await t.run((ctx) => heldGameweeksSeason(ctx))).toBe(SEASON);
  expect(await t.run((ctx) => seasonGameweekCount(ctx))).toBe(34);
});

test("S20.39: a round another competition stops sending is marked in it alone, and keeps no league's deadline", async () => {
  ({ t } = await freshLeague({ before: (t) => holdGameweeks(t, { next: 12 }) }));
  await sync(t);
  const oneShort = sportmonksSeason();
  for (const stage of oneShort.schedule) stage.rounds = stage.rounds?.filter(({ name }) => name !== "12");
  await sync(t, { season: oneShort });

  expect(await roundsOf(SCOTTISH)).toEqual([...inSeason(11), { season: SEASON, number: 12, dropped: true }]);
  expect((await roundsOf(PREMIER_LEAGUE)).filter(({ dropped }) => dropped)).toEqual([]);
  expect(await kept()).toEqual([]);
});

test("S20.39: a league's deadlines stand with no rounds held yet, and stay put as each read writes them, one row a round", async () => {
  const { t: withLeague, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: 12 }) });
  t = withLeague;
  const before = await deadlinesOf(leagueId);
  // As on a deployment the table is new to: its matches held, no round yet.
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("rounds").collect()) await ctx.db.delete("rounds", row._id);
  });
  expect(await deadlinesOf(leagueId)).toEqual(before);

  const ctx = { runMutation: t.mutation } as unknown as ActionCtx;
  const write = (rounds: typeof rows) => syncTable(ctx, "rounds", internal.football.matches.footballRows.upsertRounds, rounds, { competition: PREMIER_LEAGUE, ranAt: LIVE_NOW });
  const rows = mapSportmonks(recordedOpening()).gameweeks;
  await write(rows);
  // The same rounds with other deadlines, as when their matches move.
  await write(rows.map((round) => ({ ...round, deadline: LIVE_NOW + round.number * WEEK_MS })));
  expect(await deadlinesOf(leagueId)).toEqual(before);
  await write(rows);

  expect(await roundsOf(PREMIER_LEAGUE)).toEqual(inSeason(...rows.map(({ number }) => number)));
  expect(await kept()).toEqual([]);
  expect(await deadlinesOf(leagueId)).toEqual(before);
});

/** The Premier League's recorded season with every match still to come, a week apart; `without`
 *  leaves out a round, `undated` leaves one's matches waiting for a date. */
function toCome({ without, undated }: { without?: string; undated?: string } = {}) {
  const season = sportmonksSeason();
  let weeks = 0;
  for (const stage of season.schedule) {
    for (const round of stage.rounds ?? []) {
      for (const match of round.fixtures ?? []) {
        weeks += 1;
        Object.assign(match, round.name === undated ? { starting_at: null, starting_at_timestamp: null } : { starting_at_timestamp: (LIVE_NOW + weeks * WEEK_MS) / SECOND_MS });
      }
    }
    stage.rounds = stage.rounds?.filter(({ name }) => name !== without);
  }
  return season;
}

test("S20.39: a Premier League round Sportmonks stops sending keeps each league's last deadline", async () => {
  const { t: withLeague, leagueId } = await freshLeague({});
  t = withLeague;
  await premierLeagueOn(t);
  await sync(t, { premierLeague: toCome() });
  const before = await deadlineOf(leagueId, 12);
  expect(before).toEqual(expect.any(Number));

  await sync(t, { premierLeague: toCome({ without: "12" }) });
  expect((await kept()).map(({ gameweek, deadline }) => ({ gameweek, deadline }))).toEqual([{ gameweek: 12, deadline: before }]);
  expect(await deadlineOf(leagueId, 12)).toBe(before);
});

/** `toCome()` with round 12's matches `hours` earlier, as when its first match is moved for TV. */
function round12Earlier(hours: number) {
  const season = toCome();
  for (const match of season.schedule.flatMap((stage) => stage.rounds ?? []).filter(({ name }) => name === "12").flatMap((round) => round.fixtures ?? [])) {
    match.starting_at_timestamp! -= (hours * HOUR_MS) / SECOND_MS;
  }
  return season;
}

test("S05.20 S05.21: a round left out of one read and sent again lets go of its kept deadline, so its moved first kickoff decides it (#4426)", async () => {
  const { t: withLeague, leagueId } = await freshLeague({});
  t = withLeague;
  await premierLeagueOn(t);
  await sync(t, { premierLeague: toCome() });
  const before = await deadlineOf(leagueId, 12);
  await sync(t, { premierLeague: toCome({ without: "12" }) });
  expect(await kept()).toHaveLength(1);

  await sync(t, { premierLeague: round12Earlier(4) });

  expect(await kept()).toEqual([]);
  expect(await deadlineOf(leagueId, 12)).toBe(before! - 4 * HOUR_MS);
});

test("S05.25 S05.21: a round sent again after its kept deadline passed keeps that deadline", async () => {
  const { t: withLeague, leagueId } = await freshLeague({});
  t = withLeague;
  await premierLeagueOn(t);
  await sync(t, { premierLeague: toCome() });
  const before = await deadlineOf(leagueId, 12);
  await sync(t, { premierLeague: toCome({ without: "12" }) });
  vi.setSystemTime(before! + HOUR_MS);

  await sync(t, { premierLeague: round12Earlier(4) });

  vi.setSystemTime(LIVE_NOW);
  expect(await deadlineOf(leagueId, 12)).toBe(before);
});

test("S20.39: a round only waiting for its dates, or a season with no matches sent yet, fixes no league's deadline", async () => {
  const { t: withLeague, leagueId } = await freshLeague({});
  t = withLeague;
  await premierLeagueOn(t);
  await sync(t, { premierLeague: toCome() });
  const before = await deadlinesOf(leagueId);

  // Before the season starts, the one time a season under this name may have no matches yet.
  vi.setSystemTime(Date.UTC(SEASON, JULY, 10));
  await sync(t, { premierLeague: { ...toCome(), schedule: [] } });
  expect((await syncs(t)).at(-1)!.outcome).toMatchObject({ ok: true, betweenSeasons: true });
  vi.setSystemTime(LIVE_NOW);
  expect(await roundsOf(PREMIER_LEAGUE)).toEqual(inSeason(11, 12));
  expect(await deadlinesOf(leagueId)).toEqual(before);

  await sync(t, { premierLeague: toCome({ undated: "12" }) });
  expect(await roundsOf(PREMIER_LEAGUE)).toEqual(inSeason(11, 12));
  expect(await deadlineOf(leagueId, 12)).toBeNull();
  expect(await kept()).toEqual([]);
});
