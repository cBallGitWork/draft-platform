// A classic line's row of the scoring table (spec/22, Scoring, S22.13 to S22.19) as his panel lists
// it, read from the set a classic league is scored with (convex/scoring/classicScoring.ts), so a
// changed value shows here with nothing retyped. A stat the line scores nothing for has no row.

import { LINE_CELL, positionOfSlot } from "../../../../convex/lineup/pitch";
import { CLASSIC_SCORING } from "../../../../convex/scoring/classicScoring";
import { priceFor, type Priced } from "../../../../convex/scoring/priced";
import { PENALTIES_SAVED } from "../../../../convex/scoring/statKeys";
import type { Line } from "../../../../convex/shared/lineNames";
import { figureWords, signedWords } from "../../../shared/words";
import { atMinutesWords, bandsWords, perCountWords, scoredWords } from "./words";

export interface ScoringRow {
  label: string;
  points: string;
}

/** Shown to a keeper alone: any man who goes in goal scores it, and only a keeper is asked to. */
const KEEPERS_ALONE: readonly string[] = [PENALTIES_SAVED];

export function classicScoringRows(line: Line): ScoringRow[] {
  const cell = LINE_CELL[line];
  const price = <Value,>(priced: Priced<Value>) => priceFor(priced, cell.area, positionOfSlot(cell));
  return CLASSIC_SCORING.rules.flatMap((rule): ScoringRow[] => {
    const { stat } = rule;
    if (KEEPERS_ALONE.includes(stat) && line !== "GK") return [];
    const label = scoredWords(stat);
    switch (rule.shape) {
      case "bands":
        return [{ label, points: bandsWords(price(rule.values)) }];
      case "perAction": {
        const points = price(rule.values);
        const from = rule.minMinutes === undefined ? null : price(rule.minMinutes);
        return points === 0 ? [] : [{ label: from === null ? label : atMinutesWords(label, from), points: figureWords(points) }];
      }
      case "perCount": {
        const { every, points } = price(rule.values);
        return points === 0 ? [] : [{ label: perCountWords(label, every), points: signedWords(points) }];
      }
      default:
        throw new Error(`Classic scoring's ${stat} is scored in a shape his panel can't list`);
    }
  });
}
