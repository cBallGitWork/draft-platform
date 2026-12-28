// A dubious goal's own parts (spec/24, #2812), read off a match as stored: what the commentary says
// around it, who the admin can give it to, and his answer as a ruling. Pure;
// stats/dubiousGoalRows.ts keeps the goals and stats/dubiousGoals.ts settles them.

import { v, type Infer } from "convex/values";
import { saidLine } from "../../schema";
import { halfOf } from "../../shared/time";
import { ASSIST_RULE } from "./sportmonksAssistRule";
import { scoringSides } from "./sportmonksAssistReader";
import { isBlankGoal, type RuledAssist } from "./sportmonksAssists";
import { SM_EVENT_TYPE } from "./sportmonksIds";
import type { SportmonksEvent, SportmonksMan, SportmonksMatch } from "./sportmonksMatch";

/** How far either side of a goal its commentary is kept for the admin (`S24.19`): Claude's choice, the
 *  approved picture's (docs/design/approved/admin-dubious-goals/). */
const SAID_MINUTES = 2;
/** How far before a penalty goal, whose award and VAR check come minutes earlier. */
const SAID_BEFORE_PENALTY_MINUTES = 5;

/** What the commentary says around one goal, in its order. */
export const saidOfGoal = v.object({ eventId: v.number(), lines: v.array(saidLine) });
export type SaidOfGoal = Infer<typeof saidOfGoal>;

type Timed = { minute: number | null; extraMinute: number | null };
const clockOf = ({ minute, extraMinute }: Timed) => (minute ?? 0) + (extraMinute ?? 0);

/** What a read's commentary says around each goal sent with no assister. */
export function saidAroundGoals({ events, comments }: Pick<SportmonksMatch, "events" | "comments">): SaidOfGoal[] {
  const inOrder = comments.toSorted((one, other) => (one.order ?? 0) - (other.order ?? 0));
  return events.filter(isBlankGoal).map((goal) => {
    const from = clockOf(goal) - (goal.typeId === SM_EVENT_TYPE.penaltyGoal ? SAID_BEFORE_PENALTY_MINUTES : SAID_MINUTES);
    const to = clockOf(goal) + SAID_MINUTES;
    const lines = inOrder.flatMap(({ minute, extraMinute, comment, isGoal }) => {
      // Only the goal's own half: 45+2' and 47' share a clock.
      if (minute === null || halfOf(minute) !== halfOf(goal.minute ?? 0)) return [];
      const clock = clockOf({ minute, extraMinute });
      return clock < from || clock > to ? [] : [{ minute, extraMinute, text: comment, isGoal }];
    });
    return { eventId: goal.id, lines };
  });
}

/** The parts of a goal that make it the same goal from read to read. */
export const goalAnswered = ({ typeId, playerId, teamId }: SportmonksEvent) => ({ typeId, playerId, teamId });

/** The admin's answer as the goal's ruling: the rules' own pick confirmed keeps its reason, and any
 *  other says he set it (`S24.18`). */
export function answered(eventId: number, assisterId: number | null, pick: Pick<RuledAssist, "assisterId" | "rule">): RuledAssist {
  return { eventId, assisterId, rule: assisterId === pick.assisterId ? pick.rule : ASSIST_RULE.setByAdmin, settled: true };
}

/** The men a goal's assist can go to: its scoring side's who had been on by then, never its scorer. One
 *  who had gone off since is among them, as he may have won the penalty (`S24.13`), with `onPitch` false;
 *  so is the rules' own `pick`, whatever the substitutions say, as he can always be confirmed. `other`
 *  asks for the other side's men instead, whom an own goal can go to (`S07.18`). */
export function menToPick(
  { men, events }: Pick<SportmonksMatch, "men" | "events">,
  goal: SportmonksEvent,
  pick: number | null,
  other = false,
): { man: SportmonksMan; onPitch: boolean }[] {
  const scoring = scoringSides(men)(goal);
  const side = other ? (men.find(({ teamId }) => teamId !== scoring)?.teamId ?? null) : scoring;
  const on = new Map(men.filter((man) => man.started).map((man) => [man.playerId, true]));
  for (const event of events.slice(0, events.findIndex(({ id }) => id === goal.id))) {
    if (event.typeId === SM_EVENT_TYPE.substitution) {
      if (event.relatedPlayerId !== null) on.set(event.relatedPlayerId, false);
      if (event.playerId !== null) on.set(event.playerId, true);
    } else if (event.playerId !== null && SENT_OFF.has(event.typeId)) on.set(event.playerId, false);
  }
  return men.flatMap((man) => {
    const onPitch = on.get(man.playerId) ?? (man.playerId === pick ? false : undefined);
    return man.teamId !== side || man.playerId === goal.playerId || onPitch === undefined ? [] : [{ man, onPitch }];
  });
}

const SENT_OFF: ReadonlySet<number> = new Set([SM_EVENT_TYPE.redCard, SM_EVENT_TYPE.secondYellow]);
