// The matchup's and the match page's commentary (spec/10, The matchup, as a live match; The
// commentary; #44, #835): every stored line of every match with the men in it, newest first across
// the matches, with what each line is worth to the men it is priced for: the two lineups' men,
// bench included, on the matchup; every man in the match on the match page, owned or not. A goal,
// an assist, a card or an own goal shows the points it moves; a threshold line shows any other
// movement of his points, up or down ("~58' Rice: 3 key passes, +1", "~71' Saliba: 2 goals
// conceded, −1"; thresholdSteps.ts); a move of his team's instructions has its own line, just
// above the one that moved it ("~71' Rice: Get stuck in", +1; instructionLines.ts), so a goal
// gets one more line per instruction it moves, uncapped: each man has at most his team's two; the
// kick-off line names the lineups' men in the match, once their records are in, and the
// full-time line lists the lineups' men who played, with their points in the match. Priced by the
// slot and role each man is priced at, under the site's
// set in force in the gameweek, which never changes once the gameweek has begun (spec/14), so a
// past matchup's lines keep the points they showed. Pure: matchup.ts and matchPage.ts read what
// it needs.
//
// No line for an auto-sub: whether a man played is known only after his match (spec/10).

import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { FEED_TYPE, isKickOff, withFullTimePoints, withKickOffMen } from "../football/matches/commentary";
import type { InMatch } from "../gameweekScorer/teamGameweek";
import type { Instruction } from "../lineup/instructions";
import type { Cell } from "../lineup/pitch";
import { pricedCell, type TeamScoring } from "../scoring/scoring";
import { instructionLines, instructionStep } from "./instructionLines";
import { eventMove, handSetCounts, handSetLines, pricedAt, statWords, tallyKey, totalOf, worth, type HandSetFigure } from "./handSetLines";
import { inPricingOrder, roleStep, runningRecords } from "./runningRecord";
import type { ScoringSet } from "../scoring/scoringSet";
import { inTenths } from "../scoring/values";
import { EVENT_STATS } from "../stats/matchRecords";
import { SECOND_YELLOWS } from "../scoring/statKeys";
import { stepPoints } from "./thresholdSteps";
import type { Line } from "../shared/lineNames";
import type { PlayerId } from "../football/clubs/players";
import { HALF_MINUTES, LINEUPS_OUT_BEFORE_KICKOFF_MS, MINUTE_MS } from "../shared/time";
import type { commentaryLine } from "../schema";

type StoredLine = Infer<typeof commentaryLine>;
/** One step as a read stored it, with that read's clock, or marked as from full time on. */
export type StoredStep = Doc<"thresholdStepReads">["steps"][number] & Pick<Doc<"thresholdStepReads">, "minute" | "fullTime">;
/** How far after a match's newest line a step from full time on sorts: just after it. */
const AFTER_THE_LAST_MS = 1;

export interface VidiprinterMatch {
  fixtureId: number;
  kickoff: number | null;
  /** Newest first, as stored. */
  lines: readonly StoredLine[];
  /** Oldest first, as stored. */
  steps: readonly StoredStep[];
  /** The admin's figures for the match's men (`S07.17`), laid over its goal, assist and card lines
   *  (handSetLines.ts); none where left out. */
  handSet?: readonly HandSetFigure[];
}

/** One man a line is priced for: his name, the cell and role he is priced at, whether a lineup
 *  holds him, and each match he has a record in. */
export interface VidiprinterPlayer {
  name: string;
  cell: Cell;
  /** His slot's role, so a line's points carry its adjustment as his slot's do (spec/14). Not
   *  optional, so a caller can't leave it out and price his lines without it. */
  role: string | undefined;
  /** His line in a classic league, priced in place of his cell and role (spec/22 `S22.19`, `S22.8`);
   *  undefined in any other league. Not optional, for the same reason as `role`. */
  line: Line | undefined;
  /** Whether one of the league's lineups holds him: only they are named on the full-time line. A
   *  man in none is priced as his player card opens on him (match/unownedPoints.ts). */
  inLineup: boolean;
  inMatch: InMatch;
  /** His team's instructions, each move of which has its own line; undefined for a man in no
   *  lineup, or a team with none. Not optional, for the same reason as `role`. */
  team: VidiprinterTeam | undefined;
}

/** A lineup's team instructions as its lines price them, with the league's, which name them. */
export interface VidiprinterTeam {
  scoring: TeamScoring;
  instructions: readonly Instruction[];
}

export interface VidiprinterLine {
  /** Unique across the matchup's lines. */
  key: string;
  text: string;
  /** What it is worth to the men it is priced for: "+4" where the line names one man, else "Saka +4,
   *  Ødegaard +3"; null when it moves none of them. */
  points: string | null;
}

/** What a line moves one man's points by, in tenths' arithmetic (inTenths). */
export interface LineMove {
  playerId: PlayerId;
  points: number;
}

/** A line as priced, with whom it is about and what it moves each of them by, for a caller that
 *  adds them up its own way: the matchup's column per team (readCommentary.ts). Never sent as it
 *  is: `shownLine` keeps what a screen shows. */
export interface PricedLine extends VidiprinterLine {
  priced: {
    fixtureId: number;
    /** The men it is priced for that it names, or lists at full time: the tapped man's lines on
     *  the matchup (the approved picture's cyan bar). */
    about: PlayerId[];
    /** What it moves each of them by; none where it moves no one's points. */
    moves: LineMove[];
    /** A goal's match and the score it made, where the feed sent one (`S10.37`). */
    score?: string;
  };
}

/** A line as a screen shows it, without what a caller added to it. */
export const shownLine = ({ key, text, points }: VidiprinterLine): VidiprinterLine => ({ key, text, points });

/** Which stat each man a line names moves, by the feed's type, in the order the line names them. The
 *  assist rules can give a penalty or an own goal an assister too (spec/24 S24.5, S24.11). */
const STATS_MOVED: Readonly<Record<string, readonly string[]>> = {
  [FEED_TYPE.goal]: [EVENT_STATS.goals, EVENT_STATS.assists],
  [FEED_TYPE.penaltyGoal]: [EVENT_STATS.goals, EVENT_STATS.assists],
  [FEED_TYPE.yellowCard]: [EVENT_STATS.yellowCards],
  [FEED_TYPE.secondYellow]: [EVENT_STATS.redCards],
  [FEED_TYPE.redCard]: [EVENT_STATS.redCards],
  [FEED_TYPE.ownGoal]: [EVENT_STATS.ownGoals, EVENT_STATS.assists],
};

/** The break after the first half, so a second-half line sorts after the first half's added time. */
const HALF_TIME_MINUTES = 15;

interface Placed {
  line: PricedLine;
  /** About when it happened, which sorts the matches' lines among each other. */
  at: number;
  kickoff: number;
  /** Its place in its own match, newest first. */
  order: number;
}

/** Every line of the `matches`, newest first, each with its worth to the `players`. */
export function vidiprinter(
  matches: readonly VidiprinterMatch[],
  players: ReadonlyMap<PlayerId, VidiprinterPlayer>,
  set: ScoringSet,
): PricedLine[] {
  const placed = matches.flatMap((match) => placedOf(match, players, set));
  return placed.toSorted((one, other) => other.at - one.at || other.kickoff - one.kickoff || one.order - other.order).map(({ line }) => line);
}

/** A stored commentary line's key, the one the screens key its row on, priced or not. */
export const storedLineKey = (fixtureId: number, sourceId: number) => `${fixtureId}:${sourceId}`;

/** The men as this match prices them: one out of position at his own position's slot in it, which his
 *  slot's points used (spec/06 `S06.21`). */
const pricedIn = (fixtureId: number, players: ReadonlyMap<PlayerId, VidiprinterPlayer>): ReadonlyMap<PlayerId, VidiprinterPlayer> =>
  new Map([...players].map(([playerId, player]) => [playerId, { ...player, cell: player.inMatch.get(fixtureId)?.pricedCell ?? player.cell }]));

function placedOf(match: VidiprinterMatch, standing: ReadonlyMap<PlayerId, VidiprinterPlayer>, set: ScoringSet): Placed[] {
  const players = pricedIn(match.fixtureId, standing);
  const kickoff = match.kickoff ?? 0;
  const placed: Placed[] = [];
  // Oldest first, so each goal or card is counted in turn, and each line sorts no earlier than the
  // one before it: the full-time line's minute is always 1, and an untimed line has none.
  const counted = new Map<string, number>();
  const held = handSetCounts(match.handSet ?? []);
  // An untimed line sorts from when the lineups are out.
  let at = kickoff - LINEUPS_OUT_BEFORE_KICKOFF_MS;
  match.lines.toReversed().forEach((stored, index) => {
    at = Math.max(at, atMinute(kickoff, stored.minute ?? null, stored.addedMinute ?? null));
    const key = storedLineKey(match.fixtureId, stored.sourceId);
    const instructed: PricedLine[] = [];
    const line = { key, ...priced(stored, match.fixtureId, players, set, { counted, held }, instructed) };
    const order = match.lines.length - index;
    // Each instruction it moved has its own line just above it: what it led to.
    for (const each of instructed) placed.push({ line: { ...each, key: `${key}${each.key}` }, at, kickoff, order: order - 0.5 });
    placed.push({ line, at, kickoff, order });
  });
  // A figure the admin set above what the lines show has its own line, placed as a step's (#4633).
  const steps = [...thresholdLines(match, players, set), ...handSetLines(match, players, set, counted)];
  // A step with no clock read sorts at its match's kickoff, never before the lineups.
  for (const { line, minute } of steps.filter(({ fullTime }) => !fullTime)) {
    placed.push({ line, at: minute === null ? kickoff : atMinute(kickoff, minute, null), kickoff, order: 0 });
  }
  // One from full time on sorts at the end of the match, after every other line (#4141).
  const end = Math.max(at, ...placed.map((each) => each.at)) + AFTER_THE_LAST_MS;
  for (const { line } of steps.filter(({ fullTime }) => fullTime)) placed.push({ line, at: end, kickoff, order: 0 });
  return placed;
}

/** A stored line with its worth: the kick-off line with the lineups' men in the match, in lineup
 *  order, the full-time line with the lineups' men's points in the match,
 *  a goal, an assist, a card or an own goal with the points it moves, never past the admin's figure
 *  (`held`, `eventMove`), its team instructions' moves apart, each put in `instructed` with a key to
 *  follow the line's. */
function priced(
  stored: StoredLine,
  fixtureId: number,
  players: ReadonlyMap<PlayerId, VidiprinterPlayer>,
  set: ScoringSet,
  { counted, held }: { counted: Map<string, number>; held: ReadonlyMap<string, number> },
  instructed: PricedLine[],
): Omit<PricedLine, "key"> {
  if (stored.type === FEED_TYPE.matchEnds) {
    const played = fullTimePoints(fixtureId, players);
    return { text: withFullTimePoints(stored.text, played), points: null, priced: { fixtureId, about: played.map(({ playerId }) => playerId), moves: [] } };
  }
  if (isKickOff(stored)) {
    const men = [...players].filter(([, { inLineup, inMatch }]) => inLineup && inMatch.has(fixtureId));
    return { text: withKickOffMen(stored.text, men.map(([, { name }]) => name)), points: null, priced: { fixtureId, about: men.map(([playerId]) => playerId), moves: [] } };
  }
  const codes = stored.playerIds ?? [];
  const about = [...new Set(codes.filter((code): code is PlayerId => code !== null && code !== undefined && players.has(code)))];
  const moves = (STATS_MOVED[stored.type ?? ""] ?? []).flatMap((stat, index) => {
    const code = codes[index];
    if (code === undefined || code === null) return [];
    const nth = (counted.get(tallyKey(code, stat)) ?? 0) + 1;
    counted.set(tallyKey(code, stat), nth);
    if (stored.type === FEED_TYPE.secondYellow) counted.set(tallyKey(code, SECOND_YELLOWS), (counted.get(tallyKey(code, SECOND_YELLOWS)) ?? 0) + 1);
    const player = players.get(code);
    const stats = player?.inMatch.get(fixtureId)?.stats ?? null;
    // Not a man it is priced for, or his record not yet whole: nothing to price him by yet. The
    // line shows unpriced until a read brings it, as his slot shows "—".
    if (player === undefined || stats === null) return [];
    const when = stored.minute == null ? "" : `${stored.minute}${stored.addedMinute ? `+${stored.addedMinute}` : ""}' `;
    const moved = eventMove(stats, code, stat, stored.type === FEED_TYPE.secondYellow, counted, held);
    instructed.push(...instructionLines(moved, { key: `:${stat}:${nth}`, when, fixtureId, playerId: code }, player, set));
    const points = inTenths(totalOf(moved.after, player, set) - totalOf(moved.before, player, set));
    return points === 0 ? [] : [{ playerId: code, name: player.name, points }];
  });
  return { text: stored.text, points: worth(moves, codes.length), priced: { fixtureId, about, moves, score: stored.score } };
}

/** The lineups' men who played in the match, most points first. */
function fullTimePoints(fixtureId: number, players: ReadonlyMap<PlayerId, VidiprinterPlayer>) {
  return [...players]
    .flatMap(([playerId, { name, inLineup, inMatch }]) => {
      const his = inMatch.get(fixtureId);
      return inLineup && his?.played && his.points !== null ? [{ playerId, name, points: his.points }] : [];
    })
    .sort((one, other) => other.points - one.points || one.name.localeCompare(other.name));
}

/** Each step a man it is priced for made, priced where his total is (`pricedAt`), by his team's
 *  back line and in his role: a line where it moves his points, up or down. A step the same as the
 *  last shown for him and its stat (a feed's count put back and sent again, stored before falling
 *  steps were) is not shown twice; one that keeps his minutes before is a move each time (#4829). */
function thresholdLines(match: VidiprinterMatch, players: ReadonlyMap<PlayerId, VidiprinterPlayer>, set: ScoringSet) {
  const lastShown = new Map<string, StoredStep>();
  const running = runningRecords(match.steps, set);
  return inPricingOrder(match.steps).flatMap(({ step, index }) => {
    const player = players.get(step.playerId);
    const key = tallyKey(step.playerId, step.stat);
    const last = lastShown.get(key);
    // Not a man priced in this match (Home's feed leaves out a starter no sub could replace): no line.
    if (player === undefined || !player.inMatch.has(match.fixtureId) || (step.minutesBefore === undefined && last !== undefined && last.from === step.from && last.to === step.to)) return [];
    const moved = running.step(step, player.inMatch.get(match.fixtureId)?.stats ?? null);
    const points = inTenths(stepPoints(step, set, pricedCell(pricedAt(player)), player.team?.scoring) + roleStep(moved, player.role, set));
    const when = step.minute === null ? "" : `~${step.minute}' `;
    const lineKey = `${match.fixtureId}:step:${index}`;
    const instructed = moved === null ? [] : instructionStep(moved, { key: lineKey, when, fixtureId: match.fixtureId, playerId: step.playerId }, player, set);
    if (points === 0 && instructed.length === 0) return [];
    lastShown.set(key, step);
    const text = `${when}${player.name}: ${statWords(step.stat, step.to, set)}`;
    const line: PricedLine = {
      key: lineKey,
      text,
      points: worth([{ name: player.name, points }], 1),
      priced: { fixtureId: match.fixtureId, about: [step.playerId], moves: [{ playerId: step.playerId, points }] },
    };
    // The step's own line only where it moved his points by its rules or role; each instruction it
    // moved just above it, as a goal's or a card's are.
    return [...instructed, ...(points === 0 ? [] : [line])].map((each) => ({ line: each, minute: step.minute, fullTime: step.fullTime === true }));
  });
}

/** About when a minute of the match fell, as a line or the clock counts it: the second half's
 *  minutes past the break. An untimed line falls before any. */
function atMinute(kickoff: number, minute: number | null, addedMinute: number | null): number {
  if (minute === null) return Number.NEGATIVE_INFINITY;
  const elapsed = minute + (addedMinute ?? 0) + (minute > HALF_MINUTES ? HALF_TIME_MINUTES : 0);
  return kickoff + elapsed * MINUTE_MS;
}
