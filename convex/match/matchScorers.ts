import { v, type Infer } from "convex/values";
import { FEED_TYPE, minuteOf, UNLISTED_NAME } from "../football/matches/commentary";
import type { StoredCommentary } from "../football/matches/matchCommentary";
import type { PlayerCode } from "../football/clubs/players";

// The scorers' line under the match page's scoreboard (#1032; spec/10 S10.7: "Under the
// scoreboard, each side's scorers"): each goal the match's commentary holds, under the side it
// counted for, oldest first. An own goal counts for the other side and says so. A goal VAR took
// away goes, as the score does.

/** How the assist of a goal sent with no assister stands (spec/24 `S24.18`): under review, or the
 *  man given it, null for no assist, and why. */
export const goalAssist = v.object({ underReview: v.boolean(), assister: v.union(v.string(), v.null()), reason: v.union(v.string(), v.null()) });

/** One goal: who scored it and when ("23'", "45+2'"), and its assist where the site ruled it. */
export const matchGoal = v.object({ name: v.string(), minute: v.string(), ownGoal: v.boolean(), assist: v.optional(goalAssist) });
export type MatchGoal = Infer<typeof matchGoal>;
export const matchScorers = v.object({ home: v.array(matchGoal), away: v.array(matchGoal) });
export type MatchScorers = Infer<typeof matchScorers>;

/** A man the page names: his name and the side he plays for, null for neither. */
export type ScorerMan = { name: string; side: "home" | "away" | null };

const SCORING = new Set<string>([FEED_TYPE.goal, FEED_TYPE.penaltyGoal, FEED_TYPE.ownGoal]);

/** Each side's goals from the stored lines (newest first, as the feed's). A goal line naming no
 *  scorer, with no minute, or whose man the page can't place on a side is left off the line rather
 *  than guessed, and logged under `match` ("Match 7"). */
export function scorersOf(lines: StoredCommentary["lines"], menByCode: ReadonlyMap<PlayerCode, ScorerMan>, match: string): MatchScorers {
  const leftOff = (goal: string, why: string) => console.warn(`${match}'s goal${goal} is left off the scorers: ${why}`);
  const goals: { scorer: PlayerCode; minute: string; ownGoal: boolean; line: StoredCommentary["lines"][number] }[] = [];
  for (const line of lines.toReversed()) {
    const scorer = line.playerCodes?.[0] ?? null;
    const minute = line.minute === undefined || line.minute === null ? null : minuteOf(line.minute, line.addedMinute ?? null);
    if (line.type === FEED_TYPE.varCancelledGoal) {
      const cancelled = goals.findLastIndex((goal) => goal.scorer === scorer);
      if (cancelled >= 0) goals.splice(cancelled, 1);
      continue;
    }
    if (line.type === undefined || !SCORING.has(line.type)) continue;
    if (scorer === null) leftOff(minute === null ? "" : ` at ${minute}`, "its line names no scorer");
    else if (minute === null) leftOff(` by player ${scorer}`, "its line has no minute");
    else goals.push({ scorer, minute, ownGoal: line.type === FEED_TYPE.ownGoal, line });
  }
  const scorers: MatchScorers = { home: [], away: [] };
  for (const { scorer, minute, ownGoal, line } of goals) {
    const man = menByCode.get(scorer);
    if (man === undefined || man.side === null) {
      leftOff(` at ${minute} by player ${scorer}`, "he is on neither side");
      continue;
    }
    const countsFor = ownGoal ? (man.side === "home" ? "away" : "home") : man.side;
    const assist = assistOf(line, menByCode);
    scorers[countsFor].push({ name: man.name, minute, ownGoal, ...(assist !== null && { assist }) });
  }
  return scorers;
}

/** How a goal line's ruled assist stands, the pick unnamed while it is under review; null for a goal
 *  Sportmonks gave the assister of. */
function assistOf({ ruled, playerCodes }: StoredCommentary["lines"][number], menByCode: ReadonlyMap<PlayerCode, ScorerMan>): Infer<typeof goalAssist> | null {
  if (ruled === undefined) return null;
  const assister = playerCodes?.[1] ?? null;
  return { ...ruled, assister: ruled.underReview || assister === null ? null : (menByCode.get(assister)?.name ?? UNLISTED_NAME) };
}
