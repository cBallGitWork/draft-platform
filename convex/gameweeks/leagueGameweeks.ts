import { v, type Infer } from "convex/values";
import { mutation, query } from "../_generated/server";
import { isLocked } from "./deadline";
import { memberOf, refuse, runnerOf } from "../shared/leagueAccess";
import { recordEvent } from "../mail/letters";
import { leagueDeadlineOf } from "./leagueDeadlines";
import { startAfterTick, startAfterUntick, startMovedOffAfter } from "./scoringStart";
import { seasonGameweekCount } from "./seasonGameweeks";
import {
  begunRefusal,
  isGameweek,
  isGameweekUsed,
  noKickoffRefusal,
  noSuchGameweek,
  seasonGameweeks,
  shownDeadline,
  unusedAfter,
  usedGameweeksOf,
} from "./usedGameweeks";

// The commissioner ticks the gameweeks the league plays, all its season's by default (#74; spec/13,
// Gameweeks). A gameweek has begun once the league's own deadline for it has passed, under the
// deadline rule in force in it (leagueDeadlines.ts's `leagueDeadlines`; #138), and from then on it
// can't be ticked or unticked; before gameweek 1 begins, every one can be, but the last ticked
// gameweek still to come can't be unticked, so the league always has one left to play (S13.12); a
// ticked gameweek with no deadline yet hasn't begun, so it counts. FPL's deadline plays no part
// (deadline.ts's `leagueDeadline` says why). Unticking the league's scoring start moves it to the
// next ticked gameweek (scoringStart.ts), and is refused when none comes after it (#4115); ticking
// it back moves the start back, unless it has been set by hand since (S04.50).

/** Why a change to the league's gameweeks was refused, as the commissioner is told it. */
export const gameweekRefusals = {
  notAGameweek: noSuchGameweek,
  begun: (gameweek: number) => begunRefusal(gameweek, "it can't be ticked or unticked"),
  noDeadline: (gameweek: number) => noKickoffRefusal(gameweek, "when its deadline falls or whether it has begun"),
  lastToCome: (gameweek: number) =>
    `Gameweek ${gameweek} is the last one the league has still to play, so it can't be unticked: the league would have no gameweeks left.`,
  startWithNoneAfter: (gameweek: number) =>
    `Scoring starts in gameweek ${gameweek} and the league plays no gameweek after it, so it can't be unticked: the league would never score. Move the start back first.`,
} as const;

const leagueGameweek = v.object({
  gameweek: v.number(),
  used: v.boolean(),
  deadline: shownDeadline,
});
export type LeagueGameweek = Infer<typeof leagueGameweek>;

/** The league's gameweeks, however many its season has (#1618), for League settings, which anyone in the league reads
 *  (S03.12). Whether one has begun is for the screen to work out from its deadline: a query doesn't
 *  read the clock. */
export const ofLeague = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(leagueGameweek),
  handler: async (ctx, { leagueId }) => {
    const { league } = await memberOf(ctx, leagueId);
    const deadlineIn = await leagueDeadlineOf(ctx, leagueId);
    const count = await seasonGameweekCount(ctx);
    return seasonGameweeks(count).map((gameweek) => ({
      gameweek,
      used: isGameweekUsed(league, gameweek, count),
      deadline: deadlineIn(gameweek),
    }));
  },
});

/** What a tick or untick's letter says of the scoring start, `from` as it was and `to` as it is now:
 *  where it moved to, or, for a gameweek ticked before a later start that stays, that start, so the
 *  letter doesn't say the gameweek counts (S04.50). */
function startNews(from: number | undefined, to: number | undefined, gameweek: number, used: boolean) {
  if (to !== from) return { startMovedTo: to };
  return used && to !== undefined && gameweek < to ? { startStaysAt: to } : {};
}

/** Ticks (`used`) or unticks one of the league's gameweeks, while it hasn't begun. */
export const setUsed = mutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number(), used: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek, used }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const count = await seasonGameweekCount(ctx);
    if (!isGameweek(gameweek, count)) refuse(gameweekRefusals.notAGameweek(gameweek, count));
    const deadlineIn = await leagueDeadlineOf(ctx, leagueId);
    const deadline = deadlineIn(gameweek);
    const now = Date.now();
    if (deadline === null) refuse(gameweekRefusals.noDeadline(gameweek));
    if (isLocked(deadline, now)) refuse(gameweekRefusals.begun(gameweek));
    if (isGameweekUsed(league, gameweek, count) === used) return null;
    const anotherToCome = usedGameweeksOf(league, count).some((each) => each !== gameweek && !isLocked(deadlineIn(each), now));
    if (!used && !anotherToCome) refuse(gameweekRefusals.lastToCome(gameweek));
    const scoringStart = used ? startAfterTick(league, gameweek) : startAfterUntick(league, gameweek, count);
    if (scoringStart === null) refuse(gameweekRefusals.startWithNoneAfter(gameweek));
    const startMovedOff = startMovedOffAfter(league, gameweek, used, scoringStart);
    await ctx.db.patch("leagues", leagueId, { unusedGameweeks: unusedAfter(league, gameweek, used), scoringStart, startMovedOff });
    await recordEvent(ctx, leagueId, email, { kind: "gameweekUsed", gameweek, used, ...startNews(league.scoringStart, scoringStart, gameweek, used) });
    return null;
  },
});
