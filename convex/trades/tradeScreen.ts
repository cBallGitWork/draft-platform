import { v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query } from "../_generated/server";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { leaguePositionsNow, positionedIn } from "../positions/playerLines";
import { playerPositionsNow } from "../positions/playerPositions";
import { rulesInForceNow } from "../rules/rulesHistory";
import { squadMaximumOf } from "../rules/squadMaximums";
import { managerOf, memberOf, teamsOf } from "../shared/leagueAccess";
import { clubsByCode } from "../football/clubs/players";
import { closedOffer, closedOffersOf, type ClosedOffer } from "./closedOffers";
import { finishedTrade, finishedTradesOf, type FinishedTrade } from "./finishedTrades";
import { namedPicks, tradedPlayer, tradedShown, type TradedPlayer } from "./tradedPlayers";
import { tradesShutReason } from "./tradeShutWords";
import { squadCodes } from "../squads/squadPlace";
import { limitsReader, squadWarning } from "../squads/squads";
import { deadlinePassedAsRecorded, leagueOffers } from "./tradeClose";
import { passedDeadlinesOf } from "../gameweeks/passedDeadlines";
import { isInTrade, playersIn } from "./tradeWords";
import { pickHolders, tradablePick } from "./tradePicks";
import { inReviewAmong, screenReviewer, type Reviewer } from "./tradeReviewers";
import { offersShown, phasesShown, teamsShown } from "./tradeScreenParts";
import type { TradesShut } from "./tradeShutWords";
import { gameweekDeadline } from "../gameweeks/nextGameweek";
import { tradePick } from "../schema";
import { draftOf } from "../draft/draftRow";
import { draftCloses } from "./draftCloses";
import { offerClose } from "./tradeShut";

// The Trades screen's read (#383; spec/12 Trades, its approved picture docs/design/approved/trades):
// the offers to and from the manager's team, open or in review, each with when it closes, who it
// waits on and the squad limits it would break for him; and every team's squad to make an offer
// from, a player held in a trade under review marked, and one with no position yet left off
// (`S08.37`). The teams, the offers and what moves with the clock are built in tradeScreenParts.ts.

export type { ClosedOffer, FinishedTrade, TradedPlayer };

export type { Reviewer };

/** An offer's part that moves with the clock, through the latest gameweek begun (tradesAt.ts). */
const offerAtMinute = v.object({
  /** While open, when it closes unanswered (tradeShut.ts's `offerClose`); null once accepted. */
  closes: offerClose,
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
  /** A pick trade's draft, whose start closes it, in review too (S04.4); null for players. */
  draft: draftCloses,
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
  /** Whether older closed offers this season were left out of `closed` (#4352). */
  closedMore: v.boolean(),
  /** Those that went through this season, newest first (finishedTrades.ts, `S08.43`). */
  finished: v.array(finishedTrade),
  /** Whether older finished trades this season were left out of `finished`. */
  finishedMore: v.boolean(),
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
    const positionsOf = await leaguePositionsNow(ctx, leagueId, lookup);
    const positioned = await positionedIn(ctx, leagueId, lookup);
    const clubOf = clubsByCode(ctx);
    const offers = await leagueOffers(ctx, leagueId);
    const inReview = inReviewAmong(league, offers);
    const heldBy = new Map(
      inReview.flatMap(({ offer, reviewer }) =>
        playersIn(offer).map((code) => [code, reviewer] as const),
      ),
    );
    const teams = await teamsOf(ctx, leagueId);
    const picksOf = await pickHolders(ctx, leagueId, teams, inReview);
    const squads = new Map<Id<"teams">, number[]>();
    for (const team of teams) squads.set(team._id, await squadCodes(ctx, team._id));
    const myCodes = squads.get(mine._id) ?? [];
    const limitsBroken = await limitsReader(ctx, leagueId, rules.squad);
    const myLimitsNow = await limitsBroken(myCodes);

    const shownTeams = await teamsShown(ctx, mine, teams, { squads, heldBy, picksOf, positioned, positionsOf, clubOf });
    const myOffers = offers.filter((offer) => isInTrade(offer, mine._id));
    const draft = await draftOf(ctx, leagueId);
    const shownOffers = await offersShown(ctx, mine, teams, myOffers, { myCodes, myLimitsNow, limitsBroken, positionsOf, clubOf, draft });
    const phases = await phasesShown(ctx, league, teams, myOffers, deadlines, hour, draft);
    const shown = (code: number) => tradedShown(ctx, code, positionsOf, clubOf);
    // A season begins on an hour's start (time.ts's `seasonStartAt`), so the hour's is its minutes'.
    const closed = await closedOffersOf(ctx, mine._id, teams, hour, shown);
    const finished = await finishedTradesOf(ctx, mine._id, hour, shown);

    return {
      myTeamId: mine._id,
      squadMaximum: squadMaximumOf(rules),
      teams: shownTeams,
      offers: shownOffers,
      closed: closed.rows,
      closedMore: closed.more,
      finished: finished.rows,
      finishedMore: finished.more,
      gameweeks: [...deadlines].map(([gameweek, deadline]) => ({ gameweek, deadline })),
      phases,
    };
  },
});

/** Whether the offer an address names (a Mail letter's link) has closed, so Trades says so only
 *  then (#4465, #4634): its row is gone, as closing deletes it, or it is this league's, unanswered
 *  and past its deadline, though the cron hasn't cleared it yet. One still in review that the
 *  caller can't act on, or one in another league (left in the address after a switch), hasn't.
 *  The id is the address's text, so a garbled one reads as closed rather than failing the page. */
export const offerClosed = query({
  args: { leagueId: v.id("leagues"), offerId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { leagueId, offerId: asked }) => {
    await memberOf(ctx, leagueId);
    const offerId = ctx.db.normalizeId("tradeOffers", asked);
    if (offerId === null) return true;
    const offer = await ctx.db.get("tradeOffers", offerId);
    if (offer === null) return true;
    if (offer.leagueId !== leagueId || offer.review !== undefined) return false;
    return deadlinePassedAsRecorded(offer, await passedDeadlinesOf(ctx, leagueId));
  },
});
