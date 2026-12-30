import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { MOST_IN_SQUAD, overMostInSquad } from "../leagues/leagueLimits";
import { rulesInForceNow } from "../rules/rulesHistory";
import { managerOf, refuse, teamIn } from "../shared/leagueAccess";
import { squadCodes } from "../squads/squadPlace";
import { limitsReader, squadWarning } from "../squads/squads";
import { newlyBroken } from "../squads/limitsCompare";

// Each team's squad once a trade is made (spec/08 Trades; #383): the limits it would break, which
// warn, and the platform's most in a squad, which refuses. Split from tradeReview.ts.

export const squadFullRefusal = `A team holds at most ${MOST_IN_SQUAD} players.`;

/** Each team's squad limits broken by a trade, which warn only: what an offer answers with. */
export const teamWarnings = v.array(v.object({ teamId: v.id("teams"), teamName: v.string(), warnings: v.array(squadWarning) }));
export type TeamWarnings = Infer<typeof teamWarnings>;

/** Each team's squad as it would be once the trade is made, by code. */
export async function squadsAfter(ctx: QueryCtx, offer: Pick<Doc<"tradeOffers">, "fromTeamId" | "toTeamId" | "gives" | "gets">) {
  const after = async (teamId: Id<"teams">, out: readonly number[], into: readonly number[]) => [
    ...(await squadCodes(ctx, teamId)).filter((code) => !out.includes(code)),
    ...into,
  ];
  return [
    { teamId: offer.fromTeamId, codes: await after(offer.fromTeamId, offer.gives, offer.gets) },
    { teamId: offer.toTeamId, codes: await after(offer.toTeamId, offer.gets, offer.gives) },
  ];
}

/** The league's squad limits each team's squad would be pushed past once the trade is made, broken
 *  newly or further, which warn but don't stop it (spec/08, as an assignment's, spec/15), with the
 *  squad's codes after it. Never refuses. */
async function warningsAfter(ctx: QueryCtx, leagueId: Id<"leagues">, offer: Parameters<typeof squadsAfter>[1]) {
  const limitsBroken = await limitsReader(ctx, leagueId, (await rulesInForceNow(ctx, leagueId)).squad);
  return Promise.all(
    (await squadsAfter(ctx, offer)).map(async ({ teamId, codes }) => {
      const team = await teamIn(ctx, leagueId, teamId);
      const now = await squadCodes(ctx, teamId);
      const [before, after] = await Promise.all([limitsBroken(now), limitsBroken(codes)]);
      return { codes, side: { teamId, teamName: team.name, warnings: newlyBroken(before, after) } };
    }),
  );
}

/** `warningsAfter`'s, refused past the platform's most in a squad: what a trade offered or accepted
 *  answers with. */
export async function tradeWarnings(ctx: QueryCtx, leagueId: Id<"leagues">, offer: Parameters<typeof squadsAfter>[1]) {
  const sides = await warningsAfter(ctx, leagueId, offer);
  if (sides.some(({ codes }) => overMostInSquad(codes))) refuse(squadFullRefusal);
  return sides.map(({ side }) => side);
}

/** The warnings an offer of the players New offer has ticked would answer with, before it is sent
 *  (S08.21; #4514), his own squad's first. A tick no longer in its squad is left out, and a squad
 *  past the platform's most is never refused here, so the screen holds while he ticks; sending is. */
export const ofTicks = query({
  args: { leagueId: v.id("leagues"), toTeamId: v.id("teams"), gives: v.array(v.number()), gets: v.array(v.number()) },
  returns: teamWarnings,
  handler: async (ctx, { leagueId, toTeamId, gives, gets }) => {
    const { team } = await managerOf(ctx, leagueId);
    await teamIn(ctx, leagueId, toTeamId);
    const stillIn = async (teamId: Id<"teams">, ticked: readonly number[]) =>
      (await squadCodes(ctx, teamId)).filter((code) => ticked.includes(code));
    const offer = { fromTeamId: team._id, toTeamId, gives: await stillIn(team._id, gives), gets: await stillIn(toTeamId, gets) };
    return (await warningsAfter(ctx, leagueId, offer)).map(({ side }) => side);
  },
});
