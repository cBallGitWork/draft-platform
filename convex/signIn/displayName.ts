import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { DISPLAY_NAME_MAX } from "../leagues/leagueLimits";
import { leaguesOf } from "../leagues/myLeagues";
import { displayNameOf } from "../mail/letterWords";
import { wholeLeague } from "../mail/letters";
import { callerEmail, refuse } from "../shared/leagueAccess";
import { firstCharacters, nameKey, typedName } from "../shared/typedText";
import { displayNameRefusals } from "./displayNameWords";

// Each person's one display name across all their leagues (spec/25 S25.2): it starts as the part
// of their email before the @ (S16.11), and they change it on the Account page. It differs from
// everyone else's in each of their leagues; one that clashes when they join gets a number (S25.3).

const rowOf = (ctx: QueryCtx, email: string) =>
  ctx.db
    .query("displayNames")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

/** What `email` is called: their own name, or the part of their email before the @. */
export async function nameOf(ctx: QueryCtx, email: string): Promise<string> {
  return (await rowOf(ctx, email))?.name ?? displayNameOf(email);
}

/** The display name shown under `team`'s name wherever a team appears (S25.12): its manager's,
 *  or null while it has none. */
export const managerNameOf = async (ctx: QueryCtx, team: Doc<"teams">): Promise<string | null> =>
  team.managerEmail === undefined ? null : nameOf(ctx, team.managerEmail);

/** Each of `teams`' managerNameOf, by team. */
export async function managerNamesOf(ctx: QueryCtx, teams: readonly Doc<"teams">[]): Promise<Map<Id<"teams">, string | null>> {
  return new Map(await Promise.all(teams.map(async (team) => [team._id, await managerNameOf(ctx, team)] as const)));
}

async function keep(ctx: MutationCtx, email: string, name: string): Promise<void> {
  const row = await rowOf(ctx, email);
  if (!row) await ctx.db.insert("displayNames", { email, name });
  else if (row.name !== name) await ctx.db.patch("displayNames", row._id, { name });
}

/** The names, as `nameKey` compares them, of everyone but `email` in `leagues`. */
async function namesBeside(ctx: QueryCtx, email: string, leagues: Doc<"leagues">[]): Promise<Set<string>> {
  const others = new Set(
    (await Promise.all(leagues.map((league) => wholeLeague(ctx, league)))).flat().filter((other) => other !== email),
  );
  return new Set(await Promise.all([...others].map(async (other) => nameKey(await nameOf(ctx, other)))));
}

/** The leagues `email` has a part in. */
async function leaguesIn(ctx: QueryCtx, email: string): Promise<Doc<"leagues">[]> {
  const { leagues } = await leaguesOf(ctx, email);
  const rows = await Promise.all(leagues.filter(({ roles }) => roles.length > 0).map(({ leagueId }) => ctx.db.get("leagues", leagueId)));
  return rows.filter((league) => league !== null);
}

/** `email` has just joined `league`: when their name is someone else's there, a number goes on
 *  it, the first free in all their leagues, "craig2" (S25.3). */
export async function nameOnJoining(ctx: MutationCtx, league: Doc<"leagues">, email: string): Promise<void> {
  const name = await nameOf(ctx, email);
  if (!(await namesBeside(ctx, email, [league])).has(nameKey(name))) return;
  const taken = await namesBeside(ctx, email, [league, ...(await leaguesIn(ctx, email))]);
  for (let number = 2; ; number += 1) {
    const numbered = firstCharacters(name, DISPLAY_NAME_MAX - String(number).length) + number;
    if (!taken.has(nameKey(numbered))) return keep(ctx, email, numbered);
  }
}

/** The signed-in person changes their display name, everywhere at once (S25.2): 1 to
 *  DISPLAY_NAME_MAX characters, refused when it is anyone else's in any of their leagues (S25.3). */
export const change = mutation({
  args: { name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = await callerEmail(ctx);
    const name = typedName(args.name, DISPLAY_NAME_MAX, displayNameRefusals);
    if ((await namesBeside(ctx, email, await leaguesIn(ctx, email))).has(nameKey(name))) refuse(displayNameRefusals.taken(name));
    await keep(ctx, email, name);
    return null;
  },
});
