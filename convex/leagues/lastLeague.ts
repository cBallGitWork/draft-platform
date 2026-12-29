import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { callerEmail, refuse, refusals } from "../shared/leagueAccess";
import { leagueOpens } from "./leagueOpens";
import { leaguesOf, type LeagueSummary } from "./myLeagues";

// The league switcher (#76, spec/13, Several leagues): the app opens the league a person used
// last. It is kept on the server, by email, so it follows them to every device the next time the
// app opens there; a tab already open keeps its own (src/leagues/tabLeague.ts, #4456).

/** Having a part in a league is a role in it (`leaguesOf`), which the admin's override alone isn't. */
const hasPart = (league: LeagueSummary) => league.roles.length > 0;

/** Whether the person may be in the league: they have a part in it or run it, so the admin, the
 *  last resort for its draft's controls (S01.2), reaches a league he has no part in. */
const mayBeIn = (league: LeagueSummary) => hasPart(league) || league.powers.runs;

/** The leagues a person can be in and switch between, in `leagues`' order: those they may be in
 *  (`mayBeIn`) that open (`leagueOpens`). The one rule for the league the app is in, the
 *  switcher's list, which signIn/account:signedInAs sends (#207), and the leagues `switchTo` lets
 *  them switch to (#488). */
export const switchableLeagues = (leagues: readonly LeagueSummary[]): LeagueSummary[] =>
  leagues.filter((league) => mayBeIn(league) && leagueOpens(league));

const rememberedRow = (ctx: QueryCtx, email: string) =>
  ctx.db
    .query("lastLeagues")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

/** The league the app is in: the one used last while it is still among their `switchableLeagues`,
 *  or else the first by name they have a part in, or null when there is none. So the admin is in a
 *  league he has no part in only once he switches to it. `leagues` are theirs, by name
 *  (`leaguesOf`), the admin's partless ones among them. */
export async function currentLeagueOf(ctx: QueryCtx, email: string, leagues: readonly LeagueSummary[]): Promise<Id<"leagues"> | null> {
  const theirs = switchableLeagues(leagues);
  const remembered = await rememberedRow(ctx, email);
  const current = theirs.find((league) => league.leagueId === remembered?.leagueId) ?? theirs.find(hasPart);
  return current?.leagueId ?? null;
}

/** Called before the person gains a part in another league (a team, or running or helping run
 *  it): with no league saved yet, saves the one the app is in now, so the new league doesn't take
 *  over by sorting first by name (#4349). */
export async function keepCurrentLeague(ctx: MutationCtx, email: string): Promise<void> {
  if (await rememberedRow(ctx, email)) return;
  const current = await currentLeagueOf(ctx, email, (await leaguesOf(ctx, email)).leagues);
  if (current !== null) await ctx.db.insert("lastLeagues", { email, leagueId: current });
}

/** The person switches to one of the leagues their switcher lists, their `switchableLeagues`, which
 *  the app then opens until they switch again. Any other is refused: as being deleted when they
 *  may be in it and are shown that it is (`leaguesOf` shows it to its commissioner and the admin
 *  alone), and otherwise as one they aren't in. */
export const switchTo = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const email = await callerEmail(ctx);
    const { leagues } = await leaguesOf(ctx, email);
    if (!switchableLeagues(leagues).some((league) => league.leagueId === leagueId)) {
      const league = leagues.find((theirs) => theirs.leagueId === leagueId);
      refuse(league && mayBeIn(league) && !leagueOpens(league) ? refusals.beingDeleted : refusals.notInLeague);
    }

    await makeCurrent(ctx, email, leagueId);
    return null;
  },
});

/** Makes `leagueId` the league the app opens for `email` until they switch again: `switchTo`'s
 *  write, and taking up an invite's (S13.20). */
export async function makeCurrent(ctx: MutationCtx, email: string, leagueId: Id<"leagues">): Promise<void> {
  const remembered = await rememberedRow(ctx, email);
  if (!remembered) await ctx.db.insert("lastLeagues", { email, leagueId });
  else if (remembered.leagueId !== leagueId) await ctx.db.patch("lastLeagues", remembered._id, { leagueId });
}
