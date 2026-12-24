import { v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { pickWords } from "../mail/tradeLetterWords";
import type { tradedSide } from "../schema";
import { takeShown } from "../shared/cappedRead";
import { seasonStartAt } from "../shared/time";
import { namedPicks, tradedPlayer, type TradedPlayer } from "./tradedPlayers";

// The Trades screen's finished deals (`S08.43`; #3796): the manager's team's trades that went
// through this season, newest first, from the `tradeMade` event each files (tradeReview.ts).

/** The most finished trades the screen shows, to and from the team together, as Closed offers'
 *  `CLOSED_READ_MOST`: Claude's sizing. Past it the oldest are left out, and the read logs so. */
export const FINISHED_READ_MOST = 50;

export const finishedTrade = v.object({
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

/** The team's trades that went through since the season `now` falls in began, newest first, each
 *  team named as it was then. `shown` shows a player as the screen does. */
export async function finishedTradesOf(
  ctx: QueryCtx,
  teamId: Id<"teams">,
  now: number,
  shown: (code: number) => Promise<TradedPlayer>,
): Promise<FinishedTrade[]> {
  const since = seasonStartAt(now);
  const [from, to] = await Promise.all([
    takeShown(
      ctx.db
        .query("leagueEvents")
        .withIndex("by_fromTeamId_and_kind_and_at", (q) =>
          q.eq("event.fromTeamId", teamId).eq("event.kind", "tradeMade").gte("at", since),
        )
        .order("desc"),
      FINISHED_READ_MOST,
    ),
    takeShown(
      ctx.db
        .query("leagueEvents")
        .withIndex("by_toTeamId_and_kind_and_at", (q) =>
          q.eq("event.toTeamId", teamId).eq("event.kind", "tradeMade").gte("at", since),
        )
        .order("desc"),
      FINISHED_READ_MOST,
    ),
  ]);
  const all = [...from.rows, ...to.rows].sort((one, other) => other.at - one.at);
  if (from.more || to.more || all.length > FINISHED_READ_MOST) {
    console.warn(`Team ${teamId} has made over ${FINISHED_READ_MOST} trades this season: the oldest aren't shown`);
  }
  const trades = all.slice(0, FINISHED_READ_MOST).flatMap((row) => (row.event.kind === "tradeMade" ? [{ ...row, event: row.event }] : []));
  return Promise.all(
    trades.map(async ({ _id, at, event }) => {
      const gives = pickOf(event.gives);
      const gets = pickOf(event.gets);
      return {
        eventId: _id,
        fromTeamId: event.fromTeamId,
        fromTeamName: event.fromTeamName,
        toTeamId: event.toTeamId,
        toTeamName: event.toTeamName,
        gives: await Promise.all(event.gives.players.map(({ playerCode }) => shown(playerCode))),
        gets: await Promise.all(event.gets.players.map(({ playerCode }) => shown(playerCode))),
        picks: gives === null || gets === null ? null : { gives, gets },
        at,
      };
    }),
  );
}
