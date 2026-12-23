import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { draftHasStarted, draftIsOver } from "../draft/draftRow";
import { latestBegun } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { scheduleHeartbeat, timedJobsOn } from "../heartbeats/heartbeat";
import { leagueOpens } from "../leagues/leagueOpens";
import { pickFirstLineupAgain } from "../lineup/lineups";
import { positionedIn } from "../positions/playerLines";
import { historyOf, rulesSince, seasonRules } from "../rules/rulesHistory";
import { checkAgainAt, forgetChecks, leaguesDue, NEVER_DUE } from "../leagues/leagueChecks";
import { tellShortlistersCleared } from "../scouting/shortlist";
import { groupedBy } from "../shared/groupedBy";
import { hasLeft, playerByCode } from "../shared/players";
import { readOnce } from "../shared/readOnce";
import { startOfMinute } from "../shared/time";
import { limitsReader } from "../squads/squads";
import { heldAmong, leagueOffers } from "../trades/tradeClose";
import { outOfReach, report, tryClaim, type Run } from "./claimTrial";
import { waiverOrderRow } from "./orderSwitch";
import { claimedName, leagueClaims } from "./waiverClaims";
import { latestEnded, runInWaiverLock } from "./waiverLock";
import { orderNow, orderStateKept, windowShutSince, winnersNow, withWinnersLast, wonBy } from "./waiverOrder";
import { waiverRowsIn } from "./waiverPlayers";
import { CHECK_MS, FIRST_RUN_WITHIN_MS, latestRunAt, nextWaiverCheck, WAIVER_CHECK_EVERY, wasRunTime } from "./waiverTimes";

// The waiver run (#1198, spec/08 Waivers and free agency). At each of the league's run times
// (waiverTimes.ts) every player on waivers whose 24 hours are up is claimed in the waiver order
// (waiverOrder.ts): the team at the top has its first claim still standing tried; one that
// succeeds sends the team to the bottom for the rest of the run and after, and one that fails is
// gone, its manager told why, and the team's next is tried (claimTrial.ts). A player nobody claims
// is a free agent straight after, and each manager whose shortlist holds him is told
// (../scouting/shortlist.ts). A run that falls from the deadline until the gameweek's last match
// is over, or while the draft is live, is skipped. A run is judged at its own time however late it is
// made: a claim put in after its minute is never tried in it, and ends with it if its player goes
// (`S08.39`). One internal
// function, `run`, makes a run, every claim or none; the cron here retries it (waiverRunRetries.ts).
// At each deadline, as the free agent window shuts, every free agent goes back on waivers, so the
// next run hands him out by the waiver order (`putBackOnWaivers`; Craig, 11 Nov 2026, #1478).

/** Each team's claims still to be tried, in its own order. */
type Queues = Map<Id<"teams">, Doc<"waiverClaims">[]>;

/** The claims in by the run's own time, `at`, and those put in since, while the run was late,
 *  which it never tries (`S08.39`). By the minute each was put in, as the screens judge the clock:
 *  one in the run time's own minute is in time. */
async function claimsBy(ctx: QueryCtx, leagueId: Id<"leagues">, at: number) {
  const claims = await leagueClaims(ctx, leagueId);
  const isIn = ({ _creationTime }: Doc<"waiverClaims">) => startOfMinute(_creationTime) <= at;
  return { inTime: claims.filter(isIn), since: claims.filter((claim) => !isIn(claim)) };
}

/** The claims the run settles: every one but those for a player whose 24 hours aren't up. */
function dueClaims(run: Run, claims: readonly Doc<"waiverClaims">[], onWaivers: readonly Doc<"waiverPlayers">[]): Doc<"waiverClaims">[] {
  const waiting = new Set(onWaivers.filter(({ claimableFrom }) => claimableFrom > run.at).map(({ playerCode }) => playerCode));
  return claims.filter(({ playerCode }) => !waiting.has(playerCode));
}

/** The claims the run tries, by team: every one due and in time.
 *  One for a player no longer on waivers at all, taken by the commissioner say, fails as another
 *  team's, or quietly if its own team holds him. */
function claimQueues(run: Run, inTime: readonly Doc<"waiverClaims">[], onWaivers: readonly Doc<"waiverPlayers">[]): Queues {
  return groupedBy(dueClaims(run, inTime, onWaivers), ({ teamId }) => teamId);
}

/** Tries the claims in the waiver order, a team that wins one going to the bottom, until none is
 *  left: the winners that now count, the latest last, and the teams that won at this run. It
 *  empties `queues`, but for a team no longer in the league, whose claims are never tried. */
async function playClaims(
  ctx: MutationCtx,
  run: Run,
  queues: Queues,
  startOrder: Id<"teams">[],
  startWinners: Id<"teams">[],
): Promise<{ winners: Id<"teams">[]; wonNow: Set<Id<"teams">> }> {
  let order = startOrder;
  let winners = startWinners;
  const wonNow = new Set<Id<"teams">>();
  for (;;) {
    const team = order.find((teamId) => (queues.get(teamId)?.length ?? 0) > 0);
    if (team === undefined) break;
    const queue = queues.get(team) ?? [];
    for (let claim = queue.shift(); claim !== undefined; claim = queue.shift()) {
      const tried = await tryClaim(ctx, run, claim);
      await ctx.db.delete("waiverClaims", claim._id);
      await report(ctx, run, claim, tried);
      if (tried.won) {
        winners = wonBy(winners, team);
        order = withWinnersLast(order, [team]);
        wonNow.add(team);
        break;
      }
    }
  }
  return { winners, wonNow };
}

/** Clears what the run leaves: the claims never tried, and the players nobody won, free agents now,
 *  each manager whose shortlist holds one told. The due claims `late` for the run end here,
 *  each manager told: his player went to another team or is a free agent now (`S08.39`). */
async function tidyUp(ctx: MutationCtx, run: Run, queues: Queues, order: readonly Id<"teams">[], late: readonly Doc<"waiverClaims">[]): Promise<void> {
  // A claim for a team no longer in the league is never tried: it goes with its team.
  for (const [teamId, queue] of queues) {
    if (!order.includes(teamId)) for (const claim of queue) await ctx.db.delete("waiverClaims", claim._id);
  }
  for (const claim of late) {
    await ctx.db.delete("waiverClaims", claim._id);
    if (order.includes(claim.teamId)) await report(ctx, run, claim, { won: false, ...((await outOfReach(ctx, run, claim)) ?? { why: "late" }) });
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
 *  is over (#1326). Run waivers now makes one with `at` its moment (waiverRunNow.ts, `S08.31`). */
export async function runWaivers(ctx: MutationCtx, leagueId: Id<"leagues">, at: number): Promise<void> {
  const league = await ctx.db.get("leagues", leagueId);
  const held = await waiverOrderRow(ctx, leagueId);
  if (league === null || !leagueOpens(league) || (held !== null && at <= held.ranAt)) return;
  const season = await seasonRules(ctx, leagueId);
  const now = Date.now();
  const deadlines = await leagueDeadlines(ctx, leagueId);
  // A run skipped in the lock keeps the winners: they stay at the bottom until the gameweek ends.
  const gameweek = await latestEnded(ctx, deadlines, now);
  const state = await orderStateKept(ctx, league, season, deadlines, at);
  const startWinners = winnersNow(state.type, state.held, gameweek);
  // A skipped run keeps the last made one's moment: the window opens only with a made run.
  const save = (winners: Id<"teams">[], madeAt = held?.madeAt) =>
    held === null
      ? ctx.db.insert("waiverOrders", { leagueId, winners, gameweek, ranAt: at, madeAt })
      : ctx.db.patch("waiverOrders", held._id, { winners, gameweek, ranAt: at, madeAt, delayedRun: undefined });
  if (!(await draftIsOver(ctx, leagueId)) || (await runInWaiverLock(ctx, deadlines, now, at))) {
    await save(startWinners);
    return;
  }

  const onWaivers = await waiverRowsIn(ctx, leagueId);
  // By the run's own time, not the moment it executes: the cron may fire minutes late, and a player
  // whose 24 hours end in those minutes is the next run's, as his claims were told (spec/08).
  const due = onWaivers.filter(({ claimableFrom }) => claimableFrom <= at);
  const offers = await leagueOffers(ctx, league._id);
  const run: Run = {
    league,
    limits: await limitsReader(ctx, league._id, season.sinceBegun(latestBegun(deadlines, at)).squad),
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
  const { inTime, since } = await claimsBy(ctx, leagueId, at);
  const queues = claimQueues(run, inTime, onWaivers);
  const order = await orderNow(ctx, league, season, state, gameweek);
  const { winners, wonNow } = await playClaims(ctx, run, queues, order, startWinners);
  // Each team that won picks its first lineup again once, from its squad after all its claims: the
  // run is one transaction, so nobody sees a lineup between them, and once per claim won read
  // too much for a busy run (#1538).
  for (const teamId of wonNow) await pickFirstLineupAgain(ctx, leagueId, teamId);
  await tidyUp(ctx, run, queues, order, dueClaims(run, since, onWaivers));
  await save(winners, at);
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

/** Starts the run if its latest run time came unrun and was one then (`wasRunTime`), a league never run only if it came since the last check;
 *  first, its draft over and its window shut since a deadline, free agents go back on waivers, in the run's tries if any (waiverRunRetries.ts). */
export const runLeagueDue = internalMutation({
  // `now` is passed only by an e2e test, to run as if it were then (../e2e/runJobNow.ts).
  args: { leagueId: v.id("leagues"), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, now = Date.now() }) => {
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
    const history = await historyOf(ctx, leagueId);
    const runs = rulesSince(history, leagueId, latestBegun(deadlines, now)).waivers.runs;
    const at = latestRunAt(runs, now);
    const runNow = at !== null && wasRunTime(history, leagueId, deadlines, at) && (held === null ? at > now - FIRST_RUN_WITHIN_MS : at > held.ranAt);
    const backFrom = drafted ? shut : null;
    if (runNow) await ctx.scheduler.runAfter(0, internal.waivers.waiverRunRetries.runWithRetries, { leagueId, at, backFrom });
    else if (backFrom !== null) await ctx.scheduler.runAfter(0, internal.waivers.backOnWaivers.putBackOnWaivers, { leagueId, deadline: backFrom });
    // Work started, or free agents waiting on a draft under way, is looked at again next pass, as
    // before #1998; a draft not yet started wakes the league as it starts (../draft/draftStart.ts).
    const waiting = drafted || runNow || (backDue && (await draftHasStarted(ctx, leagueId)));
    await checkAgainAt(ctx, leagueId, "waivers", waiting ? now + CHECK_MS : nextWaiverCheck(runs, deadlines, now));
    return null;
  },
});
