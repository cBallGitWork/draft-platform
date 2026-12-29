import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { onAutoTeam } from "../lineup/autoTeamSwitch";
import type { ReviewWords } from "../mail/tradeLetterWords";
import type { PositionedNow } from "../positions/playerLines";
import type { LeaguePositionsNow } from "../positions/playerLines";
import { positionRank } from "../positions/positionTables";
import type { Clubs } from "../football/clubs/players";
import { newlyBroken } from "../squads/limitsCompare";
import type { LimitsBroken, SquadWarning } from "../squads/squads";
import { shownPlayer, teamNameIn, termsShown, type TradedPlayer } from "./tradedPlayers";
import type { pickHolders } from "./tradePicks";
import { managersAmong, namedReviewer, reviewUnder, type Reviewer } from "./tradeReviewers";
import type { HeldTrades } from "./tradeScreen";
import { offerCloses, tradeRulesOnceBegun, tradesShutOnceBegun } from "./tradeShut";
import { begunInHour } from "./tradesAt";
import { draftClosesOf } from "./draftCloses";

// The parts of the Trades screen's read (tradeScreen.ts), each worked out from what its handler has
// already read: every team with its squad, the manager's offers, and what moves with the clock.

/** What names the screen's players: each one's positions now, and his club. */
interface NamesPlayers {
  positionsOf: LeaguePositionsNow;
  clubOf: Clubs;
}

/** The log line for a squad player the football sync doesn't hold, left off the Trades screen. */
export const missingPlayerLog = (teamName: string, code: number) =>
  `Trades screen: ${teamName}'s player ${code} isn't held by the football sync, so he isn't shown`;

/** Position, then name: a squad's order on the screen. */
const byPositionThenName = (one: TradedPlayer, other: TradedPlayer) =>
  positionRank(one.position) - positionRank(other.position) ||
  one.name.localeCompare(other.name);

interface HeldNow extends NamesPlayers {
  /** Each team's squad, by code. */
  squads: ReadonlyMap<Id<"teams">, readonly number[]>;
  /** Who reviews the trade each player in one under review is in. */
  heldBy: ReadonlyMap<number, Reviewer>;
  picksOf: Awaited<ReturnType<typeof pickHolders>>;
  positioned: PositionedNow;
}

/** Every team with its squad and picks, the manager's own, `mine`, first. */
export function teamsShown(
  ctx: QueryCtx,
  mine: Doc<"teams">,
  teams: readonly Doc<"teams">[],
  { squads, heldBy, picksOf, positioned, positionsOf, clubOf }: HeldNow,
): Promise<HeldTrades["teams"]> {
  return Promise.all(
    [mine, ...teams.filter((team) => team._id !== mine._id)].map(async (team) => {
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
      return {
        teamId: team._id,
        teamName: team.name,
        onAutoTeam: onAutoTeam(team),
        players: players.filter((player) => player !== null).sort(byPositionThenName),
        picks: picksOf(team._id),
      };
    }),
  );
}

interface MySquadNow extends NamesPlayers {
  /** The manager's squad, by code, and the limits it breaks as it stands. */
  myCodes: readonly number[];
  myLimitsNow: readonly SquadWarning[];
  limitsBroken: LimitsBroken;
  /** The league's draft, whose start closes a pick trade (S04.4). */
  draft: Doc<"drafts"> | null;
}

/** The manager's offers, `mine` his team, each with the squad limits it would break for him. */
export function offersShown(
  ctx: QueryCtx,
  mine: Doc<"teams">,
  teams: readonly Doc<"teams">[],
  myOffers: readonly Doc<"tradeOffers">[],
  { myCodes, myLimitsNow, limitsBroken, positionsOf, clubOf, draft }: MySquadNow,
): Promise<HeldTrades["offers"]> {
  return Promise.all(
    myOffers.map(async (offer) => {
      const nameOf = (teamId: Id<"teams">) => teamNameIn(teams, teamId, `Trade offer ${offer._id}`);
      const out = offer.fromTeamId === mine._id ? offer.gives : offer.gets;
      const into = offer.fromTeamId === mine._id ? offer.gets : offer.gives;
      const after = [...myCodes.filter((code) => !out.includes(code)), ...into];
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
        draft: draftClosesOf(offer, draft),
        warnings: newlyBroken(myLimitsNow, await limitsBroken(after)),
      };
    }),
  );
}

/** Who reviews the offer under `review`, as the screen names them. */
function reviewerNamed(league: Doc<"leagues">, review: ReviewWords | null): Reviewer | null {
  return review === null ? null : namedReviewer(league, review);
}

/** What holds from each deadline a minute of the hour can see: why trades are shut then, and when
 *  each of the manager's offers closes and who reviews it. */
export function phasesShown(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  teams: readonly Doc<"teams">[],
  myOffers: readonly Doc<"tradeOffers">[],
  deadlines: LeagueDeadlines,
  hour: number,
  draft: Doc<"drafts"> | null,
): Promise<HeldTrades["phases"]> {
  return Promise.all(
    begunInHour(deadlines, hour).map(async (begun) => {
      const { deadline, review } = await tradeRulesOnceBegun(ctx, league._id, begun);
      return {
        begun,
        shut: await tradesShutOnceBegun(ctx, league, begun, deadline),
        offers: myOffers.map((offer) => ({
          closes: offer.review === undefined ? offerCloses(deadlines, offer.madeAt, deadline, draftClosesOf(offer, draft)) : null,
          reviewer: reviewerNamed(
            league,
            offer.review === undefined ? reviewUnder(review, league, managersAmong(teams, offer)) : offer.review.reviewer,
          ),
        })),
      };
    }),
  );
}
