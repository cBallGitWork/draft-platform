import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { draftHasStarted, draftIsOver, draftOf } from "../draft/draftRow";
import { latestBegun } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { scheduleHeartbeat, timedJobsOn } from "../heartbeats/heartbeat";
import { leagueOpens } from "../leagues/leagueOpens";
import { lineupAfterSigning, type Swap } from "../shared/signedIn";
import { positionedIn } from "../positions/playerLines";
import { seasonRules } from "../rules/rulesHistory";
import { checkAgainAt, forgetChecks, leaguesDue, NEVER_DUE } from "../leagues/leagueChecks";
import { tellShortlistersCleared } from "../scouting/shortlist";
import { orTell } from "../shared/errors";
import { groupedBy } from "../shared/groupedBy";
import { hasLeft, playerByCode } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import { limitsReader } from "../squads/squads";
import { squadRulesAt } from "../shared/squadRulesNow";
import { heldAmong, leagueOffers } from "../trades/tradeClose";
import { report, tryClaim, type Run } from "./claimTrial";
import { waiverOrderRow } from "./orderSwitch";
import { unmadeRunAt } from "../shared/runsAhead";
import { claimedName, leagueClaims } from "./claimRows";
import { unmadeTimesOf } from "./waiverClock";
import { latestEnded, runInWaiverLock } from "./waiverLock";
import { orderNow, orderStateKept, windowShutSince, winnersNow, withWinnersLast, wonBy } from "./waiverOrder";
import { bidLine } from "./waiverEmailWords";
import { waiverRowsIn } from "./waiverPlayers";
import { CHECK_MS, nextWaiverCheck, WAIVER_CHECK_EVERY } from "./waiverTimes";

// The waiver run (#1198, spec/08 Waivers and free agency). At each of the league's run times
// (waiverTimes.ts) every player on waivers whose 24 hours are up is claimed in the waiver order
// (waiverOrder.ts): the team at the top has its first claim still standing tried; one that
// succeeds sends the team to the bottom for the rest of the run and after, and one that fails is
// gone, its manager told why, and the team's next is tried (claimTrial.ts). A player nobody claims
// is a free agent straight after, and each manager whose shortlist holds him is told
// (../scouting/shortlist.ts). A run that falls from the deadline until the gameweek's last match
// is over, or while the draft is live, is skipped. The cron may make a run minutes late, and bids
// on its players are refused from the end of its minute until it is made (waiverClaims.ts, `S08.39`).
// One internal function, `run`, makes a run, every claim or none; the cron here retries it
// (waiverRunRetries.ts). At each deadline, as the free agent window shuts, every free agent goes back
// on waivers, so the next run hands him out by the waiver order (`putBackOnWaivers`; Craig, 11 Nov
// 2026, #1478).

/** Each team's claims still to be tried, in its own order. */
type Queues = Map<Id<"teams">, Doc<"waiverClaims">[]>;

/** The claims the run tries, by team: every one but those for a player whose 24 hours aren't up.
 *  One for a player no longer on waivers at all, taken by the commissioner say, fails as another
 *  team's, or quietly if its own team holds him. */
async function claimQueues(ctx: QueryCtx, run: Run, onWaivers: readonly Doc<"waiverPlayers">[]): Promise<Queues> {
  const waiting = new Set(onWaivers.filter(({ claimableFrom }) => claimableFrom > run.at).map(({ playerCode }) => playerCode));
  const claims = (await leagueClaims(ctx, run.league._id)).filter(({ playerCode }) => !waiting.has(playerCode));
  return groupedBy(claims, ({ teamId }) => teamId);
}

/** How one bid went, as the results email says it to the manager who put it in. */
type BidTold = { to: string; line: string };

/** Tries the claims in the waiver order, a team that wins one going to the bottom, until none is
 *  left: the winners that now count, the latest last, the teams that won at this run, each with the
 *  men it dropped for the men it won, in order, and how each bid went, for whom (one that failed quietly left out). It
 *  empties `queues`, but for a team no longer in the league, whose claims are never tried. */
async function playClaims(
  ctx: MutationCtx,
  run: Run,
  queues: Queues,
  startOrder: Id<"teams">[],
  startWinners: Id<"teams">[],
): Promise<{ winners: Id<"teams">[]; wonNow: Map<Id<"teams">, Swap[]>; bids: BidTold[] }> {
  let order = startOrder;
  let winners = startWinners;
  const wonNow = new Map<Id<"teams">, Swap[]>();
  const bids: BidTold[] = [];
  for (;;) {
    const team = order.find((teamId) => (queues.get(teamId)?.length ?? 0) > 0);
    if (team === undefined) break;
    const queue = queues.get(team) ?? [];
    for (let claim = queue.shift(); claim !== undefined; claim = queue.shift()) {
      const tried = await tryClaim(ctx, run, claim);
      await ctx.db.delete("waiverClaims", claim._id);
      const result = await report(ctx, run, claim, tried);
      if (result !== null) bids.push({ to: claim.by, line: bidLine(result) });
      if (tried.won) {
        winners = wonBy(winners, team);
        order = withWinnersLast(order, [team]);
        const swap = claim.dropCode === null ? [] : [{ signed: claim.playerCode, dropped: claim.dropCode }];
        wonNow.set(team, [...(wonNow.get(team) ?? []), ...swap]);
        break;
      }
    }
  }
  return { winners, wonNow, bids };
}

/** Clears what the run leaves: the claims never tried, and the players nobody won, free agents now,
 *  each manager whose shortlist holds one told. */
async function tidyUp(ctx: MutationCtx, run: Run, queues: Queues, order: readonly Id<"teams">[]): Promise<void> {
  // A claim for a team no longer in the league is never tried: it goes with its team.
  for (const [teamId, queue] of queues) {
    if (!order.includes(teamId)) for (const claim of queue) await ctx.db.delete("waiverClaims", claim._id);
  }
  for (const row of run.claimable.values()) await ctx.db.delete("waiverPlayers", row._id);
  // A player who has left the Premier League comes off waivers too, but is never called a free
  // agent: the cleared letter leaves him out (Craig, 11 Nov 2026, #1469).
  const freeAgents: number[] = [];
  for (const code of run.claimable.keys()) {
    const player = await run.playerOf(code);
    if (player === null || !hasLeft(player)) freeAgents.push(code);
  }
  await tellShortlistersCleared(ctx, run.league, freeAgents);
}

/** Runs the league's waivers for its run time `at`, once: skipped in the lock or until the draft
 *  is over (#1326). Run waivers now makes one with `at` its moment (waiverRunNow.ts, `S08.31`).
 *  Returns how many claims were due, none when skipped. */
export async function runWaivers(ctx: MutationCtx, leagueId: Id<"leagues">, at: number): Promise<number> {
  const league = await ctx.db.get("leagues", leagueId);
  const held = await waiverOrderRow(ctx, leagueId);
  if (league === null || !leagueOpens(league) || (held !== null && at <= held.ranAt)) return 0;
  const season = await seasonRules(ctx, leagueId);
  const now = Date.now();
  const deadlines = await leagueDeadlines(ctx, leagueId);
  // A run skipped in the lock keeps the winners: they stay at the bottom until the gameweek ends.
  const gameweek = await latestEnded(ctx, leagueId, deadlines, now);
  const state = await orderStateKept(ctx, league, season, deadlines, at);
  const startWinners = winnersNow(state.type, state.held, gameweek);
  // A skipped run keeps the last made one's moment: the window opens only with a made run.
  const save = (winners: Id<"teams">[], madeAt = held?.madeAt) =>
    held === null
      ? ctx.db.insert("waiverOrders", { leagueId, winners, gameweek, ranAt: at, madeAt })
      : ctx.db.patch("waiverOrders", held._id, { winners, gameweek, ranAt: at, madeAt, delayedRun: undefined });
  if (!(await draftIsOver(ctx, leagueId)) || (await runInWaiverLock(ctx, leagueId, deadlines, now, at))) {
    await save(startWinners);
    return 0;
  }

  const onWaivers = await waiverRowsIn(ctx, leagueId);
  // By the run's own time, not the moment it executes: the cron may fire minutes late, and a player
  // whose 24 hours end in those minutes is the next run's, as his claims were told (spec/08).
  const due = onWaivers.filter(({ claimableFrom }) => claimableFrom <= at);
  const offers = await leagueOffers(ctx, league._id);
  const run: Run = {
    league,
    limits: await limitsReader(ctx, league._id, squadRulesAt(await draftOf(ctx, leagueId), deadlines, at, season.sinceBegun(latestBegun(deadlines, at)))),
    deadlines,
    now,
    at,
    claimable: new Map(due.map((row) => [row.playerCode, row])),
    held: heldAmong(offers),
    offers: new Set(offers),
    squads: new Map(),
    playerOf: readOnce((code: number) => playerByCode(ctx, code)),
    nameOf: readOnce((code: number) => claimedName(ctx, code)),
    positioned: await positionedIn(ctx, leagueId),
  };
  const queues = await claimQueues(ctx, run, onWaivers);
  const claimsIn = [...queues.values()].reduce((count, queue) => count + queue.length, 0);
  const order = await orderNow(ctx, league, season, state, gameweek);
  const { winners, wonNow, bids } = await playClaims(ctx, run, queues, order, startWinners);
  // Each team that won has its lineup seen to once, from its squad after all its claims: the
  // run is one transaction, so nobody sees a lineup between them, and once per claim won read
  // too much for a busy run (#1538).
  for (const [teamId, swaps] of wonNow) await lineupAfterSigning(ctx, leagueId, teamId, swaps);
  await tidyUp(ctx, run, queues, order);
  await save(winners, at);
  // One email to each manager who had a bid (spec/11 S11.1; waiverEmails.ts).
  if (bids.length === 0) return claimsIn;
  const managers = [...groupedBy(bids, ({ to }) => to)].map(([to, his]) => ({ to, lines: his.map(({ line }) => line) }));
  await ctx.scheduler.runAfter(0, internal.waivers.waiverEmails.emailResults, { leagueName: league.name, managers });
  return claimsIn;
}

/** Runs the league's waivers for its run time `at`, unless already run for it: every claim or none (waiverRunRetries.ts). */
export const run = internalMutation({
  args: { leagueId: v.id("leagues"), at: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, at }) => {
    await runWaivers(ctx, leagueId, at);
    return null;
  },
});

/** The cron's: asks each league due a look (../leagues/leagueChecks.ts, #1998) to start what is due in it (`runLeagueDue`) in its own transaction (#1762). */
export const runDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!timedJobsOn()) return null;
    for (const leagueId of await leaguesDue(ctx, "waivers", Date.now())) {
      await ctx.scheduler.runAfter(0, internal.waivers.waiverRun.runLeagueDue, { leagueId });
    }
    await scheduleHeartbeat(ctx, "waiverRuns", WAIVER_CHECK_EVERY);
    return null;
  },
});

/** The league's look (`startLeagueDue`), whole or not at all. One that fails on an error is told in
 *  another job (`startFailed`; errors.ts `orTell`), and looked at again next pass, still due. */
export const runLeagueDue = internalMutation({
  // `now` is passed only by an e2e test, to run as if it were then (../e2e/runJobNow.ts).
  args: { leagueId: v.id("leagues"), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, now = Date.now() }) => {
    await orTell(
      `League ${leagueId}'s waivers couldn't be checked for a run due`,
      () => ctx.runMutation(internal.waivers.waiverRun.startLeagueDue, { leagueId, now }),
      (error) => ctx.scheduler.runAfter(0, internal.waivers.waiverRunRetries.startFailed, { leagueId, error }),
    );
    return null;
  },
});

/** Starts the league's run still to be made, if any (runsAhead.ts's `unmadeRunAt`);
 *  first, its draft over and its window shut since a deadline, free agents go back on waivers, in the run's tries if any (waiverRunRetries.ts). */
export const startLeagueDue = internalMutation({
  args: { leagueId: v.id("leagues"), now: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, now }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) {
      await forgetChecks(ctx, leagueId);
      return null;
    }
    // A league frozen for deletion waits for an undo, which wakes it.
    if (!leagueOpens(league)) {
      await checkAgainAt(ctx, leagueId, "waivers", NEVER_DUE);
      return null;
    }
    const held = await waiverOrderRow(ctx, leagueId);
    const deadlines = await leagueDeadlines(ctx, leagueId);
    const shut = await windowShutSince(ctx, leagueId, deadlines, now);
    const backDue = shut !== null && held?.backOnWaivers !== shut;
    const drafted = backDue && (await draftIsOver(ctx, leagueId));
    const season = await seasonRules(ctx, leagueId);
    const at = unmadeRunAt(await unmadeTimesOf(ctx, leagueId, season, deadlines), now);
    const backFrom = drafted ? shut : null;
    if (at !== null) await ctx.scheduler.runAfter(0, internal.waivers.waiverRunRetries.runWithRetries, { leagueId, at, backFrom });
    else if (backFrom !== null) await ctx.scheduler.runAfter(0, internal.waivers.backOnWaivers.putBackOnWaivers, { leagueId, deadline: backFrom });
    // Work started, or free agents waiting on a draft under way, is looked at again next pass, as
    // before #1998; a draft not yet started wakes the league as it starts (../draft/draftStart.ts).
    const waiting = drafted || at !== null || (backDue && (await draftHasStarted(ctx, leagueId)));
    await checkAgainAt(ctx, leagueId, "waivers", waiting ? now + CHECK_MS : nextWaiverCheck(season.sinceBegun(latestBegun(deadlines, now)).waivers.runs, deadlines, now));
    return null;
  },
});
