import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { slotPosition } from "../lineup/pitchShape";
import { positionsNow } from "../positions/playerPositions";
import { leaguePositions, type Position } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import { clubRecord, leaguePosition } from "../schema";
import { scoreOf } from "../football/matches/matchScores";
import { instructionLines, instructionLinesOf, namedCategories, namedCategoriesOf, roleLine, roleLineOf } from "../scoring/breakdownShape";
import { scoredUnderName } from "../scoring/scoredUnder";
import { gameModeOf, gameModeShape } from "../rules/gameMode";
import { seasonRules } from "../rules/rulesHistory";
import { leagueVersionByGameweek, siteScoringAt } from "../scoring/siteVersions";
import { bookingLine, oneBookingAwayOf } from "../shared/bookingLine";
import { bookingLinesIn } from "../shared/bookings";
import { premierLeagueOnly } from "../shared/competitions";
import { memberOf } from "../shared/leagueAccess";
import { chipFlagFrom, chipFlagShape, clubsPlayingNext, flagOf } from "../shared/playerAvailability";
import { clubsByCode, hasLeft, playerByCode, type Clubs } from "../football/clubs/players";
import { showPlayerPhotos } from "../admin/platformSettings";
import { ownerOf, placeOf } from "../squads/squadPlace";
import { FOR_BEING_ON, MINUTES_STAT, statsIfWhole, statValue } from "../stats/matchRecords";
import { lastPricedSeason, pointsPositionsOf, pricedAtOf, sumAt } from "../stats/seasonPoints";
import { seasonRowOf } from "../stats/seasonRebuilds";
import { countedNowhere } from "../stats/matchRecordReads";
import { playsIn } from "../football/matches/fixtures";
import { scoredMatches } from "../gameweekScorer/scoredMatches";
import { NEXT_FIXTURES_SHOWN } from "./cardLimits";
import { gapsOf } from "./clubGaps";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { basePoints, cardPositions, cardSet, logCategories, type CardLine } from "./cardPoints";

// A player's card (spec/12, The player card; #381), for anyone in the league: who he is and who
// owns him here, whether he can play, this season's matches at his base points, at each position he
// has (Craig, 31 Oct 2026), with his role's line where his team started him (scoredMatches.ts), and
// last season's one line, and his club's next fixtures, at most NEXT_FIXTURES_SHOWN (cardLimits.ts).

const match = v.object({
  fixtureCode: v.number(),
  gameweek: v.union(v.number(), v.null()),
  kickoff: v.union(v.number(), v.null()),
  home: clubRecord,
  away: clubRecord,
});

/** His base points in a match at one position: the site's scoring set for what he did, with no
 *  role (SPEC.md, base points). */
const pricedPoints = v.object({
  /** The slot's position he is priced at; null while it can't be known: his record hasn't arrived
   *  and no position of his has a price, or he has no position yet. */
  position: v.union(slotPosition, v.null()),
  /** Null while his whole record hasn't arrived. */
  total: v.union(v.number(), v.null()),
  /** Each of the set's categories, by full name, in its order: its points and why, or null points
   *  while his whole record hasn't arrived. */
  categories: namedCategories,
});

const playedMatch = v.object({
  ...match.fields,
  /** Null while his whole record hasn't arrived. */
  minutes: v.union(v.number(), v.null()),
  /** The match's newest score, null until a feed has read one. */
  score: v.union(v.object({ home: v.number(), away: v.number() }), v.null()),
  /** Every stat his record holds, by the name it is kept under, for the game log's All stats; null
   *  while his whole record hasn't arrived. */
  stats: v.union(v.record(v.string(), v.number()), v.null()),
  /** His base points at each of the card's positions, in its order; one at his best position when
   *  none of his positions has a price (spec/14: SS has none yet). */
  points: v.array(pricedPoints),
  /** The version of the site's scoring set his points were scored under (26_27.1), null for the
   *  first set (spec/14, On screen). */
  version: v.union(v.string(), v.null()),
  /** His role's points, when his team started him and the set scores that role (spec/05; Craig, 5
   *  Nov 2026: "Poacher: +1 (+2: 1 goal in box, 1 shot on target in box; −1: 1 big chance
   *  missed)"): its name, its net, and each side that moved him with each of its stats he made.
   *  Shown beside his base points, never in them. */
  role: v.optional(roleLine),
  /** His team's instructions' lines (spec/05, Team instructions), when they moved his points there;
   *  shown above the breakdown's Total and in the override's form, never in his base points. */
  instructions: v.optional(instructionLines),
  /** What his team gets from him in the match: his base points, his role's and instructions' in,
   *  or the league's override; absent where no team of this league counted him there. The override's
   *  form shows it, as the points typed replace it whole (#4443). */
  forTeam: v.optional(v.number()),
  /** The league's override of his points in the match (#32), or null with none. */
  override: v.union(v.object({ points: v.number(), reason: v.string() }), v.null()),
  /** His points may still move: the match isn't final, or, from his team's lineup, auto-subs aren't. */
  provisional: v.boolean(),
  /** The match is before full time: no season total counts it yet, so his card's season figures
   *  leave it out as Scouting does, while the game log shows it (#2006, #4463). */
  live: v.boolean(),
});
export type PlayedMatch = Infer<typeof playedMatch>;

/** Last season's one line (spec/12): his Premier League matches for any club, totalled, priced
 *  under the site's scoring as it stands (Craig, 6 Nov 2026). */
const lastSeason = v.object({
  /** The season, by the year it starts. */
  season: v.number(),
  /** Null when no match that season named him: he wasn't in the Premier League. */
  played: v.union(
    v.null(),
    v.object({
      appearances: v.number(),
      minutes: v.number(),
      /** His base points added up at each of the card's positions, in the order of each match's
       *  points, so the card's switch prices both alike (Craig, 6 Nov 2026). */
      points: v.array(v.number()),
    }),
  ),
});
export type LastSeason = Infer<typeof lastSeason>;

const playerCard = v.object({
  code: v.number(),
  name: v.string(),
  fullName: v.string(),
  club: clubRecord,
  /** His number at his club, which his shirt on the card carries, or null while no squad list gives
   *  him one: the card shows his club's number, never his owner's squad number (Craig, 12 Nov 2026,
   *  on #1496). */
  clubNumber: v.union(v.number(), v.null()),
  /** Sportmonks' photo of him, which his portrait shows in place of his shirt (S12.7), or null where
   *  it has none or the admin has turned photos off (S12.46). */
  photo: v.union(v.string(), v.null()),
  /** The feed no longer sends him: he has left the Premier League. */
  gone: v.boolean(),
  positions: v.array(leaguePosition),
  /** The positions the card's switch prices him at, back to front: each match's points, in this
   *  order. Fewer than two, and the card shows no switch. */
  pricedAt: v.array(slotPosition),
  /** The team in this league that owns him, or null for a free agent. */
  ownerTeamName: v.union(v.string(), v.null()),
  /** That team's id, which his owner's name opens (#1027), or null for a free agent. */
  ownerTeamId: v.union(v.id("teams"), v.null()),
  /** Whether he can play, and why not (spec/06, Availability; S12.2), and whether he has no game. */
  ...chipFlagShape.fields,
  /** His bookings this season and the next booking limit still to come (spec/05 S05.60), or null
   *  once every limit is past. */
  bookings: v.union(bookingLine, v.null()),
  /** This season's matches he was in, newest first. */
  matches: v.array(playedMatch),
  /** His club's matches postponed, each keeping its row in the game log in the gameweek it was
   *  postponed from (Claude's call, 7 Nov 2026, spec/12; #4164): `gameweek` is that one, or the
   *  match's own, or null, where no feed gave its round. */
  postponed: v.array(match),
  /** Each gameweek under way or over in which his club had no match, newest first, each keeping
   *  its row in the game log (spec/12; #4164). */
  noMatch: v.array(v.number()),
  /** The game log's scoring columns (spec/12): each of the site's categories as it stands, but
   *  minutes, which has its own, in its order, by short code and full name, and whether it scores at
   *  each of the card's positions, in the order of each match's points. */
  categories: v.array(v.object({ stat: v.string(), shortCode: v.string(), name: v.string(), scoresAt: v.array(v.boolean()) })),
  /** Last season's line, or null while no past season is held. */
  lastSeason: v.union(lastSeason, v.null()),
  /** His club's next matches, soonest first, at most NEXT_FIXTURES_SHOWN. */
  nextFixtures: v.array(match),
  /** What the league plays by its latest rules, for the role parts (#1582). */
  mode: gameModeShape,
});
export type PlayerCard = Infer<typeof playerCard>;

/** His card as it stands at `now`, the screen's minute (a query may not read the clock), or null
 *  while the football sync holds no player with his code. Anyone not in the league is refused. */
export const card = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number(), now: v.number() },
  returns: v.union(playerCard, v.null()),
  handler: async (ctx, { leagueId, playerCode, now }) => {
    const { league } = await memberOf(ctx, leagueId);
    const player = await playerByCode(ctx, playerCode);
    if (player === null) return null;
    const positions = await (await positionsNow(ctx, leagueId))(playerCode);
    const clubs = clubsByCode(ctx);
    const line = await (await cardLinesIn(ctx, leagueId))(playerCode);
    // With no position, priced where his starts put him most, as Scouting prices him (spec/19 `S19.6`).
    const priced = await pointsPositionsOf(ctx, playerCode, positions);
    // A classic league prices him once, by his line, his position there (spec/22 `S22.19`, `S22.22`).
    const pricedAt = line === undefined ? cardPositions(priced) : [];
    const owner = await (await ownerOf(ctx, leagueId))(playerCode);
    const bookings = await (await bookingLinesIn(ctx))(player);
    const matches = await seasonMatches(ctx, league, player, priced, clubs, line);
    return {
      code: player.code,
      name: player.name,
      fullName: player.fullName,
      club: await clubs(player.clubCode),
      clubNumber: player.clubNumber ?? null,
      photo: (await showPlayerPhotos(ctx)) ? (player.photo ?? null) : null,
      gone: hasLeft(player),
      positions: leaguePositions(positions, line),
      pricedAt,
      ownerTeamName: owner?.name ?? null,
      ownerTeamId: owner?._id ?? null,
      ...chipFlagFrom(await flagOf(ctx, player), player.clubCode, await clubsPlayingNext(ctx), oneBookingAwayOf(bookings)),
      bookings,
      matches,
      ...(await clubGaps(ctx, leagueId, player, clubs, matches)),
      categories: logCategories(await siteScoringAt(ctx, now), pricedAt, line),
      lastSeason: await lastSeasonLine(ctx, leagueId, playerCode, priced, line),
      nextFixtures: await nextFixtures(ctx, player.clubCode, now, clubs),
      mode: gameModeOf((await seasonRules(ctx, leagueId)).latest),
    };
  },
});

const asMatch = async (fixture: Doc<"fixtures">, clubs: Clubs) => ({
  fixtureCode: fixture.code,
  gameweek: fixture.gameweek,
  kickoff: fixture.kickoff,
  home: await clubs(fixture.homeClubCode),
  away: await clubs(fixture.awayClubCode),
});

/** This season's matches he was in, newest first, each at his base points at every position the
 *  card prices, by category. His role's line, the league's override and whether his points may
 *  still move come from his team's scoring (scoredMatches.ts); the points his team got are the
 *  Squad tab's, not the card's. In a classic league, once, by his `line` (cardPoints.ts). */
export async function seasonMatches(ctx: QueryCtx, league: Doc<"leagues">, player: Doc<"players">, positions: readonly Position[], clubs: Clubs, line: CardLine): Promise<PlayedMatch[]> {
  const owner = await placeOf(ctx, league._id, player.code);
  const { of } = await scoredMatches(ctx, league, owner?.teamId ?? null);
  // Read beside scoredMatches' own, for the version's name: the same versions, so the same set.
  const versionIn = await leagueVersionByGameweek(ctx, league._id);
  const scored = await of({ code: player.code, positions });
  const played = await Promise.all(
    scored.map(async ({ record, fixture, gameweek, points: { role, instructions, total }, counted, leagueInstructions, override, provisional }) => {
      const { set: siteSet, name: version } = versionIn(gameweek);
      const set = cardSet(siteSet, line !== undefined);
      const points = basePoints(statsIfWhole(record), set, positions, line).map(({ position, total, categories }) => ({
        position,
        total,
        categories: namedCategoriesOf(categories, set.ownStats),
      }));
      const score = await scoreOf(ctx, fixture.code);
      return {
        ...(await asMatch(fixture, clubs)),
        minutes: statValue(record, MINUTES_STAT),
        score: score === null || score.homeGoals === null || score.awayGoals === null ? null : { home: score.homeGoals, away: score.awayGoals },
        stats: statsIfWhole(record),
        points,
        version: scoredUnderName(line !== undefined, version),
        ...(role === undefined ? {} : { role: roleLineOf(role, set.ownStats) }),
        ...(instructions === undefined ? {} : { instructions: instructionLinesOf(instructions, leagueInstructions ?? [], set.ownStats) }),
        ...(counted && total !== null && { forTeam: total }),
        override: override === null ? null : { points: override.points, reason: override.reason },
        provisional,
        live: await countedNowhere(ctx, fixture.code),
      };
    }),
  );
  return played.sort((one, other) => (other.kickoff ?? 0) - (one.kickoff ?? 0));
}

/** Last season's line, off his two season rows: the totals of his matches in it, and their points at
 *  each of the card's positions, in the order basePoints prices this season's (cardPoints.ts); null
 *  while no past season is held. A player named that season who played none is on 0 across the line.
 *  In a finished league, the season before its own (#4636). */
async function lastSeasonLine(ctx: QueryCtx, leagueId: Id<"leagues">, playerCode: number, positions: readonly Position[], line: CardLine): Promise<LastSeason | null> {
  const season = await lastPricedSeason(ctx, (await finishedSeasonOf(ctx, leagueId)) ?? undefined);
  if (season === null) return null;
  const row = await seasonRowOf(ctx, "playerSeasonPoints", season, playerCode);
  if (row === null) return { season, played: null };
  const totals = (await seasonRowOf(ctx, "playerSeasonStats", season, playerCode))?.stats ?? {};
  const priced = line === undefined ? cardPositions(positions) : [];
  const at = priced.length > 0 ? priced.map((position) => ({ position })) : [pricedAtOf(positions, line)];
  const points = at.map((each) => (each === null ? 0 : (sumAt(row, each) ?? 0)));
  return { season, played: { appearances: totals[FOR_BEING_ON.appearances] ?? 0, minutes: totals[MINUTES_STAT] ?? 0, points } };
}

/** The gameweeks the club he was at then had no match of its own in (clubGaps.ts), each postponed
 *  match placed at the gameweek its row stands in. */
async function clubGaps(ctx: QueryCtx, leagueId: Id<"leagues">, player: Doc<"players">, clubs: Clubs, matches: readonly PlayedMatch[]) {
  const { postponed, noMatch } = await gapsOf(ctx, leagueId, player, new Set(matches.map(({ gameweek }) => gameweek)));
  return { postponed: await Promise.all(postponed.map(async ({ fixture, gameweek }) => ({ ...(await asMatch(fixture, clubs)), gameweek }))), noMatch };
}

/** His club's next matches after `now`, soonest first. A match with no kickoff time is left out. */
export async function nextFixtures(ctx: QueryCtx, clubCode: number, now: number, clubs: Clubs) {
  const next = [];
  const ahead = ctx.db.query("fixtures").withIndex("by_droppedAt_and_kickoff", (q) => q.eq("droppedAt", undefined).gt("kickoff", now)).filter(premierLeagueOnly);
  for await (const fixture of ahead) {
    if (!playsIn(fixture, clubCode)) continue;
    next.push(await asMatch(fixture, clubs));
    if (next.length === NEXT_FIXTURES_SHOWN) break;
  }
  return next;
}
