import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { draftOrderOf } from "../draft/draftOrder";
import { draftIsOver, draftOf } from "../draft/draftRow";
import { latestBegun, type LeagueDeadlines } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { scoredSinceMade } from "../gameweekScorer/gameweekScores";
import { WAIVER_ORDERS } from "../rules/leagueRulesShape";
import { seasonRules, type SeasonRules } from "../rules/rulesHistory";
import { memberOf, teamsOf } from "../shared/leagueAccess";
import { standingsOf } from "../table/leagueTable";
import { tableOf } from "../table/sentTables";
import { levelOrder, type TableRow } from "../table/standings";
import { keepStart, startingFrom, typeSwitches, waiverOrderRow, waiverStartRow, type OrderState, type OrderType } from "./orderSwitch";
import { endedInHour, heldWaiverClock, windowOpenAt, type RunAhead } from "../shared/runsAhead";
import { waiverClockOf } from "./waiverClock";

// The waiver order (#1198, spec/08 Waivers and free agency): who a run tries first. Its starting
// order is the reverse of the table, the bottom first, under reverse table order (the default), or
// the reverse of the draft order under rotating. Each team that wins a claim goes to the bottom, the
// latest winner last. Under rotating that never resets ("whoever last made a waiver is at the
// bottom, that doesnt reset"); under reverse table order it does once a gameweek ends ("the table
// order resets only fully only when a gameweek ends"), so from a deadline until that gameweek's
// last match is over the winners stay and the table behind the order is the one the last gameweek
// ended on (#1480). There is always a table, everyone on 0 at the start; teams level in it go by
// its own tie-breaks, then by the reverse of the draft order.
// A change of order type, and the order it starts from, is orderSwitch.ts's.

/** `start` with each of `winners` moved to the bottom, the latest last. A winner no longer in the
 *  league is passed over. Pure. */
export function withWinnersLast<Team>(start: readonly Team[], winners: readonly Team[]): Team[] {
  const won = new Set(winners);
  return [...start.filter((team) => !won.has(team)), ...winners.filter((team) => start.includes(team))];
}

/** `winners` with `team` as the latest. Pure. */
export const wonBy = <Team>(winners: readonly Team[], team: Team): Team[] => [...winners.filter((each) => each !== team), team];

/** Which winners still count, with the latest gameweek ended now (waiverLock.ts `latestEnded`):
 *  under reverse table order, none once a gameweek has ended since they were written. Pure. */
export function winnersNow<Team>(
  order: OrderType,
  held: { winners: readonly Team[]; gameweek: number | null } | null,
  gameweek: number | null,
): Team[] {
  if (held === null) return [];
  return order === "reverseStandings" && held.gameweek !== gameweek ? [] : [...held.winners];
}

type WaiverTable = {
  /** The table, top first, teams level after its tie-breaks as the Table has them (S03.16). */
  table: TableRow<Id<"teams">>[];
  /** Its teams bottom first, those level after its tie-breaks by the reverse of the draft order, so
   *  the team that drafted last bids first (S08.18): reverse table order's starting order. */
  bidOrder: Id<"teams">[];
};

/** The league's table as the gameweek `ended` ended, the table the waiver order reads, and the bid
 *  order it starts. A gameweek still under way counts for nothing in it, and before any has ended
 *  everyone is on 0. */
async function waiverTable(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  season: SeasonRules,
  draftOrder: readonly Id<"teams">[],
  ended: number | null,
): Promise<WaiverTable> {
  const { rules, schedule, scores, tieBreaks } = await standingsOf(ctx, league, season);
  const endedScores = new Map([...scores].filter(([gameweek]) => ended !== null && gameweek <= ended));
  const tableIn = (order: readonly Id<"teams">[]) => tableOf(rules.format, order, schedule, endedScores, tieBreaks);
  // Teams still level keep the order they come in: the draft order here, so reversed they bid in
  // its reverse.
  return { table: tableIn(levelOrder(draftOrder)), bidOrder: tableIn(draftOrder).map(({ team }) => team).toReversed() };
}

const draftOrderIn = async (ctx: QueryCtx, league: Doc<"leagues">) => draftOrderOf(await teamsOf(ctx, league._id), league.draftOrder).map(({ _id }) => _id);

/** The league's waiver order, first first, as `state` holds it, with the latest gameweek ended
 *  `gameweek`: at a run, before any of its claims are tried. `table`, the league's `waiverTable`, is
 *  read here unless the caller already has it. */
export async function orderNow(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  season: SeasonRules,
  state: OrderState,
  gameweek: number | null,
  table?: WaiverTable,
): Promise<Id<"teams">[]> {
  const winners = winnersNow(state.type, state.held, gameweek);
  const draftOrder = await draftOrderIn(ctx, league);
  const start = startingFrom(state.type, state.start, gameweek, draftOrder.toReversed());
  if (start !== null) return withWinnersLast(start, winners);
  if (state.type === "rotating") return withWinnersLast(draftOrder.toReversed(), winners);
  const { bidOrder } = table ?? (await waiverTable(ctx, league, season, draftOrder, gameweek));
  return withWinnersLast(bidOrder, winners);
}

/** The league's OrderState at `at`: the type in force for the latest gameweek begun (S03.11), with
 *  each switch of type whose deadline passed since the last run worked in turn. The order as it
 *  stood at that deadline, under the type before, becomes the start, and its winners go into it, so
 *  none count again. A run saves what it worked out (`orderStateKept`). */
async function orderStateAt(ctx: QueryCtx, league: Doc<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines, at: number): Promise<OrderState> {
  const held = await waiverOrderRow(ctx, league._id);
  const type = season.sinceBegun(latestBegun(deadlines, at)).waivers.order;
  let state: OrderState = { type, start: await waiverStartRow(ctx, league._id), held, switched: false };
  for (const { before, ended } of typeSwitches(season, deadlines, held?.ranAt ?? null, at)) {
    const teams = await orderNow(ctx, league, season, { ...state, type: before }, ended);
    state = { type, start: { teams, gameweek: ended }, held: { winners: [], gameweek: ended }, switched: true };
  }
  return state;
}

/** The league's `orderStateAt` the run at `at`, the start a switch of type left saved as the
 *  league's: a run counts a change of type from the deadline it waited for, by its own time. */
export async function orderStateKept(ctx: MutationCtx, league: Doc<"leagues">, season: SeasonRules, deadlines: LeagueDeadlines, at: number): Promise<OrderState> {
  const state = await orderStateAt(ctx, league, season, deadlines, at);
  await keepStart(ctx, league._id, state);
  return state;
}

/** When the free agent window last opened, or null before it ever has: the latest waiver run made,
 *  or the draft's end when it sent the players nobody drafted straight to free agents, a mid-season
 *  draft's too (Craig, 30 Dec 2026, on #4642: "Straight away"; S04.52). */
async function windowOpenedAt(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<number | null> {
  const [held, draft] = await Promise.all([waiverOrderRow(ctx, leagueId), draftOf(ctx, leagueId)]);
  const opened = [held?.madeAt, draft?.freeAgentsFrom].filter((at) => at !== undefined);
  return opened.length === 0 ? null : Math.max(...opened);
}

/** Whether the free agent window is open at `now`, the lock aside (runsAhead.ts's `windowOpenAt`):
 *  when it opened is read only once a gameweek has begun. */
export async function windowOpen(ctx: QueryCtx, leagueId: Id<"leagues">, deadlines: LeagueDeadlines, now: number): Promise<boolean> {
  return latestBegun(deadlines, now) === null || windowOpenAt(deadlines, await windowOpenedAt(ctx, leagueId), now);
}

/** The deadline the free agent window has been shut since at `now`, or null while it is open:
 *  from it until the next made run, every player no team holds is on waivers (#1478). */
export async function windowShutSince(ctx: QueryCtx, leagueId: Id<"leagues">, deadlines: LeagueDeadlines, now: number): Promise<number | null> {
  if (await windowOpen(ctx, leagueId, deadlines, now)) return null;
  const gameweek = latestBegun(deadlines, now);
  return gameweek === null ? null : (deadlines.get(gameweek) ?? null);
}

const waiverOrderTeams = v.array(v.object({ teamId: v.id("teams"), name: v.string(), yours: v.boolean(), tablePlace: v.number(), points: v.number() }));

const heldWaivers = v.object({
  /** The type in force, by the hour as `orders` is, so the name always matches the list (Craig,
   *  2 Dec 2026, on #2770): never the next run's, which the player card names (S08.32). */
  type: v.union(...WAIVER_ORDERS.map((each) => v.literal(each))),
  /** Every team, first in the order first, with its place and points in the table, for each latest
   *  gameweek ended that a minute of the hour can see (runsAhead.ts's `endedInHour`), and the
   *  gameweek the table is after: that one when the league scored it, else null (`tableAfterOf`). */
  orders: v.array(v.object({ ended: v.union(v.number(), v.null()), tableAfter: v.union(v.number(), v.null()), teams: waiverOrderTeams })),
  /** Whether the league's draft is over: before it, claims, drops and pickups are refused (S08.1). */
  drafted: v.boolean(),
  /** When the free agent window last opened (`windowOpenedAt`), or null before it ever has. */
  windowOpenedAt: v.union(v.number(), v.null()),
  /** The runs' times, the deadlines and which gameweeks are under way, for the hour (waiverClock.ts). */
  clock: heldWaiverClock,
  /** Whether a run is still failing after its retries, so managers see "Waivers delayed" (S08.23). */
  delayed: v.boolean(),
});
export type HeldWaivers = Infer<typeof heldWaivers>;

/** The league's waivers as Claims shows them at a minute (runsAhead.ts's `waiversAt`). */
export type WaiversView = Pick<HeldWaivers, "type" | "drafted" | "delayed"> & {
  /** Every team, first in the order first, with its place and points in the table. */
  teams: Infer<typeof waiverOrderTeams>;
  /** The next time each of the league's runs is made, soonest first, UK time as the rules set it,
   *  with the gameweek whose lock it may fall in, so may be skipped, or null when it surely won't. */
  runs: RunAhead[];
  /** Whether it is in the lock, from a deadline until the gameweek's last match is over. */
  locked: boolean;
  /** Whether free agents can be picked up now, the lock aside. */
  windowOpen: boolean;
  /** The deadline that shuts the window open now or next to open, or null with none set: the next
   *  deadline, unless the window is shut and its first run may fall in that deadline's gameweek's
   *  lock, when it is the deadline after (#1488). */
  windowShuts: { gameweek: number; at: number } | null;
  /** The gameweek whose end works the order out again: the one under way in the lock, else the next
   *  deadline's; null with neither. */
  resetsAfter: number | null;
  /** The gameweek whose end left the table the places and points are from, or null when none of
   *  the league's has ended, everyone on 0 (#4527). */
  tableAfter: number | null;
};

/** The gameweek the table is after once `ended` is the season's latest ended: the latest up to it
 *  the league scored, as scoring asks (`scoredSinceMade`), or null with none, everyone on 0 (#4527,
 *  #4715). A league made after a gameweek's deadline, or whose scoring starts later, never scored it. */
function tableAfterOf(league: Doc<"leagues">, deadlines: LeagueDeadlines, ended: number | null, count: number): number | null {
  if (ended === null) return null;
  const scored = [...deadlines].filter(([gameweek, deadline]) => gameweek <= ended && deadline !== null && scoredSinceMade(league, gameweek, deadline, count));
  return scored.length === 0 ? null : Math.max(...scored.map(([gameweek]) => gameweek));
}

/** The league's waivers for any minute of the hour starting at `hour`, for anyone in it (Craig,
 *  6 Nov 2026, on #1200: "Everyone sees the whole order"): the waiver order with each team's table
 *  place, and the times the next runs and the free agent window are judged by at the screen's
 *  minute (runsAhead.ts's `waiversAt`). It takes the hour, never the minute, so it isn't run again,
 *  uncached, every minute (#2008); it runs again when a run, a deadline, a score or the order
 *  changes, as before. */
export const ofLeague = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: heldWaivers,
  handler: async (ctx, { leagueId, hour }): Promise<HeldWaivers> => {
    const { league, team } = await memberOf(ctx, leagueId);
    const season = await seasonRules(ctx, leagueId);
    const deadlines = await leagueDeadlines(ctx, leagueId);
    // By the hour's start: a switch of type at a deadline in the hour shows from the next, in the
    // lock, when no claim can be made.
    const state = await orderStateAt(ctx, league, season, deadlines, hour);
    const clock = await waiverClockOf(ctx, leagueId, season, deadlines, hour);
    const names = new Map((await teamsOf(ctx, leagueId)).map(({ _id, name }) => [_id, name]));
    const draftOrder = await draftOrderIn(ctx, league);
    const count = await seasonGameweekCount(ctx);
    // Each table is read once: it orders the teams under reverse table order and gives each its
    // place and points, so the list reads in order.
    const orders = await Promise.all(
      endedInHour(deadlines, clock.underWay, hour).map(async (ended) => {
        const read = await waiverTable(ctx, league, season, draftOrder, ended);
        const { table } = read;
        const order = await orderNow(ctx, league, season, state, ended, read);
        const teams = order.map((teamId) => {
          const place = table.findIndex(({ team }) => team === teamId);
          const name = names.get(teamId);
          if (place === -1 || name === undefined) throw new Error(`League ${leagueId}'s waiver order names team ${teamId}, which its ${place === -1 ? "table" : "teams"} doesn't hold`);
          return { teamId, name, yours: teamId === team?._id, tablePlace: place + 1, points: table[place].points };
        });
        return { ended, tableAfter: tableAfterOf(league, deadlines, ended, count), teams };
      }),
    );
    const held = await waiverOrderRow(ctx, leagueId);
    return {
      type: state.type,
      orders,
      drafted: await draftIsOver(ctx, leagueId),
      windowOpenedAt: await windowOpenedAt(ctx, leagueId),
      clock,
      delayed: held?.delayedRun !== undefined,
    };
  },
});
