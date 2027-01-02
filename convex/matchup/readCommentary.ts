import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { delayedFrom, earliestDelay } from "../football/matches/matchCommentary";
import { heldWithGoalAnswers } from "../football/matches/movedGoalLines";
import { scoreOf } from "../football/matches/matchScores";
import { playerById, unheldPlayerWords, type PlayerId } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import type { GameweekTeams } from "../gameweekScorer/gameweekScores";
import type { HeldMatch } from "../gameweekScorer/heldMatches";
import { inMatchOf, scoredByMatch, type TeamInGameweek } from "../gameweekScorer/teamGameweek";
import type { SlotPoints } from "../scoring/teamPoints";
import { inTenths } from "../scoring/values";
import { signedWords } from "../shared/numberWords";
import { handSetOf } from "../stats/matchRecordReads";
import { unreplacedIn } from "../stats/teamCountedStats";
import { thresholdStepsOf } from "./thresholdSteps";
import { vidiprinterTeam } from "./instructionLines";
import type { NamedMan } from "./matchupShape";
import { shownLine, vidiprinter, type PricedLine, type VidiprinterLine, type VidiprinterMatch, type VidiprinterPlayer } from "./vidiprinter";

// The commentary of the matches some teams' men play in, read and priced for them (vidiprinter.ts):
// the matchup's, for its two lineups (matchup.ts), and league home's matchday Vidiprinter, for every
// lineup's men whose points count, in the matchday's matches (home/leagueHome.ts; spec/12).

type TeamId = Id<"teams">;

export interface CommentaryReads {
  /** His row, or null for one the football sync doesn't hold. */
  player(playerId: PlayerId): Promise<Doc<"players"> | null>;
  /** His name, or the words for one the football sync doesn't hold. */
  name(playerId: PlayerId): Promise<string>;
  score(fixtureId: number): Promise<Doc<"matchScores"> | null>;
}

/** Each man and each match's score, each read once however many lines ask. */
export function commentaryReads(ctx: QueryCtx): CommentaryReads {
  const player = readOnce((playerId: PlayerId) => playerById(ctx, playerId));
  return {
    player,
    name: (playerId) => player(playerId).then((held) => held?.name ?? unheldPlayerWords(playerId)),
    score: readOnce((fixtureId: number) => scoreOf(ctx, fixtureId)),
  };
}

export interface CommentaryOf {
  /** Only the men whose points count, a starter not subbed off or a sub who came on: so every line
   *  priced moves a head-to-head. Otherwise every man on the lineups, bench included (spec/10). */
  countingOnly: boolean;
}

/** A line with whom it is about and, for each of the teams in the order asked, what it moves that
 *  team's score by: "+4", or null where it moves none of it (`columnOf`); a goal's match and score, null
 *  on any other line (`S10.37`); and the bench men whose points it shows, by name (`S10.38`). */
export interface TeamsLine extends VidiprinterLine {
  about: PlayerId[];
  columns: (string | null)[];
  score: string | null;
  bench: string[];
}

/** The lines, newest first, and the moment any of the matches' commentary is delayed from
 *  (matchCommentary.ts's `delayedFrom`), so no clock is read. */
export async function readCommentary(
  ctx: QueryCtx,
  inGameweek: GameweekTeams,
  teamIds: readonly TeamId[],
  reads: CommentaryReads,
  of: CommentaryOf,
): Promise<{ lines: TeamsLine[]; delayedFrom: number | null }> {
  const { lines, delays } = await commentaryByMatch(ctx, inGameweek, teamIds, reads, of);
  return { lines: lines.map(({ fixtureId: _match, men: _named, ...line }) => line), delayedFrom: earliestDelay(delays.map(({ delayedFrom }) => delayedFrom)) };
}

/** A line of `commentaryByMatch`'s, with its match and the men it is about by name, for league
 *  home's links (`S12.37`). */
type MatchLine = TeamsLine & { fixtureId: number; men: NamedMan[] };

/** `readCommentary`'s lines, each with its match, and each match's own delay, for a reader that
 *  keeps only some matches' lines (table/liveScores.ts): each match's lines are placed apart and
 *  only then sorted, so taking some matches' out of the newest first list leaves the rest as a
 *  read of those matches alone would have them. */
export async function commentaryByMatch(
  ctx: QueryCtx,
  inGameweek: GameweekTeams,
  teamIds: readonly TeamId[],
  reads: CommentaryReads,
  { countingOnly }: CommentaryOf,
): Promise<{ lines: MatchLine[]; delays: { fixtureId: number; delayedFrom: number | null }[] }> {
  const players = new Map<PlayerId, VidiprinterPlayer>();
  const matches = new Map<number, HeldMatch>();
  const counting: Counting[] = [];
  const benched = new Set<PlayerId>();
  for (const teamId of teamIds) {
    const scored = await inGameweek.slotsOf(teamId);
    const counts: Counting = new Map();
    counting.push(counts);
    for (const slot of [...scored.team.starters, ...scored.team.bench]) {
      if (countingOnly && !slot.counts) continue;
      const his = scored.matchesOf.get(slot.playerId) ?? [];
      for (const match of his) matches.set(match.fixture.fixtureId, match);
      const man = lineupMan(await reads.name(slot.playerId), slot, his, scored);
      // Only men who count: a starter no sub could replace moves nothing in a match but one overridden.
      const unmoved = new Set(countingOnly ? his.filter((match) => unreplacedIn(scored, slot.playerId, match)).map((match) => match.fixture.fixtureId) : []);
      players.set(slot.playerId, { ...man, inMatch: new Map([...man.inMatch].filter(([fixtureId]) => !unmoved.has(fixtureId))) });
      if (isBenched(slot, scored)) benched.add(slot.playerId);
      if (slot.counts) counts.set(slot.playerId, new Set(scoredByMatch(slot, his).flatMap(({ match, counted }) => (counted ? [match.fixture.fixtureId] : []))));
    }
  }
  const held = await Promise.all(
    [...matches.values()].map(async ({ fixture }) => ({
      fixture,
      row: await heldWithGoalAnswers(ctx, fixture.fixtureId),
      score: await reads.score(fixture.fixtureId),
      steps: await thresholdStepsOf(ctx, fixture.fixtureId),
      handSet: await handSetOf(ctx, fixture.fixtureId),
    })),
  );
  const read: VidiprinterMatch[] = held.flatMap(({ fixture, row, steps, handSet }) =>
    row === null ? [] : [{ fixtureId: fixture.fixtureId, kickoff: fixture.kickoff, lines: row.lines, steps, handSet }],
  );
  const lines = vidiprinter(read, players, inGameweek.set).map((line) => ({
    ...shownLine(line),
    fixtureId: line.priced.fixtureId,
    about: line.priced.about,
    men: line.priced.about.flatMap((playerId) => {
      const name = players.get(playerId)?.name;
      return name === undefined ? [] : [{ playerId, name }];
    }),
    columns: counting.map((counts) => columnOf(line, counts)),
    score: line.priced.score ?? null,
    bench: [...new Set(line.priced.moves.flatMap(({ playerId }) => (benched.has(playerId) ? [players.get(playerId)!.name] : [])))],
  }));
  return { lines, delays: held.map(({ fixture, row, score }) => ({ fixtureId: fixture.fixtureId, delayedFrom: row === null ? null : delayedFrom(row, score) })) };
}

/** A lineup's man as his lines are priced, on the matchup and the match page (match/matchPage.ts),
 *  so anything new that prices him is added once. `matches` are his in the gameweek. A bench man
 *  who hasn't come on is priced without his team's instructions and back line, as his greyed slot
 *  is (scoreTeam; spec/05); a starter subbed off keeps them, as his slot does. */
export function lineupMan(name: string, slot: SlotPoints, matches: readonly HeldMatch[], scored: Pick<TeamInGameweek, "scoring" | "instructions" | "team">): VidiprinterPlayer {
  return { name, cell: slot.cell, role: slot.role, line: slot.line, inLineup: true, inMatch: inMatchOf(slot, matches), team: isBenched(slot, scored) ? undefined : vidiprinterTeam(scored, slot.pricedCells !== undefined) };
}

/** Whether he is on the bench and hasn't come on. */
const isBenched = (slot: SlotPoints, { team }: Pick<TeamInGameweek, "team">) => !slot.counts && team.bench.some(({ playerId }) => playerId === slot.playerId);

/** Each man on a team's lineup whose points count, a starter not subbed off or a sub who came on, and
 *  the matches they count from (all but the lower under best match). */
type Counting = Map<PlayerId, ReadonlySet<number>>;

/** What a line moves a team's score by, in that team's column. A bench man's points show after his name
 *  alone, marked as the bench's (`S10.38`; Craig, 2 Jan 2027, which replaces his 1 Dec 2026 answer on #2856). */
function columnOf({ priced: { fixtureId, moves } }: PricedLine, counts: Counting): string | null {
  const counted = moves.filter(({ playerId }) => counts.get(playerId)?.has(fixtureId) === true);
  if (counted.length === 0) return null;
  return signedWords(inTenths(counted.reduce((total, { points }) => total + points, 0)));
}
