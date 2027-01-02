import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { LeaguePositionsNow } from "../positions/playerLines";
import { clubRecord, leaguePosition } from "../schema";
import { hasLeft, playerById, type Clubs } from "../football/clubs/players";
import { flagOf, playerFlagShape } from "../shared/playerAvailability";
import { pickName, unheldTradedWords } from "./tradeWords";

// A player in a trade as the Trades screen shows him (#383; docs/design/approved/trades): name,
// main position and club only, whether he has left (S12.4) and whether he can play (S05.58). Split from tradeScreen.ts, so its open offers and closedOffers.ts's
// closed ones show him alike; My team's History and League home's news name theirs so
// too, with no flag (`movedPlayer`).

/** A player as a list of past moves names him (squads/teamTransactions.ts, home/leagueNews.ts). */
export const movedPlayer = v.object({
  playerId: v.number(),
  name: v.string(),
  /** His main position now; null while no feed has named one. */
  position: v.union(leaguePosition, v.null()),
  club: clubRecord,
  /** He has left the Premier League, so is shown as "left" (S12.4, S04.6). */
  gone: v.boolean(),
});

/** A player in a trade: with his flag, out or doubtful, which every screen that names him shows
 *  (S05.58, S08.55). */
export const tradedPlayer = movedPlayer.extend({ flag: playerFlagShape });
export type TradedPlayer = Infer<typeof tradedPlayer>;

/** A pick trade's picks, each as its letters name it; null for a players' trade. */
export const namedPicks = v.union(v.object({ gives: v.string(), gets: v.string() }), v.null());

/** The name of team `teamId`, from the league's teams: one an offer names is always there, so
 *  missing, it throws, `what` naming the row that named it. */
export function teamNameIn(teams: readonly Doc<"teams">[], teamId: Id<"teams">, what: string): string {
  const team = teams.find((each) => each._id === teamId);
  if (team === undefined) throw new Error(`${what} names team ${teamId}, which isn't in its league`);
  return team.name;
}

/** A player as a list of past moves names him; null for one the football sync doesn't hold. */
export async function movedShown(ctx: QueryCtx, code: number, positionsOf: LeaguePositionsNow, clubOf: Clubs): Promise<Infer<typeof movedPlayer> | null> {
  const player = await playerById(ctx, code);
  return player === null ? null : named(player, positionsOf, clubOf);
}

/** A player as the Trades screen shows him; null for one the football sync doesn't hold. */
export async function shownPlayer(ctx: QueryCtx, code: number, positionsOf: LeaguePositionsNow, clubOf: Clubs): Promise<TradedPlayer | null> {
  const player = await playerById(ctx, code);
  return player === null ? null : { ...(await named(player, positionsOf, clubOf)), flag: await flagOf(ctx, player) };
}

const named = async (player: Doc<"players">, positionsOf: LeaguePositionsNow, clubOf: Clubs) => ({
  playerId: player.playerId,
  name: player.name,
  position: (await positionsOf(player.playerId))[0] ?? null,
  club: await clubOf(player.clubId),
  gone: hasLeft(player),
});

/** A traded player as the screen shows him: an offer names only players the sync holds (tradeWords.ts). */
export async function tradedShown(
  ctx: QueryCtx,
  code: number,
  positionsOf: LeaguePositionsNow,
  clubOf: Clubs,
): Promise<TradedPlayer> {
  const shown = await shownPlayer(ctx, code, positionsOf, clubOf);
  if (shown === null) throw new Error(unheldTradedWords(code));
  return shown;
}

/** An offer's players each way and its picks, as the screen shows them. */
export async function termsShown(
  ctx: QueryCtx,
  offer: Doc<"tradeOffers">,
  positionsOf: LeaguePositionsNow,
  clubOf: Clubs,
) {
  const shown = (codes: readonly number[]) =>
    Promise.all(
      codes.map((code) => tradedShown(ctx, code, positionsOf, clubOf)),
    );
  return {
    gives: await shown(offer.gives),
    gets: await shown(offer.gets),
    picks:
      offer.picks === undefined
        ? null
        : {
            gives: await pickName(ctx, offer.picks.gives),
            gets: await pickName(ctx, offer.picks.gets),
          },
  };
}
