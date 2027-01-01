import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { positionOfSlot, slotLabelOf } from "../lineup/pitch";
import { namedRole, roleIn, type Role } from "../lineup/roles";
import { marksInOrder, marksOf } from "../match/matchMarks";
import type { SlotPoints } from "../scoring/teamPoints";
import { isPlaying } from "../football/matches/matchScores";
import { isFinished, isPostponed, overrideOf, type HeldMatch } from "../gameweekScorer/heldMatches";
import { satOut, scoredByMatch, type TeamInGameweek } from "../gameweekScorer/teamGameweek";
import { instructionLinesOf, namedCategoriesOf, roleLineOf } from "../scoring/breakdownShape";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import { MINUTES_STAT, statValue } from "../stats/matchRecords";
import { byKickoff, byKickoffOrder } from "../football/matches/fixtures";
import type { MatchBreakdown, MatchupPlace, MatchupSlot, SlotStatus } from "./matchupShape";

// The parts of a matchup slot that matchup.ts reads beside the scorer's points: his role, his
// place, his shirt, his status and his breakdown, which My team's Last GW block shows too (S12.44).

/** The role the scorer priced him in at his cell, so the matchup and the table never disagree; null
 *  out of position, where he takes none (spec/06 `S06.21`). Its run is read from the role set at his
 *  place (spec/05 Runs), so only its key is sent. */
export function pricedRole({ playerCode, cell, role, pricedCells }: SlotPoints): Pick<Role, "key" | "name"> | null {
  if (pricedCells !== undefined) return null;
  if (role === undefined) throw new Error(`player ${playerCode} plays at ${cell.area} ${cell.lane}, which has no roles`);
  return namedRole(roleIn(cell, role));
}

/** The slot he plays in: its lane and its label by the role he plays there, as the Tactics pitch
 *  labels it (spec/06 `S06.10`); by its position alone out of position, with no role to label it by. */
export const placeOf = ({ cell, role, pricedCells }: SlotPoints): MatchupPlace => ({
  lane: cell.lane,
  label: pricedCells === undefined ? slotLabelOf(cell, roleIn(cell, role).key) : positionOfSlot(cell),
});

/** His shirt on the matchup's pitch (#1026): his club, whose colours it wears and whose names the
 *  Stats view writes after his (spec/10 `S10.14`), and `number`, the one on it. `clubCode` is the club the
 *  scorer scored him at in the gameweek (TeamInGameweek's `clubOf`), so a man who has moved since
 *  wears his old club's shirt there (#4165). `club` reads a club once. */
export async function shirtOf(
  clubCode: number | null,
  number: number | null,
  club: (code: number) => Promise<Doc<"clubs"> | null>,
): Promise<Pick<MatchupSlot, "clubCode" | "club" | "number">> {
  const held = clubCode === null ? null : await club(clubCode);
  return {
    clubCode,
    club: held === null ? null : { name: held.name, shortName: held.shortName },
    number,
  };
}

/** On while any of his matches is; over once all are (at full time, though his points stay
 *  provisional until the match locks), naming the last to kick off; otherwise yet to play, at
 *  the next kickoff. A postponed match with no new date is left out first, as the scorer counts
 *  it never played (spec/05 `S05.4`, `S05.54`; #4648): undated ones sort last, so the finished
 *  case would otherwise name it. */
export async function statusOf(held: readonly HeldMatch[], score: (fixtureCode: number) => Promise<Doc<"matchScores"> | null>): Promise<SlotStatus> {
  const matches = held.filter((match) => !isPostponed(match));
  if (matches.length === 0) return { kind: "noMatch" };
  const states = await Promise.all(matches.map(async (match) => ({ match, score: await score(match.fixture.code) })));
  for (const { match, score } of states) {
    if (!isFinished(match) && score !== null && isPlaying(score.state)) {
      return { kind: "playing", fixtureCode: match.fixture.code, state: score.state, minute: score.minutes, stoppage: score.stoppage };
    }
  }
  const toCome = states.filter(({ match, score }) => !isFinished(match) && score?.state !== "fullTime").map(({ match }) => match.fixture);
  if (toCome.length === 0) return { kind: "finished", fixtureCode: byKickoff(matches.map(({ fixture }) => fixture)).at(-1)!.code };
  const [next] = byKickoff(toCome);
  return { kind: "yetToPlay", fixtureCode: next.code, kickoff: next.kickoff };
}

/** The log when the football sync doesn't hold a match's club, so his breakdown names it by kickoff. */
export const missingClubLog = (fixtureCode: number, clubCode: number) =>
  `match ${fixtureCode}'s club ${clubCode} isn't in the football sync, so the matchup's breakdown names the match by its kickoff`;

/** A match as his breakdown names it (#1026, "NFO 1–0 BRE 67'"): its clubs' names, short and full, null for
 *  one the football sync doesn't hold (logged, so a missing club is never silent), and its score
 *  and clock as the newest read gives them, null before any. */
export async function namedMatch(
  fixture: Pick<Doc<"fixtures">, "code" | "homeClubCode" | "awayClubCode">,
  club: (code: number) => Promise<Doc<"clubs"> | null>,
  score: (fixtureCode: number) => Promise<Doc<"matchScores"> | null>,
): Promise<Pick<MatchBreakdown, "home" | "away" | "homeName" | "awayName" | "score">> {
  const read = await score(fixture.code);
  const heldClub = async (clubCode: number) => {
    const held = await club(clubCode);
    if (held === null) console.warn(missingClubLog(fixture.code, clubCode));
    return held;
  };
  const home = await heldClub(fixture.homeClubCode);
  const away = await heldClub(fixture.awayClubCode);
  return {
    home: home?.shortName ?? null,
    away: away?.shortName ?? null,
    homeName: home?.name ?? null,
    awayName: away?.name ?? null,
    score:
      read === null
        ? null
        : { state: read.state, homeGoals: read.homeGoals, awayGoals: read.awayGoals, minutes: read.minutes, stoppage: read.stoppage },
  };
}

/** What a breakdown reads once a screen: each club and each match's score. */
type BreakdownReads = {
  club: (code: number) => Promise<Doc<"clubs"> | null>;
  score: (fixtureCode: number) => Promise<Doc<"matchScores"> | null>;
};

/** Each of his matches as his slot scored it, kickoff first: its categories, his role's line and
 *  the league's override, from the scorer's own points, so they add up to his. */
export async function breakdownOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  { ownStats }: StoredScoringSet,
  { club, score }: BreakdownReads,
  slotPoints: SlotPoints,
  matches: readonly HeldMatch[],
  instructions: TeamInGameweek["instructions"],
): Promise<MatchBreakdown[]> {
  const { playerCode } = slotPoints;
  const scored = scoredByMatch(slotPoints, matches).toSorted((one, other) => byKickoffOrder(one.match.fixture, other.match.fixture));
  return Promise.all(
    scored.map(async ({ match, points: { total, categories, role, instructions: instructed, neverPlayed }, counted }) => {
      const { fixture, overrides, records } = match;
      const overridden = overrides.has(playerCode) ? await overrideOf(ctx, leagueId, fixture.code, playerCode) : null;
      const record = records.get(playerCode);
      const marks = marksOf(record?.stats);
      return {
        fixtureCode: fixture.code,
        kickoff: fixture.kickoff,
        ...(await namedMatch(fixture, club, score)),
        points: total,
        minutes: record === undefined ? null : statValue(record, MINUTES_STAT),
        counted,
        ...(neverPlayed && { neverPlayed }),
        ...(!neverPlayed && satOut(match, playerCode) && { didNotPlay: true as const }),
        ...(marksInOrder(marks).length > 0 && { marks }),
        categories: namedCategoriesOf(categories, ownStats),
        ...(role === undefined ? {} : { role: roleLineOf(role, ownStats) }),
        ...(instructed === undefined ? {} : { instructions: instructionLinesOf(instructed, instructions, ownStats) }),
        override: overridden === null ? null : { points: overridden.points, reason: overridden.reason },
      };
    }),
  );
}
