// The site's scoring patches in the preview (src/app/preview.ts): a patch announced at the preview
// gameweek's deadline and waiting for the next one's, whose banner shows, and the notes of it and of
// the fix before it, which is in force. Dismissing says it's a preview.

import type { Id } from "../../convex/_generated/dataModel";
import { DAY_MS, WEEK_MS } from "../../convex/shared/time";
import { previewGameweek, previewSays } from "../shared/preview";
import { previewSeason } from "../shared/previewDraw";
import type { PatchesSeam, VersionNotes } from "./seam";

// From the one calendar, so the banner's time stays put between visits (#4243).
const ANNOUNCED = previewSeason.deadlineOf(previewGameweek);
const TAKES_EFFECT = ANNOUNCED + WEEK_MS;

/** The notes, newest first: Player scoring's preview lists the same versions (src/scoring/preview.ts). */
export const previewNotes: readonly VersionNotes[] = [
  {
    name: "26_27.2",
    kind: "patch",
    announcedAt: ANNOUNCED,
    takesEffectAt: TAKES_EFFECT,
    changes: [
      "Assists: 3 → 4",
      "Goals: WB, DM: 5 → 6; ST: 4 → 5",
      "Tackles: newly scored, 0.5 per action",
      "Defensive contribution, points limit: at most 2 → at most 3",
      "New own stat: Tackles plus (TP) = Tackles + 0.5 × Clearances blocks interceptions",
    ],
    lab: {
      seasons: [2021, 2022, 2023, 2024, 2025],
      starts: 41820,
      startsSkipped: 96,
      roles: [
        { role: "shotStopper", slot: "GK", target: 0.9, starts: 1900, average: 1.31, offTarget: true },
        { role: "poacher", slot: "ST", target: 0.5, missing: ["att_ibox_goal", "att_ibox_target", "big_chance_missed"] },
      ],
    },
  },
  { name: "26_27.1", kind: "fix", announcedAt: ANNOUNCED - 3 * DAY_MS, takesEffectAt: ANNOUNCED - 3 * DAY_MS, changes: ["Penalties missed: 2 → −2"] },
];

export const previewPatches: PatchesSeam = {
  useBanner: () => ({ versionId: "preview-patch-2" as Id<"siteScoring">, name: previewNotes[0].name, takesEffectAt: TAKES_EFFECT }),
  dismiss: previewSays("the banner stays"),
  useNotes: () => previewNotes,
};
