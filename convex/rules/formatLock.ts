import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { toDraftAsPassed } from "../draft/draftRow";
import { isLocked } from "../gameweeks/deadline";
import { leagueDeadlineOf } from "../gameweeks/leagueDeadlines";
import { formatChangesFromAt, type ChangesFromTimes } from "../gameweeks/nextGameweek";
import { passedDeadlineRowsOf } from "../gameweeks/passedDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { seasonGameweeks } from "../gameweeks/usedGameweeks";
import { scoredSinceMade } from "../gameweekScorer/gameweekScores";
import { refuse } from "../shared/leagueAccess";
import { isClassic } from "./gameMode";
import type { LeagueRules } from "./leagueRulesShape";
import { inForce, type RulesRow } from "./rulesHistory";

// A league's format is locked once its season has begun (Craig, 6 Nov 2026; #275): one table with
// one meaning all season, so a head-to-head season never loses the fixtures it has played.
// leagueRules.ts's change refuses a format change with these words.

/** A format as the refusal names it. */
const formatWords: Record<LeagueRules["format"], string> = { headToHead: "head-to-head", totalPoints: "total points" };

/** Why a format change is refused, in the words the commissioner is shown. */
export const formatLocked = (format: LeagueRules["format"]) =>
  `The league's first gameweek has begun, so its format is locked for the season and stays ${formatWords[format]}: ` +
  "one table with one meaning all season.";

/** Whether the league's season has begun by `now`: a gameweek whose deadline has passed passes
 *  scoring's own test (../gameweekScorer/gameweekScores.ts's `scoredSinceMade`). So a league made
 *  mid-season, or scoring from a later start, begins at its own first gameweek, not FPL's. It reads
 *  every deadline under the rules in force in its gameweek, not only the recorded passed ones
 *  scoring reads, so no format change slips through between a deadline passing and its record. It
 *  never asks which gameweek the change takes effect from: one saved with an earlier deadline counts
 *  from a later gameweek while the first one's deadline is still to come (#4434). A gameweek that
 *  passed before the league drafted doesn't begin it (S04.53); one scored with squads filled by hand
 *  still has once they are emptied for a draft (S04.62). */
async function seasonBegun(ctx: QueryCtx, league: Doc<"leagues">, now: number): Promise<boolean> {
  const toDraft = await toDraftAsPassed(ctx, league._id, await passedDeadlineRowsOf(ctx, league._id));
  const deadlineIn = await leagueDeadlineOf(ctx, league._id);
  const count = await seasonGameweekCount(ctx);
  return seasonGameweeks(count).some((gameweek) => {
    const deadline = deadlineIn(gameweek);
    return deadline !== null && isLocked(deadline, now) && !toDraft(gameweek) && scoredSinceMade(league, gameweek, deadline, count);
  });
}

/** A rules change being saved: the league's rules `history`, what the gameweek it takes effect from
 *  is judged on (`times`), the minute it is saved and that gameweek (nextGameweek.ts's `changesFromAt`). */
type ChangeSaved = { history: readonly RulesRow[]; times: ChangesFromTimes; now: number; fromGameweek: number };

/** The gameweeks before `fromGameweek` a change of `latest`'s format to `rules`' also counts from,
 *  refused once the league's season has begun. A change that brings the deadline forward counts from
 *  a later gameweek than the next to begin, but the format is the season's from its first scored
 *  gameweek on (S03.1; #4498): so it counts from the next to begin under the rules in force
 *  (`times.inForce`), and each later one a rules row starts from, where the format in force isn't
 *  the new one. None of them has begun, or the season would have. leagueRules.ts's `changeRules`
 *  saves each holding only the format, so the rows after it that hold only their changes play it. */
export async function formatChangeFrom(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  { history, times, now, fromGameweek }: ChangeSaved,
  latest: LeagueRules,
  rules: LeagueRules,
): Promise<number[]> {
  if (rules.format === latest.format) return [];
  if (await seasonBegun(ctx, league, now)) refuse(formatLocked(latest.format));
  const next = formatChangesFromAt(times, now);
  const starts = new Set([next, ...history.map((row) => row.fromGameweek).filter((gameweek) => gameweek > next)]);
  return [...starts].filter((gameweek) => gameweek < fromGameweek && inForce(history, gameweek)?.rules.format !== rules.format);
}

/** What a save of the rules answers: the gameweek it takes effect from, and where it changes the
 *  format from earlier ones (`formatChangeFrom`), the earliest of them (#4637). */
export const savedFrom = v.object({ fromGameweek: v.number(), formatFrom: v.optional(v.number()) });
export type SavedFrom = Infer<typeof savedFrom>;

/** A save's answer from `fromGameweek`, with the earliest of `formatFrom`, where there is one. */
export const savedFromOf = (fromGameweek: number, formatFrom: readonly number[]): SavedFrom =>
  formatFrom.length === 0 ? { fromGameweek } : { fromGameweek, formatFrom: Math.min(...formatFrom) };

/** Why a change of classic mode is refused: it is picked when the league is made, never switched
 *  (spec/22, `S22.2`: "classic/non classic is set up in league creation"). */
export const classicLocked = (classic: boolean) =>
  `Classic mode is picked when a league is made and never changes, so this league stays ${classic ? "classic" : "not classic"}.`;

/** Refuses rules that change whether the league plays classic mode from `latest`'s, at any time. */
export function refuseClassicChange(latest: LeagueRules, rules: LeagueRules): void {
  if (isClassic(rules) !== isClassic(latest)) refuse(classicLocked(isClassic(latest)));
}
