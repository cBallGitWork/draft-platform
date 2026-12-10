import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { positionedIn } from "../positions/playerLines";
import { playerPositionsNow, type PositionsNow } from "../positions/playerPositions";
import { positionRank } from "../positions/positionTables";
import { rulesInForceNow } from "../rules/rulesHistory";
import { squadMaximumOf } from "../rules/squadMaximums";
import { managerOf, teamsOf } from "../shared/leagueAccess";
import { clubsByCode, type Clubs } from "../shared/players";
import { closedOffer, closedOffersOf, type ClosedOffer } from "./closedOffers";
import type { ReviewWords } from "../mail/tradeLetterWords";
import {
  namedPicks,
  shownPlayer,
  teamNameIn,
  tradedPlayer,
  tradedShown,
  type TradedPlayer,
} from "./tradedPlayers";
import { tradesShutReason } from "./tradeShutWords";
import { squadCodes } from "../squads/squadPlace";
import { limitsBroken, squadWarning } from "../squads/squads";
import { newlyBroken } from "../squads/limitsCompare";
import { leagueOffers } from "./tradeClose";
import { pickName } from "./tradeWords";
import { pickHolders, tradablePick } from "./tradePicks";
import { inReviewAmong, managersAmong, namedReviewer, reviewUnder, screenReviewer, type Reviewer } from "./tradeReviewers";
import { onAutoTeam } from "../lineup/autoTeamSwitch";
import { offerCloses, tradeRulesOnceBegun, tradesShutOnceBegun } from "./tradeShut";
import type { TradesShut } from "./tradeShutWords";
import { begunInHour } from "./tradesAt";
import { gameweekDeadline } from "../gameweeks/nextGameweek";
import { tradePick } from "../schema";

// The Trades screen's read (#383; spec/12 Trades, its approved picture docs/design/approved/trades):
// the offers to and from the manager's team, open or in review, each with when it closes, who it
// waits on and the squad limits it would break for him; and every team's squad to make an offer
// from, a player held in a trade under review marked, and one with no position yet left off
// (`S08.37`).

export type { ClosedOffer, TradedPlayer };

export type { Reviewer };

/** An offer's part that moves with the clock, through the latest gameweek begun (tradesAt.ts). */
const offerAtMinute = v.object({
  /** While open, when it closes unanswered: the next deadline, `gameweek`'s at `at`; or, made in the
   *  trade deadline's gameweek, once that gameweek's last match is over, a time nobody knows ahead,
   *  so `at` is null (#1492). Null while no deadline is known, and once accepted. */
  closes: v.union(
    v.object({ gameweek: v.number(), at: v.union(v.number(), v.null()) }),
    v.null(),
  ),
  /** Who would review it once accepted, or reviews it now; null for nobody. */
  reviewer: v.union(screenReviewer, v.null()),
});

const heldOffer = v.object({
  offerId: v.id("tradeOffers"),
  fromTeamId: v.id("teams"),
  fromTeamName: v.string(),
  toTeamId: v.id("teams"),
  toTeamName: v.string(),
  /** The players going from `fromTeamId`, and those coming back. */
  gives: v.array(tradedPlayer),
  gets: v.array(tradedPlayer),
  picks: namedPicks,
  /** The same picks as offered, `teamId`'s pick in `round`, for a counter to start with (#1471);
   *  null for a players' trade. */
  pickTerms: v.union(v.object({ gives: tradePick, gets: tradePick }), v.null()),
  note: v.union(v.string(), v.null()),
  madeAt: v.number(),
  /** Null while it is open; once accepted, when its review ends. */
  reviewEndsAt: v.union(v.number(), v.null()),
  /** The league's squad limits the manager's own squad would be pushed past by it, newly or
   *  further, which warn only (spec/08, as an assignment's, spec/15). */
  warnings: v.array(squadWarning),
});
export type ScreenOffer = Infer<typeof heldOffer> & Infer<typeof offerAtMinute>;

const screenTeam = v.object({
  teamId: v.id("teams"),
  teamName: v.string(),
  /** On the auto team: no offer goes to or from it (spec/09). */
  onAutoTeam: v.boolean(),
  /** Its squad by position, then name, never a player with no position yet (`S08.37`); `held` is
   *  who reviews the trade a player is in while it is under review, null while he is free. */
  players: v.array(v.object({ ...tradedPlayer.fields, held: v.union(screenReviewer, v.null()) })),
  /** The draft picks it holds now, round by round, to trade before the draft starts (spec/04, The
   *  picks; #1096): `teamId`'s pick in `round`, `teamName` its team, its own or one traded to it;
   *  `held` as a player's. Empty once the draft starts, or with no rounds. */
  picks: v.array(tradablePick),
});
export type ScreenTeam = Infer<typeof screenTeam>;

const heldTrades = v.object({
  myTeamId: v.id("teams"),
  /** The most players the league's rules let a squad hold; null with no limit. */
  squadMaximum: v.union(v.number(), v.null()),
  /** Every team in the league, the manager's own first. */
  teams: v.array(screenTeam),
  /** Open or in review, oldest first, without their part that moves with the clock. */
  offers: v.array(heldOffer),
  /** Those that ended this season without going through, newest first (closedOffers.ts). */
  closed: v.array(closedOffer),
  /** The league's deadlines (null where none is known), to tell the latest gameweek begun at a minute. */
  gameweeks: v.array(gameweekDeadline),
  /** For each latest gameweek begun a minute of the hour can see (tradesAt.ts's `begunInHour`): why
   *  trades are shut then (tradeShut.ts), and each offer's part that moves with the clock, in order. */
  phases: v.array(
    v.object({ begun: v.union(v.number(), v.null()), shut: tradesShutReason, offers: v.array(offerAtMinute) }),
  ),
});
export type HeldTrades = Infer<typeof heldTrades>;

/** The Trades screen at a minute (tradesAt.ts's `tradesAt`). */
export type TradesView = Omit<HeldTrades, "offers" | "gameweeks" | "phases"> & {
  /** Why no trade can be offered or accepted now, or null while trades are open (tradeShut.ts). */
  shut: TradesShut;
  /** Open or in review, oldest first. */
  offers: ScreenOffer[];
};

/** The log line for a squad player the football sync doesn't hold, left off the Trades screen. */
export const missingPlayerLog = (teamName: string, code: number) =>
  `Trades screen: ${teamName}'s player ${code} isn't held by the football sync, so he isn't shown`;

/** Position, then name: a squad's order on the screen. */
const byPositionThenName = (one: TradedPlayer, other: TradedPlayer) =>
  positionRank(one.position) - positionRank(other.position) ||
  one.name.localeCompare(other.name);

/** An offer's players each way and its picks, as the screen shows them. */
export async function termsShown(
  ctx: QueryCtx,
  offer: Doc<"tradeOffers">,
  positionsOf: PositionsNow,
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

/** Who reviews the offer under `review`, as the screen names them. */
function reviewerNamed(
  league: Doc<"leagues">,
  review: ReviewWords | null,
): Reviewer | null {
  return review === null ? null : namedReviewer(league, review);
}

/** The Trades screen for the manager's team for any minute of the hour starting at `hour`, judged at
 *  the screen's minute (tradesAt.ts). It takes the hour, never the minute, so it isn't run again,
 *  uncached, every minute (#2008); it runs again when an offer, a squad, a rule or a score changes. */
export const ofMyTeam = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: heldTrades,
  handler: async (ctx, { leagueId, hour }): Promise<HeldTrades> => {
    const { league, team: mine } = await managerOf(ctx, leagueId);
    const rules = await rulesInForceNow(ctx, leagueId);
    const deadlines = await leagueDeadlines(ctx, leagueId);
    const lookup = await playerPositionsNow(ctx, leagueId);
    const { positionsOf } = lookup;
    const positioned = await positionedIn(ctx, leagueId, lookup);
    const clubOf = clubsByCode(ctx);
    const offers = await leagueOffers(ctx, leagueId);
    const inReview = inReviewAmong(league, offers);
    const heldBy = new Map(
      inReview.flatMap(({ offer, reviewer }) =>
        [...offer.gives, ...offer.gets].map((code) => [code, reviewer] as const),
      ),
    );
    const teams = await teamsOf(ctx, leagueId);
    const picksOf = await pickHolders(ctx, leagueId, teams, inReview);
    const squads = new Map<Id<"teams">, number[]>();
    for (const team of teams) squads.set(team._id, await squadCodes(ctx, team._id));
    const myCodes = squads.get(mine._id) ?? [];
    const myLimitsNow = await limitsBroken(
      ctx,
      leagueId,
      myCodes,
      rules.squad,
    );

    const shownTeams = await Promise.all(
      [mine, ...teams.filter((team) => team._id !== mine._id)].map(
        async (team) => {
          const players = await Promise.all(
            (squads.get(team._id) ?? []).map(async (code) => {
              if (!(await positioned(code))) return null;
              const shown = await shownPlayer(ctx, code, positionsOf, clubOf);
              if (shown === null) {
                console.warn(missingPlayerLog(team.name, code));
                return null;
              }
              return { ...shown, held: heldBy.get(code) ?? null };
            }),
          );
          const sorted = players
            .filter((player) => player !== null)
            .sort(byPositionThenName);
          return {
            teamId: team._id,
            teamName: team.name,
            onAutoTeam: onAutoTeam(team),
            players: sorted,
            picks: picksOf(team._id),
          };
        },
      ),
    );

    const myOffers = offers.filter(
      (offer) => offer.fromTeamId === mine._id || offer.toTeamId === mine._id,
    );
    const shownOffers = await Promise.all(
      myOffers.map(async (offer) => {
        const nameOf = (teamId: Id<"teams">) =>
          teamNameIn(teams, teamId, `Trade offer ${offer._id}`);
        const out = offer.fromTeamId === mine._id ? offer.gives : offer.gets;
        const into = offer.fromTeamId === mine._id ? offer.gets : offer.gives;
        const after = [
          ...myCodes.filter((code) => !out.includes(code)),
          ...into,
        ];
        return {
          offerId: offer._id,
          fromTeamId: offer.fromTeamId,
          fromTeamName: nameOf(offer.fromTeamId),
          toTeamId: offer.toTeamId,
          toTeamName: nameOf(offer.toTeamId),
          ...(await termsShown(ctx, offer, positionsOf, clubOf)),
          pickTerms: offer.picks ?? null,
          note: offer.note ?? null,
          madeAt: offer.madeAt,
          reviewEndsAt: offer.review?.endsAt ?? null,
          warnings: newlyBroken(
            myLimitsNow,
            await limitsBroken(ctx, leagueId, after, rules.squad),
          ),
        };
      }),
    );

    const phases = await Promise.all(
      begunInHour(deadlines, hour).map(async (begun) => {
        const { deadline, review } = await tradeRulesOnceBegun(ctx, leagueId, begun);
        return {
          begun,
          shut: await tradesShutOnceBegun(ctx, league, begun, deadline),
          offers: myOffers.map((offer) => ({
            closes: offer.review === undefined ? offerCloses(deadlines, offer.madeAt, deadline) : null,
            reviewer: reviewerNamed(
              league,
              offer.review === undefined ? reviewUnder(review, league, managersAmong(teams, offer)) : offer.review.reviewer,
            ),
          })),
        };
      }),
    );

    return {
      myTeamId: mine._id,
      squadMaximum: squadMaximumOf(rules),
      teams: shownTeams,
      offers: shownOffers,
      // A season begins on an hour's start (time.ts's `seasonStartAt`), so the hour's is its minutes'.
      closed: await closedOffersOf(ctx, mine._id, teams, hour, (code) =>
        tradedShown(ctx, code, positionsOf, clubOf),
      ),
      gameweeks: [...deadlines].map(([gameweek, deadline]) => ({ gameweek, deadline })),
      phases,
    };
  },
});
