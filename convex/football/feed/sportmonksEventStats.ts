// What a Sportmonks match's events tell of each man: his cards, and, for a man who played with none of
// his own stats sent at full time, or no longer named at all, the stats the site works out instead
// (spec/07 `S07.16`). Pure;
// sportmonksPlayerStats.ts gives them to his record.

import { FULL_MINUTES } from "../../shared/time";
import { SECOND_YELLOWS } from "../../scoring/statKeys";
import { ASSISTS, GOALS, GOALS_CONCEDED, MINUTES_STAT, OWN_GOALS, PENALTIES_MISSED, RED_CARDS, YELLOW_CARDS, type PlayerMatchRecord } from "../../stats/matchRecords";
import { SM_EVENT_TYPE } from "./sportmonksIds";
import type { SportmonksEvent, SportmonksMan } from "./sportmonksMatch";

/** The goal events: a goal, an own goal and a scored penalty. */
export const GOAL_TYPES: ReadonlySet<number> = new Set([SM_EVENT_TYPE.goal, SM_EVENT_TYPE.ownGoal, SM_EVENT_TYPE.penaltyGoal]);

/** Whether Sportmonks sent the event as an own goal. */
export const isOwnGoal = (event: Pick<SportmonksEvent, "typeId">): boolean => event.typeId === SM_EVENT_TYPE.ownGoal;

/** A goal event as Sportmonks sent it: its event, its scorer and whether it was an own goal, the shape
 *  sportmonksWinningGoal.ts's `answeredScorer` lays the admin's answer over. */
export const sentGoal = (event: Pick<SportmonksEvent, "id" | "playerId" | "typeId">) => ({ eventId: event.id, playerId: event.playerId, ownGoal: isOwnGoal(event) });

/** The sendings-off: a straight red and a second yellow. */
export const SENT_OFF_TYPES: ReadonlySet<number> = new Set([SM_EVENT_TYPE.redCard, SM_EVENT_TYPE.secondYellow]);

/** The stat each card event is, as Sportmonks' own stats name it from 2024/25 on (`cardsInEvents`). */
export const CARD_STATS: ReadonlyMap<number, string> = new Map([
  [SM_EVENT_TYPE.yellowCard, YELLOW_CARDS],
  [SM_EVENT_TYPE.redCard, RED_CARDS],
  [SM_EVENT_TYPE.secondYellow, SECOND_YELLOWS],
]);

/** A man's cards counted from the events; a stat he has none of is left out, as Sportmonks leaves it. */
export function cardsOf(playerId: number, events: readonly SportmonksEvent[]): Record<string, number> {
  const cards: Record<string, number> = {};
  for (const event of events) {
    const stat = CARD_STATS.get(event.typeId);
    if (stat !== undefined && event.playerId === playerId) cards[stat] = (cards[stat] ?? 0) + 1;
  }
  return cards;
}

/** What was worked out of a man with no stats sent, beside his events: the assists the site's rules
 *  give him (`S24.15`) and the goals let in while he was on. */
interface Beside {
  ruledAssists: number;
  conceded: number;
}

/** What the match's goals, assists, cards and substitutions show of a man who played and has none of
 *  his own stats sent at full time (`S07.16`): his minutes, from kick-off or coming on to going off,
 *  being sent off or the 90th and at least 1, his goals, own goals, assists (each a goal names him for, and each the
 *  rules give him), cards, goals let in while he was on and penalties missed. What no event tells
 *  (his tackles, passes, shots, saves) is left out, never a made-up 0. */
export function toldByEvents(man: Pick<SportmonksMan, "playerId" | "started">, events: readonly SportmonksEvent[], beside: Beside): Record<string, number> {
  const his = (types: Iterable<number>, of: (event: SportmonksEvent) => number | null = (event) => event.playerId) => {
    const kinds = new Set(types);
    return events.filter((event) => kinds.has(event.typeId) && of(event) === man.playerId);
  };
  const minuteOf = (said: readonly SportmonksEvent[], or: number) => said.find((event) => event.minute !== null)?.minute ?? or;
  const on = man.started ? 0 : minuteOf(his([SM_EVENT_TYPE.substitution]), 0);
  const off = minuteOf([...his([SM_EVENT_TYPE.substitution], (event) => event.relatedPlayerId), ...his(SENT_OFF_TYPES)], FULL_MINUTES);
  return {
    // He played, so never under the first band's 1 minute (`S10.1`): one on at 90+3 is sent as 90.
    [MINUTES_STAT]: Math.max(1, off - on),
    [GOALS]: his([SM_EVENT_TYPE.goal, SM_EVENT_TYPE.penaltyGoal]).length,
    [OWN_GOALS]: his([SM_EVENT_TYPE.ownGoal]).length,
    [ASSISTS]: his(GOAL_TYPES, (event) => event.relatedPlayerId).length + beside.ruledAssists,
    ...Object.fromEntries([...CARD_STATS.values()].map((stat) => [stat, 0])),
    ...cardsOf(man.playerId, events),
    [GOALS_CONCEDED]: beside.conceded,
    [PENALTIES_MISSED]: his([SM_EVENT_TYPE.missedPenalty]).length,
  };
}

/** A man held as played whom a read's lineups no longer name (`S07.13`): his side and start as last read. */
export type UnnamedMan = Pick<PlayerMatchRecord, "playerCode" | "started" | "formationPlace"> & { clubCode: number };

/** The men a full-time read no longer names who started for either of its `sides`, or whom its events
 *  bring on, each as a man of its lineups with none of his stats sent, so his are worked out
 *  (`S07.16`). Any other keeps his last read, held: the read tells too little of him. */
export function unnamedMen(unnamed: readonly UnnamedMan[], sides: readonly number[], cameOn: ReadonlySet<number | null>): SportmonksMan[] {
  return unnamed
    .filter((man) => sides.includes(man.clubCode) && (man.started || cameOn.has(man.playerCode)))
    .map((man) => ({ playerId: man.playerCode, teamId: man.clubCode, started: man.started, formationField: null, formationPosition: null, stats: [] }));
}
