// Player scoring in the preview (src/app/preview.ts): the first scoring set, which the admin edits, a
// change saved now taking effect from gameweek 10, and everyone else reads. The versions are the patch
// notes' own: a fix in force from gameweek 9 and a patch waiting for gameweek 10. Changes are
// saved but not announced, which can be from gameweek 10 or 11, at their deadlines on the preview's
// one calendar, and the lab run on.

import type { Id } from "../../convex/_generated/dataModel";
import type { LabReport } from "../../convex/balanceLab/labReportShape";
import { FIRST_SCORING } from "../../convex/scoring/firstScoring";
import { ASSISTS, TACKLES_WON } from "../../convex/scoring/statKeys";
import { previewNotes } from "../patches/preview";
import type { Session } from "../signIn/seam";
import { previewGameweek, previewSays } from "../shared/preview";
import { previewSeason } from "../shared/previewDraw";
import { PREVIEW_CHANGES_FROM } from "../rules/preview";
import type { Rule, Scoring } from "./editing";
import type { ScoringSeam, ScoringVersion, ScoringView } from "./seam";
import { unsavedOutcome } from "./words";

/** The patch notes' versions as the versions list has them, oldest first, a gameweek apart. */
const PREVIEW_VERSIONS: readonly ScoringVersion[] = previewNotes.toReversed().map(({ name, kind, announcedAt, takesEffectAt }, index) => ({
  id: `preview-version-${name}` as Id<"siteScoring">,
  name,
  kind,
  announcedAt,
  takesEffectAt,
  fromGameweek: previewGameweek + index,
}));

/** The preview's seam for `session`: editable for the admin alone, as the server judges it. */
export function previewScoringFor(session: Session): ScoringSeam {
  const view: ScoringView = {
    part: PREVIEW_COMING,
    inForce: FIRST_SCORING,
    revision: null,
    inForceRevision: null,
    changesFrom: PREVIEW_CHANGES_FROM,
    canEdit: session.signedIn && session.isAdmin,
    versions: PREVIEW_VERSIONS,
    // A draft saved, so the lab can be run on it (#843).
    draft: { part: PREVIEW_DRAFT, savedAt: Date.now() },
    patchGameweeks: [1, 2].map((later) => ({ gameweek: previewGameweek + later, takesEffectAt: previewSeason.deadlineOf(previewGameweek + later) })),
  };
  const says = previewSays(unsavedOutcome);
  return { useScoring: () => view, save: says, saveDraft: says, announce: says, withdraw: says, runLab: async () => PREVIEW_LAB };
}

/** The set the waiting patch brings: the first set with assists worth more. */
const PREVIEW_COMING: Scoring = {
  ...FIRST_SCORING,
  rules: FIRST_SCORING.rules.map((rule): Rule => (rule.stat === ASSISTS ? { shape: "perAction", stat: ASSISTS, values: { all: 4 } } : rule)),
};
/** The changes after it: tackles won, new. */
const PREVIEW_DRAFT: Scoring = {
  ...PREVIEW_COMING,
  rules: [
    ...PREVIEW_COMING.rules,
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
