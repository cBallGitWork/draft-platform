// The gameweeks screen in the preview (src/app/preview.ts): a made-up season (weeklySeason.ts).

import { previewChristmasBreak, previewSays } from "../shared/preview";
import type { GameweeksSeam } from "./seam";
import { weeklySeason } from "./weeklySeason";

/** Saturday mornings from mid-August, so the first ten or so have begun by late October, with a
 *  Christmas break unticked. Ticking changes nothing, and says so. */
export const previewSeason = weeklySeason(Date.UTC(2026, 7, 15, 10, 0), previewChristmasBreak);
/** The preview league's scoring start, a gameweek not begun by late October. */
const PREVIEW_SCORING_START = 11;
/** Outside the lock, with the picture's 4 claims due. Running them changes nothing, and says so. */
const PREVIEW_WAIVERS = { underWay: null, claimsDue: 4 };
export const previewGameweeks: GameweeksSeam = {
  useLeagueGameweeks: () => ({
    gameweeks: previewSeason,
    scoringStart: PREVIEW_SCORING_START,
    setUsed: previewSays("no gameweek was changed"),
    waivers: PREVIEW_WAIVERS,
    runWaiversNow: previewSays("no waivers were run"),
  }),
};
