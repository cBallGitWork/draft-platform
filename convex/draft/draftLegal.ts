import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { MinimumAreasNow } from "../positions/playerPositions";
import type { Position } from "../positions/positionTables";
import { heldPlayerByCode } from "../football/clubs/players";
import { squadOf } from "../squads/squadPlace";
import { draftedPositionsIn, picksLeftOf, type StartedDraft, type Turn } from "./draftRow";
import { whyNotLegal, type DraftPlayer, type NotLegal } from "./legalPlayers";

// Which players a team may legally take as its next pick, read from the league (spec/04, The
// picks; #1090): the rule itself is legalPlayers.ts's. The pick (draftPicks.ts) and the draft
// room's greyed-out list (draftPlayers.ts) both ask it, so the two never disagree.

/** Why `teamId` may not take a player as its next pick, under the squad rules the draft started
 *  under, with `picksLeft` picks still to make counting this one, a legal finish from the
 *  `undrafted` and enough of them left for the other teams' minimums (S04.35); null when it may,
 *  each player's areas for the minimums read through `minimumAreasOf`. The pick and the draft room's
 *  greyed-out list both ask it. */
export async function whyNotLegalFor(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  started: StartedDraft,
  teamId: Id<"teams">,
  picksLeft: number,
  undrafted: readonly Doc<"players">[],
  minimumAreasOf: MinimumAreasNow,
): Promise<(player: Doc<"players">) => Promise<NotLegal | null>> {
  const asDraftPlayer = async ({ clubCode, code }: Doc<"players">, positions?: Position[]): Promise<DraftPlayer> => ({
    clubCode,
    areas: await minimumAreasOf(code, positions),
  });
  // His squad counts each player it drafted at the positions he had then (#1484).
  const drafted = await draftedPositionsIn(ctx, leagueId);
  const squadNow = async (of: Id<"teams">) =>
    Promise.all(
      (await squadOf(ctx, of)).map(async ({ playerCode }) =>
        asDraftPlayer(await heldPlayerByCode(ctx, playerCode, `Player ${playerCode}, drafted by team ${of}, isn't in the football data`), drafted.get(playerCode)),
      ),
    );
  // With no area minimums the other teams need no one, so their squads aren't read.
  const others = started.squad.minimumByArea === null ? [] : started.teamIds.filter((each) => each !== teamId);
  const [squad, ...otherSquads] = await Promise.all([teamId, ...others].map(squadNow));
  const why = whyNotLegal(squad, picksLeft, started.squad, await Promise.all(undrafted.map((each) => asDraftPlayer(each))), otherSquads);
  return async (player) => why(await asDraftPlayer(player));
}

/** `whyNotLegalFor` the team on the clock, with the picks it has left counting this one. */
export async function whyNotForTurn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  draft: Doc<"drafts">,
  started: StartedDraft,
  turn: Turn,
  undrafted: readonly Doc<"players">[],
  minimumAreasOf: MinimumAreasNow,
): Promise<(player: Doc<"players">) => Promise<NotLegal | null>> {
  return whyNotLegalFor(ctx, leagueId, started, turn.team, await picksLeftOf(ctx, draft, started, turn.team), undrafted, minimumAreasOf);
}
