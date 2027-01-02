// The waiver claim and run tests' shared league (#1198): Ann, Bob and Cat each manage a team, in
// that draft order, so its reverse puts Bob above Ann; Ann holds the 4-4-2 squad; Saka, Palmer and
// Rice are held for claiming; the draft is over; gameweek 4 is over and gameweek 5 still to come.

import { vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { londonOffset } from "../../../convex/shared/moments";
import { MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { DATE_DAYS } from "../../../convex/waivers/waiverTimes";
import { draftStarted } from "./draft.harness";
import { holdGameweeks, holdMatchState } from "./leagueRules.harness";
import { actingAs, lettersTo, teamsIn, type TestConvex, ANN, BOB, CAT, freshLeague } from "./leagues.harness";
import { holdPlayers, holdSquad, PALMER, passNextDeadline, RICE, SAKA, SQUAD, SQUAD_CLUB } from "./lineupSquad.harness";
import { movedToFullBack } from "./positionStarts.harness";
import { pendingClaimsOf } from "./screenReads.harness";

export { PALMER, RICE, SAKA };
/** The gameweek holdGameweeks kicks off next: gameweek 4, a day ago, is the latest begun. */
export const NEXT = 5;
export const [ANNS_FIRST_DROP, ANNS_SECOND_DROP] = [SQUAD[SQUAD.length - 1], SQUAD[SQUAD.length - 2]];

/** The league's draft row gone, as before its commissioner set a start. */
export const noDraft = (t: TestConvex, leagueId: Id<"leagues">) =>
  t.run(async (ctx) => {
    const draft = await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique();
    if (draft !== null) await ctx.db.delete("drafts", draft._id);
  });

/** `email` drops `playerId` from his squad (../../../convex/waivers/waivers.ts). */
export const dropPlayer = async (t: TestConvex, leagueId: Id<"leagues">, email: string, playerId: number) =>
  (await actingAs(t, email)).mutation(api.waivers.waivers.drop, { leagueId, playerId });

/** `email` picks up the free agent `playerId`, `dropPlayerId` going for him if anyone. */
export const pickUpPlayer = async (t: TestConvex, leagueId: Id<"leagues">, email: string, playerId: number, dropPlayerId: number | null = null) =>
  (await actingAs(t, email)).mutation(api.waivers.freeAgents.pickUp, { leagueId, playerId, dropPlayerId });

/** The player's waiver state in the league, as `email` reads it. */
export const waiverStateOf = async (t: TestConvex, leagueId: Id<"leagues">, playerId: number, email = BOB) =>
  (await actingAs(t, email)).query(api.waivers.waivers.stateOf, { leagueId, playerId });

/** Held to Convex's own limits with `atConvexLimits` (freshConvex); a classic league (spec/22) with `classic`. */
export async function waiverLeague(atConvexLimits = false, classic = false) {
  const { t, leagueId, teams: [annsTeam, bobsTeam, catsTeam] } = await freshLeague({ managers: [ANN, BOB, CAT], atConvexLimits, classic });
  const teams = (await teamsIn(t, leagueId)).map(({ _id }) => _id);
  const others = teams.filter((id) => ![annsTeam, bobsTeam, catsTeam].includes(id));
  await t.run((ctx) => ctx.db.patch("leagues", leagueId, { draftOrder: [annsTeam, bobsTeam, catsTeam, ...others] }));
  await holdGameweeks(t, { next: NEXT });

  /** The gameweek's one match (holdGameweeks gives each gameweek one, coded by its number) at `state`. */
  const matchIs = (gameweek: number, state: "live" | "fullTime") => holdMatchState(t, gameweek, state);
  await matchIs(NEXT - 1, "fullTime");
  await holdSquad(t, leagueId, annsTeam);
  await holdPlayers(t, [SAKA, PALMER, RICE]);
  // Pending claims name each player's club.
  await t.run((ctx) => ctx.db.insert("clubs", SQUAD_CLUB));
  await draftStarted(t, leagueId, teams);

  return {
    t,
    leagueId,
    teams,
    annsTeam,
    bobsTeam,
    catsTeam,
    matchIs,
    /** The player's positions taken away, as a new signing no start or label has placed has none. */
    losesPosition: (code: number) =>
      t.run(async (ctx) => {
        const row = (await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!;
        await ctx.db.patch("playerPositions", row._id, { set: [] });
      }),
    /** The player, CB and FB, has lost CB to six starts in a row at FB. */
    hasLostCentreBack: (code: number) =>
      t.run(async (ctx) => {
        const row = (await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique())!;
        await ctx.db.patch("playerPositions", row._id, { starts: movedToFullBack(6), approved: ["CB", "FB"], set: [] });
      }),
    /** The league's position warnings go out, as after a positions sync: the subjects `email` gets. */
    positionWarningsTo: async (email: string) => {
      const before = (await lettersTo(t, email)).length;
      await t.mutation(internal.positions.positionWarnings.warnLeagueSoon, { leagueId });
      return (await lettersTo(t, email)).slice(before).map(({ subject }) => subject);
    },
    /** `codes` on waivers, a run able to take them from `from` (now unless given). */
    onWaivers: (codes: readonly number[], from = Date.now()) =>
      t.run(async (ctx) => {
        for (const playerId of codes) await ctx.db.insert("waiverPlayers", { leagueId, playerId, claimableFrom: from });
      }),
    claim: async (email: string, playerId: number, dropPlayerId: number | null = null) =>
      (await actingAs(t, email)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerId, dropPlayerId }),
    /** `email`'s pending claims, as at `now` (the test's clock unless given). */
    pending: async (email: string, now = Date.now()) => pendingClaimsOf(await actingAs(t, email), leagueId, now),
    stateOf: (playerId: number) => waiverStateOf(t, leagueId, playerId),
    drop: (email: string, playerId: number) => dropPlayer(t, leagueId, email, playerId),
    pickUp: (email: string, playerId: number, dropPlayerId: number | null = null) => pickUpPlayer(t, leagueId, email, playerId, dropPlayerId),
    squadIds: (teamId: Id<"teams">) =>
      t.run(async (ctx) => (await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect()).map(({ playerId }) => playerId)),
    lettersTo: (email: string) => lettersTo(t, email),
    /** A minute on, then the league's waivers run for now, as the cron starts them. The clock is
     *  set, never advanced, so no scheduled timer fires. */
    runWaivers: async () => {
      vi.setSystemTime(Date.now() + MINUTE_MS);
      await t.mutation(internal.waivers.waiverRun.run, { leagueId, at: Date.now() });
    },
    /** The gameweek's deadline passed and its match over: it has begun and ended. NEXT first, then
     *  each after it a week on. */
    gameweekEnds: async (gameweek: number) => {
      if (gameweek === NEXT) await passNextDeadline(t);
      else {
        vi.setSystemTime(Date.now() + WEEK_MS);
        await t.run((ctx) => recordPassedDeadlines(ctx));
      }
      await matchIs(gameweek, "fullTime");
    },
  };
}
export type WaiverLeague = Awaited<ReturnType<typeof waiverLeague>>;

/** The waiver run time that comes at `at`, as the league's rules hold it, in UK time. */
export function runTimeAt(at: number): LeagueRules["waivers"]["runs"][number] {
  const ukClock = new Date(at + londonOffset(at));
  return { day: DATE_DAYS[ukClock.getUTCDay()], hour: ukClock.getUTCHours(), minute: ukClock.getUTCMinutes() };
}
