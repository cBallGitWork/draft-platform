import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { knownOnJoining } from "../positions/positionWarnings";

// The one way onto a team: an assign, a move, a trade, a free agent pickup and a waiver claim each
// join here, so a rule about joining is written once. Only a draft pick still writes the same two
// steps itself (../draft/draftPicks.ts `placePick`). What else a squad change owes stays with its
// caller (squads.ts).

type Joining = Pick<Doc<"squadPlayers">, "leagueId" | "teamId" | "playerCode" | "pickedUpAt">;

/** Puts a player no team holds on a team, last in its order, any position already flagged or
 *  lost kept as known to it (#1615). `pickedUpAt` is for a free agent pickup alone. */
export async function joinSquad(ctx: MutationCtx, joining: Joining): Promise<void> {
  await ctx.db.insert("squadPlayers", joining);
  await knownOnJoining(ctx, joining.leagueId, joining.teamId, joining.playerCode);
}

/** Puts the player on another team in his league, as a move or a trade does: a new row, so he joins
 *  last in its order (#2037), on no number of its own (spec/05 Squad numbers), and never its
 *  free-agent pickup, so its drop sends him to waivers (#1479). */
export async function joinAnother(ctx: MutationCtx, { _id, leagueId, playerCode }: Doc<"squadPlayers">, teamId: Id<"teams">): Promise<void> {
  await ctx.db.delete("squadPlayers", _id);
  await joinSquad(ctx, { leagueId, teamId, playerCode });
}
