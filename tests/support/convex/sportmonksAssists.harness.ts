// The assist rules' tests' shared setup (#2811, spec/24): a match read built from an example's men,
// its goal and the commentary lines around it as Sportmonks' `comments` words them, and the one
// ruling the rules give its blank goal.

import { expect } from "vitest";
import type { AssistMatchRead } from "../../../convex/football/feed/sportmonksAssistReader";
import { blankGoalAssists } from "../../../convex/football/feed/sportmonksAssists";
import { SM_EVENT_TYPE } from "../../../convex/football/feed/sportmonksIds";
import type { SportmonksComment, SportmonksEvent, SportmonksMan } from "../../../convex/football/feed/sportmonksMatch";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";

export const HOME = 1;
export const AWAY = 2;
export const GOAL_ID = 900;

/** The men of an example: a name, his side, and his assists stat where he has one. */
export type Man = [id: number, name: string, side: number, assists?: number];

/** A line's minute: 61, or [45, 2] for 45+2'. */
type LineMinute = number | [minute: number, extra: number];

export function assistMatch(men: Man[], teams: [string, string], goal: Partial<SportmonksEvent>, lines: [minute: LineMinute, text: string, goal?: boolean, id?: number][]): AssistMatchRead {
  const comments = lines.map(([at, comment, isGoal, id], order): SportmonksComment => {
    const [minute, extraMinute] = typeof at === "number" ? [at, null] : at;
    return { id: id ?? 1000 + order, comment, minute, extraMinute, isGoal: isGoal === true, order };
  });
  return {
    events: [{ id: GOAL_ID, typeId: SM_EVENT_TYPE.goal, minute: 0, extraMinute: null, teamId: HOME, playerId: null, relatedPlayerId: null, result: "1-0", info: null, addition: null, ...goal }],
    comments,
    men: men.map(([playerId, , teamId, assists]): SportmonksMan => ({
      playerId,
      teamId,
      started: true,
      formationField: null,
      formationPosition: null,
      stats: assists === undefined ? [] : [{ typeId: SPORTMONKS_STAT_IDS.assists, value: assists }],
    })),
    nameById: new Map(men.map(([id, name]) => [id, name])),
    teamNameById: new Map([[HOME, teams[0]], [AWAY, teams[1]]]),
  };
}

/** The one ruling the rules give the example's blank goal. */
export const only = (read: AssistMatchRead) => {
  const [one, ...rest] = blankGoalAssists(read);
  expect(rest).toEqual([]);
  return one;
};
