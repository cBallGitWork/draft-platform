import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { placeDraftPick } from "../lineup/draftPickLineup";
import { adminEmail } from "../signIn/allowedEmails";
import { fileEvent } from "../mail/letters";
import { cardLinesIn, positionedIn } from "../positions/playerLines";
import { playerPositionsNow, positionsNow } from "../positions/playerPositions";
import { knownOnJoining } from "../positions/positionWarnings";
import { managerOf, playerOrRefuse, refuse, runnerOf, teamIn } from "../shared/leagueAccess";
import { hasLeft } from "../football/clubs/players";
import { takeAllOrThrow } from "../shared/cappedRead";
import { availabilityFrom, flagFrom, isInjured } from "../shared/playerAvailability";
import { isTestManager } from "../shared/testManagers";
import { LISTED_PLAYERS_MOST } from "../scouting/playersList";
import { SECOND_MS } from "../shared/time";
import { placeOf } from "../squads/squadPlace";
import { squadRefusals } from "../squads/squads";
import { autoPickHead, autoPickOrder } from "./autoPickOrder";
import { autoPickAt, cancelClockJob, orPause, PICK_GAP_MS, picksAtClockStart, ranOutInBreak, restartAfterBreak, scheduleAutoPick, startClock } from "./draftClock";
import { checkForTurn, whyNotForTurn } from "./draftLegal";
import { dropUpNext, tellPickedFor, tellUpNext } from "./draftLetters";
import { heldListsOf } from "./draftLists";
import { draftRulesNow, pickSecondsNow } from "./draftPickTime";
import { draftRanking } from "./draftRanking";
import { draftOf, lastPickIn, liveClockOf, turnNow, undoWindowOpen, type StartedDraft, type Turn } from "./draftRow";
import { afterTimeout, choseAutoPick, timeoutEffect } from "./draftTimeouts";
import { lastSeasonPoints } from "../stats/lastSeason";
import { offWaivers } from "../waivers/waiverPlayers";
import { pickableIn } from "./undrafted";

// Making a pick (spec/04, The picks; #1090). The manager whose team is on the clock picks a player
// it may legally take (draftLegal.ts, under the squad rules the draft started under, leaving a
// legal finish from the players still undrafted), and he joins its
// squad as a commissioner's assignment does: his squad row, a `playerDrafted` event, and the
// team's first lineup picked again; but with no Mail letter, for any pick (Craig, 4 Nov 2026, on
// #1091: "we dont need mail for that and each pick"). The turn moves on by the snake
// (snakeOrder.ts), the next pick's clock starting 10 seconds later (draftClock.ts), its manager
// told he is up next, and once the last pick's 10 seconds are up the draft is over (pickWindow.ts
// `endDraft`), which the whole league is told (draftLetters.ts; #1102). When a clock runs out, or at once
// for a team with no manager, the draft picks for the team (`autoPick`; #1091).
// Greying out always leaves a legal pick, so a team with none is an error, not the end of its draft
// (Craig, 4 Nov 2026, on #1090). Auto-pick takes by the team's queue, the admin's ranking and last
// season's points (autoPickOrder.ts; #1094). The commissioner can make the pick for any team on the
// clock (`pickFor`) and undo the last pick (draftCommissioner.ts; #1095). A manager can undo his
// own pick for 10 seconds after making it, and nobody picks until they are up; the draft ends only
// after its last pick's 10 seconds (pickWindow.ts; Craig, 4 Nov 2026, on #1090; #1458).

/** The seconds a pick can be undone in, before the next clock starts. */
const undoSeconds = PICK_GAP_MS / SECOND_MS;

/** Why a pick is refused, in the words the manager is shown. */
export const pickRefusals = {
  notStarted: "The draft hasn't started.",
  over: "The draft is over.",
  paused: "The draft is paused.",
  notYourTurn: (teamName: string) => `It isn't your pick: ${teamName} is on the clock.`,
  alreadyPicked: (teamName: string) => `${teamName} has already picked.`,
  taken: (name: string, teamName: string) => `${name} is already on ${teamName}.`,
  noPosition: (name: string) => `${name} has no position yet.`,
  breaksSquadRules: (name: string) => `${name} would leave your squad unable to meet the league's squad rules.`,
  leavesOthersShort: (name: string) => `${name} would leave another team unable to meet the league's squad rules.`,
  undoing: `The last pick can still be undone: the next clock starts once its ${undoSeconds} seconds are up.`,
  allPicked: "Every pick is made: the draft ends in a few seconds.",
  noOwnPick: "You have no pick of your own to undo.",
  undoOver: `Your ${undoSeconds} seconds to undo that pick are up.`,
  tooLateAuto: (name: string) => `Too late: auto-pick took ${name} for you.`,
  tooLateFor: (name: string) => `Too late: the commissioner took ${name} for you.`,
  tooLateOwn: (name: string) => `Too late: you've already picked ${name} with that pick.`,
  notThisPick: "That pick isn't on the clock: the draft has moved on.",
  notOnAutoPick: "You aren't on auto-pick.",
  onAutoPick: "You're already on auto-pick.",
};

/** The player the manager picks, or the refusal: there is no such player, he has left the Premier
 *  League, or a team in the league already holds him. */
async function pickable(ctx: QueryCtx, leagueId: Id<"leagues">, playerId: number): Promise<Doc<"players">> {
  const player = await playerOrRefuse(ctx, playerId);
  if (hasLeft(player)) refuse(squadRefusals.playerGone(player.name));
  const place = await placeOf(ctx, leagueId, playerId);
  if (place !== null) refuse(pickRefusals.taken(player.name, (await teamIn(ctx, leagueId, place.teamId)).name));
  return player;
}

/** How a pick was made, besides who by: `auto` for one the draft made, `timeout` for one it made
 *  when a managed team's clock ran out, `pausedAt` for one the commissioner made while the draft was
 *  paused, whose next clock waits for him to resume, and `own` for one its manager made himself,
 *  with the time his clock had left and whether it was a full clock. */
type Placed = { auto?: true; timeout?: Doc<"draftPicks">["timeout"]; pausedAt?: number; own?: Doc<"draftPicks">["own"] };

/** `player` joins the squad of `team`, on the clock, as its pick, filed as `by`'s, and the next
 *  pick's clock starts PICK_GAP_MS from now, its manager told he is up next: after a manager's own
 *  pick only as it starts, when the pick can no longer be undone (Craig, 11 Nov 2026, on #1458).
 *  After a seeded bot's own auto-pick, on staging alone, it starts at once (spec/20 S20.49).
 *  After the last pick the draft ends when the next clock would start (pickWindow.ts `endDraft`).
 *  The pick's own "you're up next" letter goes from Mail (S04.77). */
async function placePick(ctx: MutationCtx, league: Doc<"leagues">, turn: Turn, team: Doc<"teams">, player: Doc<"players">, by: string, { auto, timeout, pausedAt, own }: Placed = {}): Promise<void> {
  const leagueId = league._id;
  const now = Date.now();
  const positions = await (await positionsNow(ctx, leagueId))(player.playerId);
  await ctx.db.insert("draftPicks", { leagueId, pick: turn.pick, teamId: team._id, playerId: player.playerId, at: now, positions, ...(auto && { auto }), ...(timeout && { timeout }), ...(own && { own }) });
  await ctx.db.insert("squadPlayers", { leagueId, teamId: team._id, playerId: player.playerId });
  await knownOnJoining(ctx, leagueId, team._id, player.playerId);
  await offWaivers(ctx, leagueId, player.playerId);
  await fileEvent(ctx, leagueId, by, { kind: "playerDrafted", playerId: player.playerId, playerName: player.name, teamId: team._id, teamName: team.name });
  await placeDraftPick(ctx, leagueId, team._id, player.playerId);
  await dropUpNext(ctx, leagueId, turn.pick);
  const gap = auto && isTestManager(team.managerEmail) ? 0 : PICK_GAP_MS;
  const next = await startClock(ctx, leagueId, turn.pick, now + gap, await pickSecondsNow(ctx, leagueId), { pausedAt, ...(own && { upNext: true as const }) });
  if (next !== null && own === undefined) await tellUpNext(ctx, league, next);
}

/** The time `draft`'s clock has left at `now`, for the pick its manager makes then: all of it before
 *  it starts. */
function leftOnTheClock(draft: Doc<"drafts">, now: number): number {
  const clock = liveClockOf(draft);
  return Math.max(0, clock.endsAt - Math.max(now, clock.startsAt));
}

/** The refusal for a pick sent for `pick` once that pick is made for `team`, by auto-pick, the
 *  commissioner or its manager himself, so he is told what happened (spec/04, The picks, S04.20);
 *  nothing when it isn't made yet, or was made for another team. */
async function tooLate(ctx: QueryCtx, leagueId: Id<"leagues">, team: Doc<"teams">, pick: number): Promise<void> {
  const made = await ctx.db
    .query("draftPicks")
    .withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId).eq("pick", pick))
    .unique();
  if (made === null || made.teamId !== team._id) return;
  const { name } = await playerOrRefuse(ctx, made.playerId);
  if (made.auto) refuse(pickRefusals.tooLateAuto(name));
  refuse(made.own === undefined ? pickRefusals.tooLateFor(name) : pickRefusals.tooLateOwn(name));
}

/** The manager of the team on the clock picks a player for `pick`, the turn he saw on the clock, and
 *  the player joins its squad and the turn moves on. A pick counts only for the turn it was made
 *  for: once that turn has passed it is refused, saying what happened to it, even when his next turn
 *  is on the clock and the player is free (spec/04, The picks, S04.20). Also refused before the draft
 *  starts, once every pick is made, while it is paused (draftPause.ts) and while the last pick can
 *  still be undone, to anyone but the manager on the clock, and for a player who isn't there to take
 *  or would break the team's squad rules. */
export const makePick = mutation({
  args: { leagueId: v.id("leagues"), pick: v.number(), playerId: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick, playerId }) => {
    const { email, league, team } = await managerOf(ctx, leagueId);
    await tooLate(ctx, leagueId, team, pick);
    const { draft, started, turn } = await liveTurn(ctx, leagueId);
    if (draft.clock?.paused !== undefined) refuse(pickRefusals.paused);
    if (turn.team !== team._id) refuse(pickRefusals.notYourTurn((await teamIn(ctx, leagueId, turn.team)).name));
    if (turn.pick !== pick) refuse(pickRefusals.notThisPick);
    const now = Date.now();
    if (undoWindowOpen(draft, await lastPickIn(ctx, leagueId), now)) refuse(pickRefusals.undoing);
    const player = await legalPick(ctx, leagueId, draft, started, turn, playerId);
    const own = { leftMs: leftOnTheClock(draft, now), ...(draft.clock?.fullClock && { fullClock: true as const }) };
    await cancelClockJob(ctx, draft.clock);
    await placePick(ctx, league, turn, team, player, email, { own });
    return null;
  },
});

/** The league's started draft and the pick on its clock, or the refusal: it hasn't started, every
 *  pick is made, or it is over. */
async function liveTurn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<{ draft: Doc<"drafts">; started: StartedDraft; turn: Turn }> {
  const draft = (await draftOf(ctx, leagueId)) ?? refuse(pickRefusals.notStarted);
  const started = draft.started ?? refuse(pickRefusals.notStarted);
  const turn = (await turnNow(ctx, draft)) ?? refuse(draft.clock?.closing ? pickRefusals.allPicked : pickRefusals.over);
  return { draft, started, turn };
}

/** The player the team on the clock picks, or the refusal: he isn't there to take, has no position
 *  yet (`S04.34`), would break the team's squad rules, or is needed by another team (`S04.35`). */
async function legalPick(ctx: QueryCtx, leagueId: Id<"leagues">, draft: Doc<"drafts">, started: StartedDraft, turn: Turn, playerId: number): Promise<Doc<"players">> {
  const player = await pickable(ctx, leagueId, playerId);
  const lookup = await playerPositionsNow(ctx, leagueId);
  const positioned = await positionedIn(ctx, leagueId, lookup);
  if (!(await positioned(player.playerId))) refuse(pickRefusals.noPosition(player.name));
  const whyNot = await whyNotForTurn(ctx, leagueId, draft, started, turn, await pickableIn(ctx, leagueId, positioned), lookup);
  const why = await whyNot(player);
  if (why !== null) refuse(why === "othersShort" ? pickRefusals.leavesOthersShort(player.name) : pickRefusals.breaksSquadRules(player.name));
  return player;
}

/** The commissioner makes the pick for the team on the clock, any team, with a manager or none, "incase
 *  a manger hops on a flight or something" (Craig, 5 Nov 2026; #1095). It is filed as his, never
 *  counts as that team's timeout, and the whole league is told (draftLetters.ts). While the draft is
 *  paused it stays paused, and the next pick's clock starts when he resumes (Craig, 5 Nov 2026).
 *  Refused to anyone who doesn't run the league, before the draft starts, once every pick is made,
 *  while a manager can still undo the last pick, for a player who isn't there to take or would
 *  break the team's squad rules, and when `teamId` or `pick`, the turn he saw, is no longer on the
 *  clock: the team picked, or was picked for, before his pick arrived, so his pick never lands on the
 *  next team (Craig, 11 Nov 2026, on #1477), nor on the same team's next turn (S04.20). */
export const pickFor = mutation({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams"), pick: v.number(), playerId: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, teamId, pick, playerId }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const { draft, started, turn } = await liveTurn(ctx, leagueId);
    const team = await teamIn(ctx, leagueId, teamId);
    if (turn.team !== team._id) refuse(pickRefusals.alreadyPicked(team.name));
    if (turn.pick !== pick) refuse(pickRefusals.notThisPick);
    if (undoWindowOpen(draft, await lastPickIn(ctx, leagueId), Date.now())) refuse(pickRefusals.undoing);
    const player = await legalPick(ctx, leagueId, draft, started, turn, playerId);
    await cancelClockJob(ctx, draft.clock);
    await placePick(ctx, league, turn, team, player, email, { pausedAt: draft.clock?.paused === undefined ? undefined : Date.now() });
    await tellPickedFor(ctx, league, email, { pick: turn.pick, playerName: player.name, teamName: team.name });
    return null;
  },
});

/** The player auto-pick takes for the team on the clock: the first in its order (autoPickOrder.ts),
 *  after the queue those who fill a place its squad is short of first (S04.75, S04.78) and a third keeper last,
 *  still in the Premier League, held by no team in the league, with a position (`S04.34`), whom the
 *  team may legally take. None is an error: greying out always leaves a legal pick (#1090). */
async function autoPickFor(ctx: QueryCtx, leagueId: Id<"leagues">, draft: Doc<"drafts">, started: StartedDraft, turn: Turn): Promise<Doc<"players">> {
  const lookup = await playerPositionsNow(ctx, leagueId);
  const { positionsOf } = lookup;
  const players = await pickableIn(ctx, leagueId, await positionedIn(ctx, leagueId, lookup));
  const { whyNot, needs: needsOf } = await checkForTurn(ctx, leagueId, draft, started, turn, players, lookup);
  const lists = await heldListsOf(ctx, turn.team);
  const ranked = (await draftRanking(ctx))?.players.map(({ playerId }) => playerId) ?? [];
  const injured = await injuredOf(ctx, players);
  const needs = needsOf();
  const byCode = new Map(players.map((player) => [player.playerId, player]));
  // Last season's points are read for every player, so only once the queue and the ranking, which
  // open the order whatever the points, hold no legal pick (#4991).
  const head = autoPickHead(players, lists, ranked, injured, needs);
  const rest = async () => autoPickOrder(players, lists, ranked, await lastSeasonPoints(ctx, positionsOf, await cardLinesIn(ctx, leagueId, lookup)), injured, needs).slice(head.length);
  for (const part of [async () => head, rest])
    for (const code of await part()) {
      const player = byCode.get(code)!;
      if ((await whyNot(player)) === null) return player;
    }
  throw new Error(`League ${leagueId}'s pick ${turn.pick} has no legal player left for team ${turn.team}`);
}

/** The codes of those of `players` with the red cross (S04.46), the admin's settings read once for
 *  them all: a pick walks the whole list, and Convex caps what one change may read. */
async function injuredOf(ctx: QueryCtx, players: readonly Doc<"players">[]): Promise<number[]> {
  const tooMany = `More than ${LISTED_PLAYERS_MOST} availability settings are held, so auto-pick can't tell who is injured`;
  const settings = new Map((await takeAllOrThrow(ctx.db.query("availabilitySettings"), LISTED_PLAYERS_MOST, tooMany)).map((row) => [row.playerId, row]));
  return players.filter((player) => isInjured(flagFrom(player, availabilityFrom(player, settings.get(player.playerId) ?? null)))).map(({ playerId }) => playerId);
}

/** The draft picks for the team on the clock: when its clock runs out, whether or not its manager is
 *  online (Craig, 4 Nov 2026, on #1091), or as its clock starts for a team with no manager. The
 *  pick is filed as its manager's, or the commissioner's for a team with none. For a team with a
 *  manager whose clock ran out it is one of its timeouts, against the league's limit now
 *  (draftTimeouts.ts); one made as its clock starts isn't. Does nothing once
 *  `pick` is no longer on the clock: its team picked, or the league is gone. Scheduled at once for a
 *  team that has since gained a manager or taken control back, it waits for the clock's end. A clock
 *  that ran out while the site was down gets no pick: it restarts in full (`restartAfterBreak`; S04.22).
 *  One that fails on an error pauses the draft (draftClock.ts `orPause`; S04.36). */
export const autoPick = internalMutation({
  args: { leagueId: v.id("leagues"), pick: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick }) => {
    await orPause(ctx, "autoPick", leagueId, pick, () => ctx.runMutation(internal.draft.draftPicks.makeAutoPick, { leagueId, pick }));
    return null;
  },
});

/** The pick `autoPick` makes, whole or not at all. */
export const makeAutoPick = internalMutation({
  args: { leagueId: v.id("leagues"), pick: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick }) => {
    const [league, draft] = await Promise.all([ctx.db.get("leagues", leagueId), draftOf(ctx, leagueId)]);
    const started = draft?.started;
    if (league === null || started === undefined || draft?.clock?.pick !== pick || draft.clock.paused !== undefined) return null;
    const turn = await turnNow(ctx, draft);
    if (turn?.pick !== pick) return null;
    const team = await teamIn(ctx, leagueId, turn.team);
    if (Date.now() < autoPickAt(draft, draft.clock, team)) {
      // Scheduled at once, but since then a manager took the team over or took control back, or the
      // commissioner's undo put this pick back on its full clock: the clock runs out first. This job
      // is the clock's own, so the clock goes without it: cancelling it would cancel the new one too.
      await scheduleAutoPick(ctx, draft, { ...draft.clock, job: undefined }, team);
      return null;
    }
    if (ranOutInBreak(draft, draft.clock, team)) {
      await restartAfterBreak(ctx, leagueId, draft.clock);
      return null;
    }
    const player = await autoPickFor(ctx, leagueId, draft, started, turn);
    let timeout: Placed["timeout"];
    // Only a clock that ran out is a timeout: a pick made as its clock starts isn't (#1460), and a
    // manager who chose auto-pick keeps his count as it is (Craig, 5 Nov 2026, on #1100).
    if (team.managerEmail !== undefined && !choseAutoPick(draft.timeouts, team._id) && !picksAtClockStart(draft, draft.clock, team)) {
      const limit = (await draftRulesNow(ctx, leagueId)).timeoutsBeforeAutoPick;
      const timeouts = afterTimeout(draft.timeouts, team._id, limit);
      timeout = timeoutEffect(draft.timeouts, timeouts, team._id);
      await ctx.db.patch("drafts", draft._id, { timeouts });
    }
    await placePick(ctx, league, turn, team, player, team.managerEmail ?? league.commissionerEmail ?? adminEmail(), { auto: true, timeout });
    return null;
  },
});
