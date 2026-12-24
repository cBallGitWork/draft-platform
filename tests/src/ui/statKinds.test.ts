// The stat box's kinds (spec/19, S19.5): the catalogue's unscored stats grouped by kind, checked
// against Sportmonks' own stats (Craig, 24 Dec 2026: "Yes, sort them").

import { describe, expect, it } from "vitest";
import { STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { DISPOSSESSED, FOULS_DRAWN } from "../../../convex/scoring/statKeys";
import { statKindWords } from "../../../src/shared/words";
import { byKind } from "../../../src/ui/statKinds";

const kindHolding = (stat: string) => byKind(STAT_CATALOGUE).find((group) => group.stats.some((each) => each.stat === stat))?.name;

describe("the stat box's kinds", () => {
  it.each([DISPOSSESSED, "turnover", "total_contest", FOULS_DRAWN])("S19.5: %s is grouped under attacking", (stat) => {
    expect(kindHolding(stat)).toBe(statKindWords.attacking);
  });
});
