// The match page's points for a man no lineup held at the deadline (#771; spec/10, The match page):
// "Just because they aren't a team doesn't mean they don't get points" (Craig, 31 Oct 2026). He is
// priced as his player card opens (spec/12), so the two agree: his base points at the first of his
// positions back to front under the gameweek's set, with no role (basePoints), or the league's
// override of his points in the match where it holds one. Display only: no team's points include
// them. His commentary lines are priced there too (spec/10, The commentary: "for every player,
// owned or not"; #835), at that position's cell with no role, from his record: an override is a
// whole match's points, not one action's (#742).

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { overridesIn } from "../gameweekScorer/heldMatches";
import type { InMatch } from "../gameweekScorer/teamGameweek";
import type { Cell } from "../lineup/pitch";
import { basePoints, cardCellOf, cardSet } from "../playerCard/cardPoints";
import type { Position } from "../positions/positionTables";
import type { CategoryPoints } from "../scoring/scoring";
import type { ScoringSet } from "../scoring/scoringSet";
import { leagueScoringByGameweek } from "../scoring/siteVersions";
import { cardLinesIn } from "../positions/playerLines";
import { isClassic } from "../rules/gameMode";
import { latestRules } from "../rules/rulesHistory";
import type { Line } from "../shared/lineNames";
import type { PlayerCode } from "../football/clubs/players";
import { statsIfWhole } from "../stats/matchRecords";
import { otherPointsOf, type OtherPoints } from "./otherPoints";

/** A man's points in the match from his positions, null while they can't be priced; and where his
 *  commentary lines are priced, null while no position of his has a price and his record hasn't
 *  arrived. */
export type UnownedPricer = (playerCode: PlayerCode, positions: readonly Position[]) => Promise<{ points: number | null; categories: CategoryPoints[]; other: OtherPoints; lines: UnownedLines | null }>;

/** The cell his lines are priced at, or his line in a classic league, and his part in the match, as
 *  the commentary reads it. */
export interface UnownedLines {
  cell: Cell;
  line: Line | undefined;
  inMatch: InMatch;
}

const UNPRICED = { points: null, categories: [], other: [], lines: null };

/** The set the league's cards price a man under in `gameweek`: the site's then, or classic's own in
 *  a classic league (spec/22 `S22.13`). */
export async function cardSetInGameweek(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<ScoringSet> {
  return cardSet((await leagueScoringByGameweek(ctx, leagueId))(gameweek), isClassic(await latestRules(ctx, leagueId)));
}

/** The pricer for the match's men `owners` doesn't name, under `set`: null for every man while the
 *  match isn't priced (no set) or none of its records is unowned. Reads the match's overrides once,
 *  by its index, and never the league's lineups (#770). In a classic league each is priced by his
 *  line now, as his card is (spec/22 `S22.19`). */
export async function unownedPointsOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  fixtureCode: number,
  records: readonly Doc<"playerMatchStats">[],
  owners: ReadonlyMap<PlayerCode, unknown>,
  set: ScoringSet | null,
): Promise<UnownedPricer> {
  if (set === null || records.every(({ playerCode }) => owners.has(playerCode))) return async () => UNPRICED;
  const overrides = await overridesIn(ctx, leagueId, fixtureCode);
  const lineOf = await cardLinesIn(ctx, leagueId);
  const recordOf = new Map(records.map((record) => [record.playerCode, record]));
  return async (playerCode, positions) => {
    const record = recordOf.get(playerCode);
    const stats = record === undefined ? null : statsIfWhole(record);
    const line = await lineOf(playerCode);
    const { total, position, categories } = basePoints(stats, set, positions, line)[0];
    const points = overrides.get(playerCode) ?? total;
    const other = otherPointsOf({ total: points, categories }, { overridden: overrides.has(playerCode), instructions: [], ownStats: set.ownStats });
    const cell = cardCellOf(position, line);
    if (record === undefined || cell === null) return { points, categories, other, lines: null };
    return { points, categories, other, lines: { cell, line: line ?? undefined, inMatch: new Map([[fixtureCode, { stats, played: record.played === true, points }]]) } };
  };
}
