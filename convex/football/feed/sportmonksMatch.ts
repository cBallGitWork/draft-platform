// One Sportmonks match (#1391) as ours: its score and clock, and, from a live read, its lineups
// (starters, bench, formation places), each man's stats so far (`lineups.details`) and its events
// timeline (goals, cards, substitutions, VAR, by minute). Its text commentary, which the assist
// rules read (#2811, sportmonksAssists.ts), comes only where the read asks for `comments`, as the
// live read does (#2819; `LIVE_INCLUDES` in sportmonksUrls.ts).

import type { Infer } from "convex/values";
import type { ScoreRead } from "../matches/scoreReads";
import type { FeedCalled, sportmonksEvent, sportmonksLineupMan } from "../../schema";
import { SPORTMONKS, type RawComment, type RawEvent, type RawFixture, type RawLineup, type RawPeriod } from "./sportmonksRaw";
import { FULL_MINUTES, HALF_MINUTES } from "../../shared/time";
import { AWAY, CURRENT_SCORE, FIRST_HALF, HOME, LINEUP_BENCH, LINEUP_STARTER, SECOND_HALF, SM_STATE, UNREAD_OBJECT_STATS } from "./sportmonksIds";

export type SportmonksMan = Infer<typeof sportmonksLineupMan>;
export type SportmonksEvent = Infer<typeof sportmonksEvent>;

/** One line of Sportmonks' text commentary, in the match's `order`. */
export interface SportmonksComment {
  id: number;
  comment: string;
  minute: number | null;
  extraMinute: number | null;
  isGoal: boolean;
  order: number | null;
}

/** One match as a live read gives it. */
export interface SportmonksMatch {
  score: ScoreRead;
  men: SportmonksMan[];
  events: SportmonksEvent[];
  comments: SportmonksComment[];
  /** Each man's name as the lineups send it, by his Sportmonks id: the commentary names him so. */
  nameById: Map<number, string>;
  /** Each side's name as the participants send it, by its Sportmonks id. */
  teamNameById: Map<number, string>;
}


/** Sportmonks' match states (its `state_id`), as our four. A postponed, delayed or unsettled match
 *  is not started. An abandoned one counts as never played (S05.6, S05.7), so it is read as not
 *  started, with no score, and never stays live or counts as a problem (Craig, 13 Nov 2026, on
 *  #904). An awarded one is over at the score given, though nobody's stats in it count (S05.70,
 *  `calledNeverPlayed`). One cancelled, suspended or stuck is a problem for the run row, as any state not listed
 *  here is, never guessed at. */
const STATES: Record<number, ScoreRead["state"]> = {
  [SM_STATE.notStarted]: "upcoming",
  [SM_STATE.postponed]: "upcoming",
  [SM_STATE.toBeAnnounced]: "upcoming",
  [SM_STATE.delayed]: "upcoming",
  [SM_STATE.abandoned]: "upcoming",
  [SM_STATE.firstHalf]: "live",
  [SM_STATE.secondHalf]: "live",
  [SM_STATE.extraTime]: "live",
  [SM_STATE.penalties]: "live",
  [SM_STATE.halfTime]: "halfTime",
  [SM_STATE.breakBeforeExtraTime]: "halfTime",
  [SM_STATE.extraTimeBreak]: "halfTime",
  [SM_STATE.penaltyBreak]: "halfTime",
  [SM_STATE.fullTime]: "fullTime",
  [SM_STATE.afterExtraTime]: "fullTime",
  [SM_STATE.afterPenalties]: "fullTime",
  [SM_STATE.awarded]: "fullTime",
};

/** What Sportmonks calls a match that counts as never played, abandoned (S05.6) or awarded (S05.70);
 *  null for one in any other state. */
export function calledNeverPlayed(stateId: number): FeedCalled | null {
  if (stateId === SM_STATE.abandoned) return "abandoned";
  return stateId === SM_STATE.awarded ? "awarded" : null;
}

/** Whether a match in this state is over. */
export function isFullTime(stateId: number): boolean {
  return STATES[stateId] === "fullTime";
}

/** One match's score and clock. Before kickoff there is none; from it, the running score must be
 *  there for both sides. The minute is the ticking period's, when the read asked for periods, and
 *  `stoppage` how much of it is stoppage time. */
export function smScoreRead(match: RawFixture): ScoreRead {
  const state = STATES[match.state_id];
  if (state === undefined) throw new Error(`${SPORTMONKS} sent state ${match.state_id} for match ${match.id}`);
  const base = { fixtureCode: match.id, state };
  if (state === "upcoming") return { ...base, homeGoals: null, awayGoals: null, minutes: null };
  const goals = (side: string) => {
    const score = match.scores?.find((one) => one.description === CURRENT_SCORE && one.score.participant === side);
    if (score === undefined || !Number.isInteger(score.score.goals)) {
      throw new Error(`${SPORTMONKS} sent no ${side} score for match ${match.id} at ${state}`);
    }
    return score.score.goals;
  };
  const ticking = match.periods?.find((period) => period.ticking === true);
  return { ...base, homeGoals: goals(HOME), awayGoals: goals(AWAY), minutes: ticking?.minutes ?? null, stoppage: stoppageOf(ticking) };
}

/** The minute each half's stoppage time runs on from. Extra time's aren't here: no match in it has
 *  been recorded, so its minute is shown as sent. */
const HALF_ENDS = new Map([
  [FIRST_HALF, HALF_MINUTES],
  [SECOND_HALF, FULL_MINUTES],
]);

/** How many of the ticking period's minutes are stoppage time: 47 in the first half is 2, 47 in the
 *  second none. Undefined with none. */
function stoppageOf(ticking: RawPeriod | undefined): number | undefined {
  const ends = HALF_ENDS.get(ticking?.description ?? "");
  const minutes = ticking?.minutes ?? null;
  return ends === undefined || minutes === null || minutes <= ends ? undefined : minutes - ends;
}

/** A lineup row whose man Sportmonks has a player for. */
export type KnownLineup = RawLineup & { player_id: number };
const isKnown = (man: RawLineup): man is KnownLineup => man.player_id !== null;

/** The lineups' men with an id. One without can be nobody's player, so he is left out of all we keep,
 *  and named in the log as the match is stored (`unknownMen`). */
export const knownMen = (match: RawFixture): KnownLineup[] => (match.lineups ?? []).filter(isKnown);

/** The lineups' men Sportmonks sent with no id, in words for the log; null where there are none. */
export function unknownMen(match: RawFixture): string | null {
  const unknown = (match.lineups ?? []).filter((man) => !isKnown(man));
  if (unknown.length === 0) return null;
  const said = unknown.map((man) => `${man.player_name ?? "no name"} (${man.type_id === LINEUP_STARTER ? "started" : "bench"}, ${(man.details ?? []).length} stats)`);
  return `match ${match.id}: ${SPORTMONKS} sent no player id for ${said.join(", ")}, so he is left out`;
}

/** The men a match's lineups name, starters and bench. Each man's stats are Sportmonks' running
 *  totals, kept as sent; a yes-or-no stat, as `captain` comes (true, in a real read of 8 Nov 2026), is
 *  1 or 0; a stat in `UNREAD_OBJECT_STATS` is left out; any other stat that isn't a number throws,
 *  naming it, rather than be dropped. A man sent twice is one man, his later row winning, in his first
 *  row's place (spec/07 `S07.13`). */
export function lineupMen(match: RawFixture): SportmonksMan[] {
  const sent = knownMen(match).map((man): SportmonksMan => {
    if (man.type_id !== LINEUP_STARTER && man.type_id !== LINEUP_BENCH) {
      throw new Error(`${SPORTMONKS} sent lineup type ${man.type_id} for player ${man.player_id} in match ${match.id}`);
    }
    return {
      playerId: man.player_id,
      teamId: man.team_id,
      ...(man.player_name && { name: man.player_name }),
      ...(man.jersey_number && { number: man.jersey_number }),
      started: man.type_id === LINEUP_STARTER,
      formationField: man.formation_field,
      formationPosition: man.formation_position,
      stats: (man.details ?? []).filter(({ type_id }) => !UNREAD_OBJECT_STATS.has(type_id)).map(({ type_id, data }) => {
        const value = typeof data?.value === "boolean" ? Number(data.value) : data?.value;
        if (typeof value !== "number") {
          throw new Error(`${SPORTMONKS} sent stat ${type_id} for player ${man.player_id} in match ${match.id} as ${JSON.stringify(value)}`);
        }
        return { typeId: type_id, value };
      }),
    };
  });
  // A Map keeps each key where it was first set, and the value last set.
  return [...new Map(sent.map((man) => [man.playerId, man])).values()];
}

/** One match as a live read gives it. */
export function mapSportmonksMatch(match: RawFixture): SportmonksMatch {
  const men = lineupMen(match);
  const events = [...(match.events ?? [])].sort(byMinute).map(
    (event): SportmonksEvent => ({
      id: event.id,
      typeId: event.type_id,
      minute: event.minute,
      extraMinute: event.extra_minute,
      teamId: event.participant_id,
      playerId: event.player_id,
      relatedPlayerId: event.related_player_id,
      result: event.result,
      info: event.info,
      addition: event.addition,
    }),
  );
  const comments = (match.comments ?? []).map(commentOf);
  const nameById = namesBy(knownMen(match), (man) => [man.player_id, man.player_name]);
  const teamNameById = namesBy(match.participants ?? [], (side) => [side.id, side.name]);
  return { score: smScoreRead(match), men, events, comments, nameById, teamNameById };
}

/** The names a read sent, by id. A row sent with no name is left out, so the rules match no one to
 *  it and its goal stays dubious for the admin (`S24.14`). */
function namesBy<T>(rows: readonly T[], of: (row: T) => [number, string | null | undefined]): Map<number, string> {
  return new Map(rows.map(of).filter((pair): pair is [number, string] => typeof pair[1] === "string" && pair[1] !== ""));
}

function commentOf({ id, comment, minute, extra_minute, is_goal, order }: RawComment): SportmonksComment {
  return { id, comment, minute, extraMinute: extra_minute, isGoal: is_goal === true, order };
}

/** Events by minute, then extra minute: the order they happened in. Sorting is stable, so events in
 *  the same minute keep the order they came in. */
export function byEventMinute(a: Pick<SportmonksEvent, "minute" | "extraMinute">, b: Pick<SportmonksEvent, "minute" | "extraMinute">): number {
  return (a.minute ?? 0) - (b.minute ?? 0) || (a.extraMinute ?? 0) - (b.extraMinute ?? 0);
}

/** A raw event's minute and extra minute, as byEventMinute reads them. */
const minuteOfRaw = (event: RawEvent) => ({ minute: event.minute, extraMinute: event.extra_minute });

/** By minute, then extra minute, then Sportmonks' own order within the minute. */
function byMinute(a: RawEvent, b: RawEvent): number {
  return byEventMinute(minuteOfRaw(a), minuteOfRaw(b)) || (a.sort_order ?? 0) - (b.sort_order ?? 0);
}
