import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { Instruction } from "../lineup/instructions";
import { positionOfSlot } from "../lineup/pitch";
import { cardPoints, type CardPoints } from "./cardPoints";
import type { Position } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import { seasonRules } from "../rules/rulesHistory";
import { leagueScoringByGameweek } from "../scoring/siteVersions";
import { takeAllOrThrow } from "../shared/cappedRead";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { readOnce } from "../shared/readOnce";
import { finishedSeasonOf, passedDeadlinesOf } from "../gameweeks/passedDeadlines";
import { squadMovesFrom } from "../squads/squadPlace";
import { isWhole, PLAYER_RECORDS_MOST, statsIfWhole } from "../stats/matchRecords";
import { isPlayedInFinishedSeason, isPlayedThisSeason, playerRecords, seasonRecordsOf, type SeasonRecord } from "../stats/seasonRecords";
import { statusOf } from "../stats/matchRecordReads";
import { begunGameweeks, squadGameweek } from "./gameweekScores";
import type { PlayerRows } from "./squadInputs";
import { isMatchFinal } from "./heldMatches";
import { leagueReads, slotInMatch, type TeamInGameweek } from "./teamGameweek";

// A player's matches in a league as his team scored them (#577; spec/12, The player card and
// Squad): where the Squad tab reads his points from, and the card his role's line, the league's
// override and whether his points may still move (the card's figures are his base points,
// cardPoints.ts's basePoints). A gameweek the league has
// begun whose lineup names him is read from the league's gameweek scorer (gameweekScores.ts's
// squadGameweek), as the table scores it: auto-subs and the league's overrides in, live and
// provisional until final. One who counted shows his slot's points, at the slot and role he
// started in or took over; one who didn't, a bench player who stayed there, what he would score at
// his best position, labelled as not counted. In a league
// whose double gameweeks count the best match, his other match there is his slot's points, labelled
// as not counted too, as the table left it out (scoring.ts's countedMatches). Any other match
// is priced at his best position; in a classic league, by his line now (spec/22 `S22.19`). A match
// from before he joined his team stays at his best position until what his old team got from him
// is built (SPEC.md, Later).

/** The most overrides of one player a league holds, every season's: a commissioner corrects a
 *  handful a season, so a season's records is years of them. More throws, never a silent cut. */
const PLAYER_OVERRIDES_MOST = PLAYER_RECORDS_MOST;

/** One of his matches as his team scored it. */
interface ScoredMatch extends SeasonRecord {
  /** Its total is the league's override where it holds one. */
  points: CardPoints;
  /** Whether his team got these points: his slot's, and counted there. */
  counted: boolean;
  /** What the match adds to his own gameweek's points, benched or not (spec/12 `S12.49`): his
   *  slot's, as the matchup shows him there, or `points` where no lineup of this team names him;
   *  0 for the match a best-match league leaves out; null while it can't be priced. */
  inGameweek: number | null;
  /** Whether he stood in his team's scoring eleven that gameweek: a starter not subbed off, or a
   *  sub who came on (spec/12, Squad's Started; Craig, 6 Nov 2026, #1005). Under best match, his
   *  other match there too, though its points aren't counted. */
  inEleven: boolean;
  override: Doc<"pointsOverrides"> | null;
  /** The league's team instructions that gameweek, which name his points' instruction lines;
   *  absent where no lineup of this team counts him. */
  leagueInstructions?: readonly Instruction[];
  /** Until the match is locked and his record whole, and, from a lineup, until every man in it
   *  is final, as auto-subs can still change. */
  provisional: boolean;
}

/** A player's season's matches, in the order his records were filed, with the site's scoring set
 *  in force each gameweek, which they were priced under. */
interface ScoredMatches {
  setIn: (gameweek: number) => StoredScoringSet;
  of: (player: { playerId: number; positions: readonly Position[] }) => Promise<ScoredMatch[]>;
}

/** His matches as `teamId` scored them: his team in the league now, or null for a free agent. Each
 *  player's rows and each gameweek's scoring are read once, however many players are asked for. */
export async function scoredMatches(ctx: QueryCtx, league: Doc<"leagues">, teamId: Id<"teams"> | null): Promise<ScoredMatches> {
  const setIn = await leagueScoringByGameweek(ctx, league._id);
  // Once the league's season is over, its own season's records, never a later one's (#4499).
  const finished = await finishedSeasonOf(ctx, league._id);
  const season = finished ?? (await heldFixturesSeason(ctx));
  const counts = finished === null ? isPlayedThisSeason : isPlayedInFinishedSeason;
  const heldRowsOf = readOnce((code: number) => heldRows(ctx, league._id, code, season));
  const teamGameweekOf = teamId === null ? null : await teamGameweeks(ctx, league, teamId, heldRowsOf, setIn);
  const lineOf = await cardLinesIn(ctx, league._id);
  const of = async ({ playerId, positions }: { playerId: number; positions: readonly Position[] }) => {
    const { records, overrides } = await heldRowsOf(playerId);
    const line = await lineOf(playerId);
    return Promise.all(
      (await seasonRecordsOf(ctx, playerId, records, undefined, counts)).map(async (held) => {
        const override = overrides.get(held.fixture.fixtureId) ?? null;
        const team = teamGameweekOf === null ? null : await teamGameweekOf(held.gameweek);
        const fromTeam = team === null ? null : asScored(team, playerId, held.fixture.fixtureId);
        if (fromTeam?.counts) {
          const { points, counted, inGameweek, provisional } = fromTeam;
          return { ...held, points, counted, inGameweek, inEleven: true, override, leagueInstructions: team?.instructions, provisional };
        }
        const best = cardPoints(statsIfWhole(held.record), setIn(held.gameweek), positions, line);
        const points = { ...best, total: override?.points ?? best.total, ...(fromTeam === null ? {} : { scoredAs: "notCounted" as const }) };
        const provisional = fromTeam?.provisional ?? (!isWhole(held.record) || !isMatchFinal({ status: await statusOf(ctx, held.fixture.fixtureId) }));
        return { ...held, points, counted: false, inGameweek: fromTeam === null ? points.total : fromTeam.inGameweek, inEleven: false, override, provisional };
      }),
    );
  };
  return { setIn, of };
}

/** His records this season and the league's overrides of his points, as held. */
interface HeldRows {
  records: Doc<"playerMatchStats">[];
  overrides: Map<number, Doc<"pointsOverrides">>;
}

/** `season` is the one the matches held are for, null while none has a kickoff, so none is played. */
async function heldRows(ctx: QueryCtx, leagueId: Id<"leagues">, playerId: number, season: number | null): Promise<HeldRows> {
  return { records: season === null ? [] : await playerRecords(ctx, playerId, season), overrides: await overridesOf(ctx, leagueId, playerId) };
}

/** The team's scoring in each gameweek the league has begun, read once a gameweek; null for a
 *  gameweek it hasn't.
 *  A set holding a rule no longer sound throws, as the card's best-position pricing always has
 *  (#287). */
async function teamGameweeks(ctx: QueryCtx, league: Doc<"leagues">, teamId: Id<"teams">, heldRowsOf: (code: number) => Promise<HeldRows>, setIn: ScoredMatches["setIn"]) {
  const season = await seasonRules(ctx, league._id);
  const reads = await leagueReads(ctx, league, season, setIn);
  const begun = new Set(await begunGameweeks(ctx, league));
  // The league's squad moves read once from the earliest begun deadline, each gameweek its slice
  // since its own (#1542), rather than read again for each gameweek.
  const deadlines = await passedDeadlinesOf(ctx, league._id);
  const movesSinceOf = squadMovesFrom(ctx, league._id, Math.min(...[...begun].map((gameweek) => deadlines.get(gameweek)!)));
  const rowsByMatch = async (code: number): Promise<PlayerRows> => {
    const { records, overrides } = await heldRowsOf(code);
    return {
      records: new Map(records.map((record) => [record.fixtureId, record])),
      overrides: new Map([...overrides].map(([fixtureId, override]) => [fixtureId, override.points])),
    };
  };
  const scoredIn = readOnce((gameweek: number) => squadGameweek(ctx, reads, gameweek, teamId, rowsByMatch, movesSinceOf).then(({ slotsOf }) => slotsOf(teamId)));
  return (gameweek: number) => (begun.has(gameweek) ? scoredIn(gameweek) : null);
}

/** His match in the team's gameweek: whether his slot counted, whether his slot's points count the
 *  match, its points at the cell he was priced at, labelled not counted where his slot's points
 *  leave it out, and whether they may still move; null when the lineup doesn't name him. */
function asScored(scored: TeamInGameweek, playerId: number, fixtureId: number) {
  const found = slotInMatch(scored, playerId, fixtureId);
  if (found === null) return null;
  const { slot, inMatch } = found;
  // teamInGameweek takes every match he has a record in, so one missing is data gone wrong.
  if (inMatch === null) throw new Error(`Player ${playerId}'s match ${fixtureId} isn't among his team's matches that gameweek`);
  const points: CardPoints = { scoredAs: inMatch.counted ? "slot" : "notCounted", position: positionOfSlot(inMatch.pricedCell), ...inMatch.points };
  // A man's points are final once his matches lock (teamPoints.ts), but who counts only once every man's are.
  const { team } = scored;
  return { counts: slot.counts, counted: inMatch.counted, inGameweek: inMatch.counted || points.total === null ? points.total : 0, points, provisional: [...team.starters, ...team.bench].some((each) => each.provisional) };
}

/** The league's overrides of his points, by match. */
async function overridesOf(ctx: QueryCtx, leagueId: Id<"leagues">, playerId: number): Promise<Map<number, Doc<"pointsOverrides">>> {
  const rows = await takeAllOrThrow(
    ctx.db.query("pointsOverrides").withIndex("by_leagueId_and_playerId", (q) => q.eq("leagueId", leagueId).eq("playerId", playerId)),
    PLAYER_OVERRIDES_MOST,
    `League ${leagueId} holds more than ${PLAYER_OVERRIDES_MOST} overrides for player ${playerId}, so his season would be cut short`,
  );
  return new Map(rows.map((row) => [row.fixtureId, row]));
}
