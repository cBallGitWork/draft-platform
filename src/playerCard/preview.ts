// The player card in the preview (src/app/preview.ts): a card for each of Scouting's preview players,
// with his season in his club's matches in Football's preview and any it postponed, each at his base
// points at each of his positions under the first scoring set by the server's own rule
// (cardPoints), and his club's next fixtures, Football's too. My team's Squad tab adds up the same
// season (#2455), and the matchup scores its men by it (#2478). Saka is doubtful, and has an override on one match.

import type { LeaguePosition } from "../../convex/positions/positionTables";
import type { Line } from "../../convex/shared/lineNames";
import type { Id } from "../../convex/_generated/dataModel";
import { ASSIST_REASON } from "../../convex/football/feed/sportmonksAssistRule";
import { AREAS, areasOf, type Area, type SlotPosition } from "../../convex/lineup/pitch";
import { basePoints, cardPositions, cardSet, logCategories, rankOfPlayer } from "../../convex/playerCard/cardPoints";
import { NEXT_FIXTURES_SHOWN } from "../../convex/playerCard/cardLimits";
import { roleStatCounted } from "../../convex/lineup/roleStatWords";
import { categoryName } from "../../convex/scoring/categories";
import { FIRST_SCORING } from "../../convex/scoring/firstScoring";
import { BIG_CHANCES_CREATED, SHOTS_ON_TARGET } from "../../convex/scoring/statKeys";
import type { MatchStats } from "../../convex/scoring/values";
import { ASSISTS, CLEAN_SHEETS, GOALS, GOALS_CONCEDED, MINUTES_STAT, SAVES, YELLOW_CARDS } from "../../convex/stats/matchRecords";
import { previewPlayers, previewScouts, previewShortlist, type PreviewPlayer } from "../scouting/preview";
import { FORM_GAMEWEEKS } from "../../convex/squads/squadLimits";
import { previewDone, previewGameMode, previewGameweek, previewLineOf, previewSays, proLeague } from "../shared/preview";
import { previewIdOf } from "../shared/previewDraw";
import { PREVIEW_UNPLAYED, previewFlagOf } from "../myTeam/tactics/preview";
import { previewClubMatch, previewClubPostponed, previewClubUpcoming, previewFullTimeGoals } from "../competition/preview";
import type { GameweekMatch } from "../competition/seam";
import { pointsOf, seasonFigures } from "./gameLog";
import type { CardAction, PlayedMatch, PlayerCard, PlayerCardSeam, PositionRank, RuledGoal, WaiverChanges } from "./seam";

/** The set his card is priced by: the first, or classic's own (spec/22 `S22.13`). */
const CARD_SET = cardSet(FIRST_SCORING, previewGameMode.classic);
/** The positions his card prices him at: none in a classic league, which prices him once, by his line. */
const cardPricedAt = (player: PreviewPlayer) => (previewGameMode.classic ? [] : cardPositions(player.ownPositions));
/** The season's gameweeks so far, the current one in. */
const SO_FAR = Array.from({ length: previewGameweek }, (_, index) => index + 1);

/** How many matches in ten a man in each area scores in, where his club scores; a keeper never. */
const SCORES_IN_TEN: Partial<Record<Area, number>> = { attack: 4, attackingMidfield: 4, midfield: 2, defensiveMidfield: 1, defence: 1 };
/** How long he plays in a match he is in, by turn. */
const MINUTES_PLAYED = [90, 90, 90, 78, 64, 90, 58, 90];

/** Whether he plays in his club's match in `gameweek`: not where he sits it out. */
const playsIn = (player: PreviewPlayer, gameweek: number) => player.playerId !== PREVIEW_UNPLAYED && (player.playerId * 7 + gameweek * 13) % 6 !== 0;
/** His furthest forward area, which his goals go by. */
const goalAreaOf = (player: PreviewPlayer) => AREAS.findLast((area) => areasOf(player.ownPositions).includes(area))!;
/** Whether he is due a goal in `gameweek`, should his club score. */
const dueAGoal = (player: PreviewPlayer, gameweek: number) => playsIn(player, gameweek) && (player.playerId * 31 + gameweek * 17) % 10 < (SCORES_IN_TEN[goalAreaOf(player)] ?? 0);

/** His made-up record in his club's match, worked out from his id and the gameweek so a reload
 *  shows the same, his goals and assists never more than his club scored, nor his club's men's
 *  goals together (#2478), and his clean sheet and goals conceded its own: null for a gameweek he
 *  sat out. The one season his card, My team's Squad tab and the matchup read (#2455). */
function recordIn(player: PreviewPlayer, gameweek: number, match: GameweekMatch): MatchStats | null {
  const seed = player.playerId * 7 + gameweek * 13;
  if (!playsIn(player, gameweek) || match.score === null || match.score.state === "upcoming") return null;
  const home = match.home.clubId === player.club.clubId;
  const [scored, conceded] = home ? [match.score.homeGoals ?? 0, match.score.awayGoals ?? 0] : [match.score.awayGoals ?? 0, match.score.homeGoals ?? 0];
  const minutes = Math.min(MINUTES_PLAYED[seed % MINUTES_PLAYED.length], match.score.minutes ?? 90);
  const area = goalAreaOf(player);
  const keeper = area === "goalkeeper";
  // The club's men due a goal take its goals in their codes' order, one each.
  const dueBefore = previewPlayers.filter((each) => each.club.clubId === player.club.clubId && each.playerId < player.playerId && dueAGoal(each, gameweek)).length;
  const goals = dueAGoal(player, gameweek) && dueBefore < scored ? 1 : 0;
  const record: Record<string, number> = { [MINUTES_STAT]: minutes };
  if (goals > 0) record[GOALS] = goals;
  // Every goal was on target, and an outfield man has some saved or blocked too.
  const onTarget = goals + (keeper ? 0 : seed % 3);
  if (onTarget > 0) record[SHOTS_ON_TARGET] = onTarget;
  if (!keeper && scored > goals && seed % 4 === 1) record[ASSISTS] = 1;
  if (!keeper && seed % 7 === 2) record.big_chance_created = 1;
  if (seed % 9 === 4) record[YELLOW_CARDS] = 1;
  if (keeper) record[SAVES] = 1 + (seed % 5);
  if ((keeper || area === "defence") && minutes >= 60) {
    if (conceded === 0 && match.score.state === "fullTime") record[CLEAN_SHEETS] = 1;
    if (conceded > 0) record[GOALS_CONCEDED] = conceded;
  }
  return record;
}

/** One match the league overrode, so the card shows how an override reads (#32). */
const PREVIEW_OVERRIDDEN = "Saka";
const PREVIEW_OVERRIDE = { points: 9, reason: "The feed gave his assist to Odegaard" };

/** A made-up role line, for the preview alone. */
const PREVIEW_ROLE_PLAYER = "Palmer";
const PREVIEW_ROLE = { name: "Number 10", points: 1, sides: [{ points: 1, lines: [{ stat: BIG_CHANCES_CREATED, name: roleStatCounted(BIG_CHANCES_CREATED, 1), actions: 1 }] }] };

/** A record's base points at each of his positions under the first set, each category named. */
const pricedAt = (player: PreviewPlayer, record: MatchStats | null): PlayedMatch["points"] =>
  basePoints(record, CARD_SET, player.ownPositions, previewLineOf(player.ownPositions)).map(({ position, total, categories }) => ({
    position,
    total,
    categories: categories.map((each) => ({ ...each, name: categoryName(each.stat) })),
  }));

/** His club's match with his record in it, priced as his card prices it, with no role or override:
 *  the one match his card and the matchup read (#2478). */
function playedOf(player: PreviewPlayer, gameweek: number, match: GameweekMatch, record: MatchStats): PlayedMatch {
  const { fixtureId, kickoff, home, away, score } = match;
  return {
    fixtureId,
    gameweek,
    kickoff,
    home,
    away,
    minutes: record[MINUTES_STAT],
    score: score === null || score.homeGoals === null || score.awayGoals === null ? null : { home: score.homeGoals, away: score.awayGoals },
    stats: record,
    points: pricedAt(player, record),
    // The preview plays the first set, which has no version's name.
    version: null,
    override: null,
    // One still being played may still move.
    provisional: score?.state !== "fullTime",
    // The preview's Squad tab adds up every match, its newest too, so its card counts them all.
    live: false,
  };
}

/** His matches this season, newest first: his club's in Football's gameweeks (../competition/
 *  preview.ts) he played in, the newest maybe still being played. */
function matchesOf(player: PreviewPlayer): PlayedMatch[] {
  const played = SO_FAR.flatMap((gameweek) => {
    const match = previewClubMatch(gameweek, player.club.clubId);
    const record = match === undefined ? null : recordIn(player, gameweek, match);
    return match === undefined || record === null ? [] : [playedOf(player, gameweek, match, record)];
  });
  return played.toReversed().map((match, index) => ({
    ...match,
    // One match shows how a role's line reads (spec/05), though the first set adjusts no role.
    ...(previewGameMode.scoresRoles && player.name === PREVIEW_ROLE_PLAYER && index === 1 ? { role: PREVIEW_ROLE } : {}),
    override: player.name === PREVIEW_OVERRIDDEN && index === 1 ? PREVIEW_OVERRIDE : null,
  }));
}

/** Last season, in the preview: 34 matches like his best one here at each of his positions, but for
 *  one player, who wasn't in the Premier League. */
const PREVIEW_LAST_SEASON = 2025;
const PREVIEW_APPEARANCES = 34;
const PREVIEW_NEWCOMER = "Van Dijk";
const LAST_SEASON_MATCH: MatchStats = { [MINUTES_STAT]: 90, [GOALS]: 1, [ASSISTS]: 1, big_chance_created: 1 };
function lastSeasonOf(player: PreviewPlayer): PlayerCard["lastSeason"] {
  if (player.name === PREVIEW_NEWCOMER) return { season: PREVIEW_LAST_SEASON, played: null };
  const match = LAST_SEASON_MATCH;
  return {
    season: PREVIEW_LAST_SEASON,
    played: {
      appearances: PREVIEW_APPEARANCES,
      minutes: PREVIEW_APPEARANCES * (match.minutes ?? 0),
      points: basePoints(match, CARD_SET, player.ownPositions, previewLineOf(player.ownPositions)).map(({ total }) => PREVIEW_APPEARANCES * (total ?? 0)),
    },
  };
}

function cardOf(player: PreviewPlayer): PlayerCard {
  return {
    playerId: player.playerId,
    name: player.name,
    fullName: player.fullName,
    club: player.club,
    // A made-up club number, a different one each.
    clubNumber: player.playerId + 6,
    // No photo, so the preview asks no outside host for one.
    photo: null,
    gone: false,
    // A made-up count against the Premier League's first limit, by his club's 19th match.
    bookings: { bookings: player.playerId % 5, banAt: 5, byClubMatch: 19, gameweek: 19 },
    positions: player.positions,
    pricedAt: cardPricedAt(player),
    ownerTeamName: player.ownerTeamName,
    ownerTeamId: player.ownerTeamName === null ? null : previewIdOf(player.ownerTeamName),
    ...previewFlagOf(player.playerId),
    matches: matchesOf(player),
    // His club's matches Football's preview has postponed, waiting for a new date (#2466).
    postponed: previewClubPostponed(player.club.clubId).map(({ fixtureId, gameweek, kickoff, home, away }) => ({ fixtureId, gameweek, kickoff, home, away })),
    noMatch: [],
    categories: logCategories(CARD_SET, cardPricedAt(player), previewLineOf(player.ownPositions)),
    lastSeason: lastSeasonOf(player),
    // His club's next matches in Football's preview, as My team's Squad tab has them.
    nextFixtures: previewClubUpcoming(player.club.clubId)
      .slice(0, NEXT_FIXTURES_SHOWN)
      .map(({ fixtureId, gameweek, kickoff, home, away }) => ({ fixtureId, gameweek, kickoff, home, away })),
    mode: previewGameMode,
  };
}

const cards = new Map(previewPlayers.map((player) => [player.playerId, cardOf(player)]));
/** A preview player's season on his card, by his id, for My team's Squad tab to add up (#2455):
 *  his matches, his season points as the card totals them at his first position, and his points
 *  in a gameweek, null ("—") with no match there, and his form, the last gameweeks before the one
 *  under way. */
export function previewSeasonOf(playerId: number) {
  const matches = cards.get(playerId)?.matches ?? [];
  const pointsIn = (gameweek: number) => {
    const there = matches.filter((match) => match.gameweek === gameweek);
    return there.length === 0 ? null : there.reduce((sum, match) => sum + (pointsOf(match, 0) ?? 0), 0);
  };
  const form = Array.from({ length: FORM_GAMEWEEKS }, (_, week) => pointsIn(previewGameweek - FORM_GAMEWEEKS + week));
  return { matches, seasonPoints: seasonFigures(matches, 0).seasonPoints, pointsIn, form };
}

const playerOf = (playerId: number) => previewPlayers.find(({ playerId: code }) => code === playerId);

/** A preview player's match in `gameweek` on his card, an override in, null where it has none (he
 *  sat it out, or it is to come): the matchup's men score it (#2478). `atFullTime` asks for it as
 *  his card will have it once over, for the matchup's replay: a match still being played or to
 *  come plays to Football's made-up result. */
export function previewCardMatchIn(playerId: number, gameweek: number, atFullTime: boolean): PlayedMatch | null {
  const onCard = cards.get(playerId)?.matches.find((match) => match.gameweek === gameweek) ?? null;
  const player = playerOf(playerId);
  const match = player === undefined ? undefined : previewClubMatch(gameweek, player.club.clubId);
  if (!atFullTime || onCard?.provisional === false || player === undefined || match === undefined || match.score === null) return onCard;
  const [homeGoals, awayGoals] = previewFullTimeGoals(match);
  const over: GameweekMatch = { ...match, score: { state: "fullTime", homeGoals, awayGoals, minutes: 90 } };
  const record = recordIn(player, gameweek, over);
  return record === null ? null : playedOf(player, gameweek, over, record);
}

/** A match's points and categories on his card at his first position, an override in, as the
 *  matchup's breakdown takes them (#2478). */
export const previewCardScore = (match: PlayedMatch) => ({ points: pointsOf(match, 0), categories: match.points[0].categories, override: match.override });
/** What a goal is worth on his card's match at his first position: his goals' points over his
 *  goals, null with none there. The matchup's Vidiprinter prices his goal lines at it (#2478). */
export function previewCardGoalWorth(match: PlayedMatch | null): number | null {
  const goals = match?.points[0].categories.find(({ stat }) => stat === GOALS);
  return goals === undefined || goals.points === null || goals.why.actions === 0 ? null : goals.points / goals.why.actions;
}
/** A record's base points at a preview player's first position, as his card prices it, with no
 *  override: the matchup's replay prices his record so far with it (#2478). */
export function previewCardPriced(playerId: number, record: MatchStats | null) {
  const { total, categories } = pricedAt(playerOf(playerId)!, record)[0];
  return { points: total, categories, override: null };
}

/** The matchup's Stats view's columns, the first set's (spec/10 `S10.14`), as the server sends them. */
export const PREVIEW_STAT_COLUMNS = logCategories(FIRST_SCORING, []).map(({ stat, shortCode, name }) => ({ stat, shortCode, name }));
/** His minutes in a priced match, as its minutes category counts them: the matchup's Min; null
 *  before his record. */
export function previewMinutesOf(categories: ReturnType<typeof previewCardPriced>["categories"]): number | null {
  const minutes = categories.find(({ stat }) => stat === MINUTES_STAT);
  return minutes?.points == null ? null : minutes.why.actions;
}

/** His rank at a position among the preview's players holding it, by their cards' base points
 *  there, placed by the server's own rule (positionRank.ts). */
function rankOf(playerId: number, position: SlotPosition | Line): PositionRank {
  // A classic league's card is priced once, at his line, so its one figure is the first.
  const pricedAt = (card: PlayerCard): readonly LeaguePosition[] => (previewGameMode.classic ? card.positions : card.pricedAt);
  const holding = [...cards.values()].filter((card) => pricedAt(card).includes(position));
  const points = holding.map((card) => ({ playerId: card.playerId, points: seasonFigures(card.matches, pricedAt(card).indexOf(position)).seasonPoints }));
  return { place: rankOfPlayer(points, playerId), of: holding.length };
}

/** The preview saves nothing: an override is taken and forgotten, and a drop, a claim or a pickup
 *  says so. */
const overrideNothing = previewDone;
export const previewWaiverOutcomes = { drop: "nobody was dropped", claim: "no claim was put in", withdraw: "no claim was withdrawn", pickUp: "nobody was picked up" } as const;
const { drop, claim, withdraw, pickUp } = previewWaiverOutcomes;
const waiverChanges: WaiverChanges = { drop: previewSays(drop), claim: previewSays(claim), withdraw: previewSays(withdraw), pickUp: previewSays(pickUp) };

/** The preview manager's own team, which holds Saka. */
const OWN_TEAM = proLeague.teamName;
/** The preview manager's squad, to name who goes with a claim or a pickup. */
const PREVIEW_SQUAD = previewPlayers.filter((player) => player.ownerTeamName === OWN_TEAM).map(({ playerId, name }) => ({ playerId, playerName: name }));

/** His man in Trades' preview's trade under review, Murillo, so a bid dropping him is warned of. */
const PREVIEW_PROMISED = PREVIEW_SQUAD.find(({ playerName }) => playerName === "Murillo")!.playerId;

/** In the preview the manager drops his own team's player, has nothing on another team's, has a bid
 *  in for the one on Scouting's preview waivers and picks up any other. */
function cardActionOf(playerId: number): CardAction {
  const player = playerOf(playerId);
  if (player === undefined) return { kind: "none" };
  if (player.ownerTeamName !== null) return player.ownerTeamName === OWN_TEAM ? { kind: "drop", goes: "waivers" } : { kind: "none" };
  return player.onWaivers === null ? { kind: "pickUp", squad: PREVIEW_SQUAD, full: false } : { kind: "claim", firstRun: player.onWaivers.firstRun, squad: PREVIEW_SQUAD, full: false, closed: false, order: "reverseStandings", wonBid: false, bids: [{ claimId: "preview-card-claim" as Id<"waiverClaims">, dropName: null }], promised: [PREVIEW_PROMISED] };
}

/** A made-up goal whose assist the site ruled in each match he scored in (spec/24 S24.18): under
 *  review in his newest, and none in the rest. */
function ruledGoalsOf(playerId: number, fixtureId: number): RuledGoal[] {
  const scoredIn = cards.get(playerId)?.matches.filter((match) => (match.stats?.[GOALS] ?? 0) > 0) ?? [];
  const at = scoredIn.findIndex((match) => match.fixtureId === fixtureId);
  if (at === -1) return [];
  const underReview = at === 0;
  return [{ minute: "41'", assist: { underReview, assister: null, reason: underReview ? null : ASSIST_REASON.none } }];
}

export const previewPlayerCard: PlayerCardSeam = {
  ...previewShortlist,
  ...previewScouts,
  usePlayerCard: (_leagueId, playerId) => cards.get(playerId) ?? null,
  useRuledGoals: (_leagueId, playerId, fixtureId) => ruledGoalsOf(playerId, fixtureId),
  useCardAction: (_leagueId, playerId) => cardActionOf(playerId),
  useReleased: (_leagueId, playerId) => {
    const onWaivers = playerOf(playerId)?.onWaivers ?? null;
    return onWaivers === null ? null : { firstRun: onWaivers.firstRun };
  },
  usePositionRank: (_leagueId, playerId, position) => (position === null ? undefined : rankOf(playerId, position)),
  useWaiverChanges: () => waiverChanges,
  useOverride: () => overrideNothing,
  useRemoveOverride: () => overrideNothing,
};
