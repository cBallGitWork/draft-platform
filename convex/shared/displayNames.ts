import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { displayNameOf } from "../mail/letterWords";

// Reading each person's one display name (spec/25 S25.2), which ../signIn/displayName.ts keeps,
// for every feature that shows it: under a team's name wherever a team appears (S25.12).

/** `email`'s stored display name row, if they have one yet. */
export const displayNameRowOf = (ctx: QueryCtx, email: string) =>
  ctx.db
    .query("displayNames")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();

/** What `email` is called: their own name, or the part of their email before the @. */
export async function nameOf(ctx: QueryCtx, email: string): Promise<string> {
  return (await displayNameRowOf(ctx, email))?.name ?? displayNameOf(email);
}

/** The display name shown under `team`'s name wherever a team appears (S25.12): its manager's,
 *  or null while it has none. */
export const managerNameOf = async (ctx: QueryCtx, team: Doc<"teams">): Promise<string | null> =>
  team.managerEmail === undefined ? null : nameOf(ctx, team.managerEmail);

/** Each of `teams`' managerNameOf, by team. */
export async function managerNamesOf(ctx: QueryCtx, teams: readonly Doc<"teams">[]): Promise<Map<Id<"teams">, string | null>> {
  return new Map(await Promise.all(teams.map(async (team) => [team._id, await managerNameOf(ctx, team)] as const)));
}
