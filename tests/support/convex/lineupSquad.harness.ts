// The Convex lineup and squad tests' shared setup: a 4-4-2 squad written straight into the
// tables, a commissioner's squad moves, and the next gameweek's deadline passed.

import { vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Availability, SidelineKind } from "../../../convex/shared/playerAvailability";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import type { Lineup } from "../../../convex/lineup/lineup";
import { lineupInGameweek, pickFirstLineupAgain } from "../../../convex/lineup/lineups";
import { heldCell, LINE_OF_AREA, positionOfSlot } from "../../../convex/lineup/pitch";
import type { Line } from "../../../convex/shared/lineNames";
import type { Position } from "../../../convex/positions/positionTables";
import { MINUTE_MS } from "../../../convex/shared/time";
import { insertPlayers, PALMER as PALMER_ROW, RICE as RICE_ROW, SAKA as SAKA_ROW } from "./footballRows.harness";
import { holdGameweeks, KICKS_OFF_IN } from "./leagueRules.harness";
import { actingAs, ANN, BOB, COMMISSIONER, freshLeague, type TestConvex } from "./leagues.harness";
import { filledLineup, presetNamed } from "./lineup.harness";

/** The next gameweek, not yet begun: holdGameweeks' `next` in the lineup and squad tests. */
export const NEXT = 9;
/** Players the squad, waiver and trade tests assign, release and trade, by code alone: the codes
 *  of footballRows.harness's named players, so each name has one code. */
export const [SAKA, RICE, PALMER] = [SAKA_ROW.playerId, RICE_ROW.playerId, PALMER_ROW.playerId];

export const { lineup: FOUR_FOUR_TWO } = filledLineup(presetNamed("4-4-2"));
/** Each starter plays his own slot's position, so the squad's first lineup is this one (spec/05 `S05.89`). */
export const STARTER_POSITIONS = new Map<number, Position[]>(FOUR_FOUR_TWO.starters.map((starter) => [starter.playerId, [positionOfSlot(heldCell(starter))]]));
export const STARTERS = FOUR_FOUR_TWO.starters.map(({ playerId }) => playerId);
export const SQUAD = [...STARTERS, ...FOUR_FOUR_TWO.bench];
/** Each 4-4-2 starter's line in a classic league, his slot's area's (spec/22 `S22.5`). */
export const lineInFourFourTwo = (playerId: number): Line => LINE_OF_AREA[heldCell(FOUR_FOUR_TWO.starters.find((starter) => starter.playerId === playerId)!).area];
/** `lineup` with each starter set on the line `lineOf` gives him, as a classic league's row holds
 *  it (spec/22 `S22.6`). */
export const setOnLines = (lineup: Lineup, lineOf: (playerId: number) => Line = lineInFourFourTwo): Lineup => ({
  ...lineup,
  starters: lineup.starters.map((starter) => ({ ...starter, line: lineOf(starter.playerId) })),
});
/** The lineup with its bench reversed: another lineup of the same squad. */
export const REVERSED_BENCH: Lineup = { ...FOUR_FOUR_TWO, bench: FOUR_FOUR_TWO.bench.toReversed() };
/** A player in the Premier League on no team in the league. */
export const FREE_AGENT = 999;
/** Bob's player. */
export const BOBS = 998;
/** The lineup as a browser sends it. */
export const sent = (lineup: Lineup) => ({ starters: [...lineup.starters], bench: [...lineup.bench] });
/** A lineup as a read gives it back, saved from `fromGameweek`, with no squad moves since. */
export const saved = (lineup: Lineup, fromGameweek: number | null) => ({
  fromGameweek,
  starters: lineup.starters,
  bench: lineup.bench,
  leftSquad: [],
  joinedBench: [],
  vacated: [],
});
/** The position of every player who starts in no slot. */
export const BENCH_POSITION: Position = "CM";
/** The club every test player is at. */
const CLUB_ID = 1;
/** That club's row, for a test reading the Tactics tab, which names each player's club. */
export const SQUAD_CLUB = { clubId: CLUB_ID, name: "Arsenal", shortName: "ARS" };
/** Each test player is named for his code. */
export const nameOf = (code: number) => `Player ${code}`;

/** Player and position rows for `codes`: a starter plays his slot's positions, anyone else the bench's. */
export const holdPlayers = (t: TestConvex, codes: readonly number[]) =>
  t.run((ctx) =>
    insertPlayers(
      ctx,
      codes.map((code) => ({ playerId: code, name: nameOf(code), fullName: nameOf(code), clubId: CLUB_ID, positions: [...(STARTER_POSITIONS.get(code) ?? [BENCH_POSITION])] })),
    ),
  );

/** Each of `codes`, already held, given only `positions`. */
export const playOnlyIn = (t: TestConvex, codes: readonly number[], positions: readonly Position[]) =>
  t.run(async (ctx) => {
    for (const code of codes) {
      const row = (await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { set: [...positions] });
    }
  });

/**
 * `codes` (SQUAD unless given) held on the team, written straight into the tables, never through
 * squads.assign, then its first lineup stored as a squad change stores it (lineups.ts
 * `pickFirstLineupAgain`). With `withoutLineup`, none is: as squads were before #637.
 */
export const holdSquad = async (
  t: TestConvex,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  codes: readonly number[] = SQUAD,
  { withoutLineup = false } = {},
) => {
  await holdPlayers(t, codes);
  await t.run(async (ctx) => {
    for (const playerId of codes) await ctx.db.insert("squadPlayers", { leagueId, teamId, playerId });
    if (!withoutLineup) await pickFirstLineupAgain(ctx, leagueId, teamId);
  });
};

/**
 * The league the stored-lineup tests open on: gameweek NEXT to come, Ann's team holding SQUAD,
 * Bob's holding BOBS and FREE_AGENT on neither. `as(email)` saves that manager's lineup and reads
 * it in a gameweek. With `withoutLineup`, neither team has a lineup stored.
 */
export const lineupsLeague = async ({ withoutLineup = false } = {}) => {
  const { t, leagueId, teams: [annsTeam, bobsTeam] } = await freshLeague({ managers: [ANN, BOB], before: (t) => holdGameweeks(t, { next: NEXT }) });
  await holdSquad(t, leagueId, annsTeam, SQUAD, { withoutLineup });
  await holdSquad(t, leagueId, bobsTeam, [BOBS], { withoutLineup });
  await holdPlayers(t, [FREE_AGENT]);
  /** The team the manager runs: only Ann and Bob run one. */
  const teamOf = (email: string): Id<"teams"> => {
    if (email === ANN) return annsTeam;
    if (email === BOB) return bobsTeam;
    throw new Error(`${email} runs no team in the league`);
  };
  const as = async (email: string) => {
    const person = await actingAs(t, email);
    return {
      save: (lineup: Lineup) => person.mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) }),
      mine: (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, teamOf(email), gameweek)),
    };
  };
  return { t, leagueId, annsTeam, bobsTeam, as };
};
export type LineupsLeague = Awaited<ReturnType<typeof lineupsLeague>>;

/** The player's availability as the feed sends it, with its reason where it gives one, and what
 *  keeps him out where it says (S06.16). */
export const availabilityIs = (t: TestConvex, code: number, availability: Availability, availabilityReason = "", sidelineKind?: SidelineKind) =>
  t.run(async (ctx) => {
    const player = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!;
    await ctx.db.patch("players", player._id, { availability, availabilityReason, sidelineKind });
  });

/** The player has left the Premier League: the football sync stopped sending him, so his row is
 *  only marked dropped, his club and last flag kept (spec/12 `S12.4`). */
export const leavesLeague = (t: TestConvex, code: number) =>
  t.run(async (ctx) => {
    const player = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!;
    await ctx.db.patch("players", player._id, { droppedAt: Date.now() });
  });

/** The team's squad history broken: a move onto it filed now, of a player who isn't in its squad, so
 *  its squad before the move can't be read. Returns the move, to mend it by. */
export const breakHistory = (t: TestConvex, leagueId: Id<"leagues">, teamId: Id<"teams">) =>
  t.run(async (ctx) => {
    const { name } = (await ctx.db.get("teams", teamId))!;
    const event = { kind: "playerAssigned", playerId: FREE_AGENT, playerName: nameOf(FREE_AGENT), teamId, teamName: name } as const;
    return ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by: COMMISSIONER, event });
  });

/** Past gameweek NEXT's deadline, as holdGameweeks sets it, recorded as the football sync records it.
 *  With `firingTimers` false the clock is set, never advanced, so no scheduled timer fires, such as
 *  a trade's review ending. */
export const passNextDeadline = async (t: TestConvex, { firingTimers = true } = {}) => {
  const untilDeadline = KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS;
  if (firingTimers) vi.advanceTimersByTime(untilDeadline);
  else vi.setSystemTime(Date.now() + untilDeadline);
  await t.run((ctx) => recordPassedDeadlines(ctx));
};

/**
 * `email` assigns, moves and releases players in the league. With `minuteApart`, each change is a
 * minute after the last, so their order is plain: the clock is set, never advanced, so no
 * scheduled timer fires.
 */
export const squadMoves = async (t: TestConvex, leagueId: Id<"leagues">, email: string, { minuteApart = false } = {}) => {
  const person = await actingAs(t, email);
  const later = () => {
    if (minuteApart) vi.setSystemTime(Date.now() + MINUTE_MS);
  };
  return {
    assign: async (playerId: number, teamId: Id<"teams">) => (later(), person.mutation(api.squads.squads.assign, { leagueId, playerId, teamId })),
    move: async (playerId: number, teamId: Id<"teams">) => (later(), person.mutation(api.squads.squads.move, { leagueId, playerId, teamId })),
    release: async (playerId: number) => (later(), person.mutation(api.squads.squads.release, { leagueId, playerId })),
  };
};
