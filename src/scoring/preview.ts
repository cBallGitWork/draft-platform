// Player scoring in the preview (src/app/preview.ts): the first scoring set, which the admin edits, a
// change saved now taking effect from gameweek 9, and everyone else reads. Two versions in force, and
// changes saved but not announced, which can be from gameweek 10 or 11, a week apart, and tested.

import type { LabReport } from "../../convex/balanceLab/labReportShape";
import type { Id } from "../../convex/_generated/dataModel";
import { FIRST_SCORING } from "../../convex/scoring/firstScoring";
import { ASSISTS, TACKLES_WON } from "../../convex/scoring/statKeys";
import { DAY_MS, WEEK_MS } from "../../convex/shared/time";
import type { Session } from "../signIn/seam";
import { previewSays } from "../shared/preview";
import { PREVIEW_CHANGES_FROM } from "../rules/preview";
import type { Rule, Scoring } from "./editing";
import type { ScoringSeam, ScoringView } from "./seam";
import { unsavedOutcome } from "./words";

/** The preview's seam for `session`: editable for the admin alone, as the server judges it. */
export function previewScoringFor(session: Session): ScoringSeam {
  const firstPatchAt = Date.now() + 8 * DAY_MS;
  const view: ScoringView = {
    part: FIRST_SCORING,
    inForce: FIRST_SCORING,
    revision: null,
    changesFrom: PREVIEW_CHANGES_FROM,
    canEdit: session.signedIn && session.isAdmin,
    versions: PREVIEW_VERSIONS.map(({ weeksAgo, ...version }, index) => ({
      ...version,
      id: `preview-version-${index}` as Id<"siteScoring">,
      announcedAt: Date.now() - (weeksAgo + 1) * WEEK_MS,
      takesEffectAt: Date.now() - weeksAgo * WEEK_MS,
    })),
    // A draft saved, so the lab can be run on it (#843).
    draft: { part: PREVIEW_DRAFT, savedAt: Date.now() },
    patchGameweeks: [0, 1].map((later) => ({ gameweek: PREVIEW_CHANGES_FROM + 1 + later, takesEffectAt: firstPatchAt + later * WEEK_MS })),
  };
  const says = previewSays(unsavedOutcome);
  return { useScoring: () => view, save: says, saveDraft: says, announce: says, withdraw: says, runLab: async () => PREVIEW_LAB };
}

const PREVIEW_VERSIONS = [
  { name: "26_27.1", kind: "patch", fromGameweek: 4, weeksAgo: 5 },
  { name: "26_27.2", kind: "fix", fromGameweek: 7, weeksAgo: 2 },
] as const;

/** The first set with assists worth more and tackles new. */
const PREVIEW_DRAFT: Scoring = {
  ...FIRST_SCORING,
  rules: [
    ...FIRST_SCORING.rules.map((rule): Rule => (rule.stat === ASSISTS ? { shape: "perAction", stat: ASSISTS, values: { all: 4 } } : rule)),
    { shape: "perCount", stat: TACKLES_WON, values: { all: { every: 2, points: 1 } } },
  ],
};

/** The lab's report in the preview: roles on target, off it and not tested, team instructions the
 *  same, and past starters with no position. */
const PREVIEW_LAB: LabReport = {
  seasons: [2021, 2022, 2023, 2024, 2025],
  starts: 41820,
  startsSkipped: 96,
  roles: [
    { role: "shotStopper", slot: "GK", target: 0.9, starts: 1900, average: 0.82, offTarget: false },
    { role: "distributor", slot: "GK", target: 0.9, starts: 1900, average: 1.31, offTarget: true },
    { role: "poacher", slot: "ST", target: 0.5, missing: ["att_ibox_goal", "att_ibox_target", "big_chance_missed"] },
  ],
  instructions: [
    { instruction: "gungHo", xis: 960, average: 0.61 },
    { instruction: "parkTheBus", xis: 0, average: null },
    { instruction: "shootOnSight", missing: ["att_obox_goal"] },
  ],
  xis: 7410,
  xisShort: 37,
  noPosition: {
    count: 37,
    first: [
      { name: "Ben Mee", club: "Brentford", kickoff: Date.UTC(2023, 2, 4, 15) },
      { name: "Joel Ward", club: "Crystal Palace", kickoff: Date.UTC(2022, 10, 12, 15) },
    ],
  },
};
