import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { delayedFrom, earliestDelay } from "../football/matches/matchCommentary";
import { heldWithGoalAnswers } from "../football/matches/movedGoalLines";
import { scoreOf } from "../football/matches/matchScores";
import { playerByCode, unheldPlayerWords, type PlayerCode } from "../football/clubs/players";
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
  player(playerCode: PlayerCode): Promise<Doc<"players"> | null>;
  /** His name, or the words for one the football sync doesn't hold. */
  name(playerCode: PlayerCode): Promise<string>;
  score(fixtureCode: number): Promise<Doc<"matchScores"> | null>;
}

/** Each man and each match's score, each read once however many lines ask. */
export function commentaryReads(ctx: QueryCtx): CommentaryReads {
  const player = readOnce((playerCode: PlayerCode) => playerByCode(ctx, playerCode));
  return {
    player,
    name: (playerCode) => player(playerCode).then((held) => held?.name ?? unheldPlayerWords(playerCode)),
    score: readOnce((fixtureCode: number) => scoreOf(ctx, fixtureCode)),
  };
}

export interface CommentaryOf {
  /** Only the men whose points count, a starter not subbed off or a sub who came on: so every line
   *  priced moves a head-to-head. Otherwise every man on the lineups, bench included (spec/10). */
  countingOnly: boolean;
}

/** A line with whom it is about and, for each of the teams in the order asked, what it is worth to
 *  that team's men, bench included: "+4", or null where it names none of them (`columnOf`). */
export interface TeamsLine extends VidiprinterLine {
  about: PlayerCode[];
  columns: (string | null)[];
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
  return { lines: lines.map(({ fixtureCode: _match, men: _named, ...line }) => line), delayedFrom: earliestDelay(delays.map(({ delayedFrom }) => delayedFrom)) };
}

/** A line of `commentaryByMatch`'s, with its match and the men it is about by name, for league
 *  home's links (`S12.37`). */
type MatchLine = TeamsLine & { fixtureCode: number; men: NamedMan[] };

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
): Promise<{ lines: MatchLine[]; delays: { fixtureCode: number; delayedFrom: number | null }[] }> {
  const players = new Map<PlayerCode, VidiprinterPlayer>();
  const matches = new Map<number, HeldMatch>();
  const counting: Counting[] = [];
  for (const teamId of teamIds) {
    const scored = await inGameweek.slotsOf(teamId);
    const counts: Counting = new Map();
    counting.push(counts);
    for (const slot of [...scored.team.starters, ...scored.team.bench]) {
      if (countingOnly && !slot.counts) continue;
      const his = scored.matchesOf.get(slot.playerCode) ?? [];
      for (const match of his) matches.set(match.fixture.code, match);
      const man = lineupMan(await reads.name(slot.playerCode), slot, his, scored);
      // Only men who count: a starter no sub could replace moves nothing in a match but one overridden.
      const unmoved = new Set(countingOnly ? his.filter((match) => unreplacedIn(scored, slot.playerCode, match)).map((match) => match.fixture.code) : []);
      players.set(slot.playerCode, { ...man, inMatch: new Map([...man.inMatch].filter(([fixtureCode]) => !unmoved.has(fixtureCode))) });
      const shown = slot.counts ? scoredByMatch(slot, his).flatMap(({ match, counted }) => (counted ? [match] : [])) : his;
      counts.set(slot.playerCode, new Set(shown.map((match) => match.fixture.code)));
    }
  }
  const held = await Promise.all(
    [...matches.values()].map(async ({ fixture }) => ({
      fixture,
      row: await heldWithGoalAnswers(ctx, fixture.code),
      score: await reads.score(fixture.code),
      steps: await thresholdStepsOf(ctx, fixture.code),
      handSet: await handSetOf(ctx, fixture.code),
    })),
  );
  const read: VidiprinterMatch[] = held.flatMap(({ fixture, row, steps, handSet }) =>
    row === null ? [] : [{ fixtureCode: fixture.code, kickoff: fixture.kickoff, lines: row.lines, steps, handSet }],
  );
  const lines = vidiprinter(read, players, inGameweek.set).map((line) => ({
    ...shownLine(line),
    fixtureCode: line.priced.fixtureCode,
    about: line.priced.about,
    men: line.priced.about.flatMap((playerCode) => {
      const name = players.get(playerCode)?.name;
      return name === undefined ? [] : [{ playerCode, name }];
    }),
    columns: counting.map((counts) => columnOf(line, counts)),
  }));
  return { lines, delays: held.map(({ fixture, row, score }) => ({ fixtureCode: fixture.code, delayedFrom: row === null ? null : delayedFrom(row, score) })) };
}

/** A lineup's man as his lines are priced, on the matchup and the match page (match/matchPage.ts),
 *  so anything new that prices him is added once. `matches` are his in the gameweek. A bench man
 *  who hasn't come on is priced without his team's instructions and back line, as his greyed slot
 *  is (scoreTeam; spec/05); a starter subbed off keeps them, as his slot does. */
export function lineupMan(name: string, slot: SlotPoints, matches: readonly HeldMatch[], scored: Pick<TeamInGameweek, "scoring" | "instructions" | "team">): VidiprinterPlayer {
  const benched = !slot.counts && scored.team.bench.some(({ playerCode }) => playerCode === slot.playerCode);
  return { name, cell: slot.cell, role: slot.role, line: slot.line, inLineup: true, inMatch: inMatchOf(slot, matches), team: benched ? undefined : vidiprinterTeam(scored, slot.pricedCells !== undefined) };
}

/** Each man on a team's lineup and the matches whose lines show in its column: for one whose points
 *  count, a starter not subbed off or a sub who came on, the matches his points there count from
 *  (all but the lower under best match); for a bench man, every match he plays in. */
type Counting = Map<PlayerCode, ReadonlySet<number>>;

/** What a line's men on a team's lineup earn, in that team's column: a bench man's points show too,
 *  though the team's score counts only the men whose points count (spec/10, The commentary: "for
 *  every player, owned or not, bench included"; Craig, 1 Dec 2026, on #2856: "show his points"). */
function columnOf({ priced: { fixtureCode, moves } }: PricedLine, counts: Counting): string | null {
  const counted = moves.filter(({ playerCode }) => counts.get(playerCode)?.has(fixtureCode) === true);
  if (counted.length === 0) return null;
  return signedWords(inTenths(counted.reduce((total, { points }) => total + points, 0)));
}
