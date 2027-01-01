import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { clubsByCode } from "../football/clubs/players";
import { pickWords } from "../mail/tradeLetterWords";
import { leaguePositionsNow } from "../positions/playerLines";
import type { tradedSide } from "../schema";
import { takeShown } from "../shared/cappedRead";
import { memberOf } from "../shared/leagueAccess";
import { readOnce } from "../shared/readOnce";
import { seasonStartOf } from "../shared/time";
import { namedPicks, tradedPlayer, tradedShown } from "./tradedPlayers";

// The Trades screen's finished deals (`S08.43`, `S08.56`; #3796): every team's trades that went
// through this season, newest first, from the `tradeMade` event each files (tradeReview.ts).

/** The most finished trades the screen shows, the whole league's together: Claude's sizing, twice
 *  Closed offers' `CLOSED_READ_MOST`, one team's. Past it the oldest are left out, and the read says so. */
export const FINISHED_READ_MOST = 100;

const finishedTrade = v.object({
  eventId: v.id("leagueEvents"),
  fromTeamId: v.id("teams"),
  fromTeamName: v.string(),
  toTeamId: v.id("teams"),
  toTeamName: v.string(),
  gives: v.array(tradedPlayer),
  gets: v.array(tradedPlayer),
  picks: namedPicks,
  at: v.number(),
});
export type FinishedTrade = Infer<typeof finishedTrade>;

/** A side's pick as Closed offers names one; a trade holding a pick holds one each way. */
const pickOf = ({ picks: [pick] }: Infer<typeof tradedSide>) => (pick === undefined ? null : pickWords(pick.round, pick.teamName));

const finishedTrades = v.object({
  rows: v.array(finishedTrade),
  /** Whether older ones this season were left out. */
  more: v.boolean(),
});
export type FinishedTrades = Infer<typeof finishedTrades>;

/** Every team's trades that went through in the season starting in `season`, newest first, each team
 *  named as it was then. Anyone in the league reads it, a commissioner with no team too, as the
 *  letter about a trade goes to them all (`S08.56`). A read of its own and by the season, never the
 *  hour, so it runs again only when a trade goes through or one of its men changes: an open Trades
 *  page costs its own league's few trades, however many leagues the site holds. */
export const ofLeague = query({
  args: { leagueId: v.id("leagues"), season: v.number() },
  returns: finishedTrades,
  handler: async (ctx, { leagueId, season }): Promise<FinishedTrades> => {
    await memberOf(ctx, leagueId);
    const { rows: made, more } = await takeShown(
      ctx.db
        .query("leagueEvents")
        .withIndex("by_leagueId_and_kind_and_at", (q) => q.eq("leagueId", leagueId).eq("event.kind", "tradeMade").gte("at", seasonStartOf(season)))
        .order("desc"),
      FINISHED_READ_MOST,
    );
    const positionsOf = await leaguePositionsNow(ctx, leagueId);
    const clubOf = clubsByCode(ctx);
    const shown = readOnce((code: number) => tradedShown(ctx, code, positionsOf, clubOf));
    const side = ({ players }: Infer<typeof tradedSide>) => Promise.all(players.map(({ playerCode }) => shown(playerCode)));
    const rows = await Promise.all(
      made.flatMap(({ _id, at, event }) => (event.kind === "tradeMade" ? [{ _id, at, event }] : [])).map(async ({ _id, at, event }) => {
        const gives = pickOf(event.gives);
        const gets = pickOf(event.gets);
        return {
          eventId: _id,
          fromTeamId: event.fromTeamId,
          fromTeamName: event.fromTeamName,
          toTeamId: event.toTeamId,
          toTeamName: event.toTeamName,
          gives: await side(event.gives),
          gets: await side(event.gets),
          picks: gives === null || gets === null ? null : { gives, gets },
          at,
        };
      }),
    );
    return { rows, more };
  },
});
