// The gameweeks screen in the preview (src/app/preview.ts): a made-up season (weeklySeason.ts).

import { previewChristmasBreak, previewSays, previewScoringStart } from "../shared/preview";
import { previewSeason as leagueSeason } from "../shared/previewDraw";
import { previewWaivers } from "../myTeam/claims/preview";
import type { GameweeksSeam } from "./seam";
import { weeklySeason } from "./weeklySeason";

/** The preview calendar's deadlines, a week apart, with a Christmas break unticked. Ticking
 *  changes nothing, and says so. */
export const previewSeason = weeklySeason(leagueSeason.deadlineOf(1), previewChristmasBreak);
/** As the picture draws it: outside the lock, free agency closed, the next run the Transactions
 *  tab's, 4 claims due. Running them changes nothing, and says so. */
const PREVIEW_WAIVERS = { underWay: null, claimsDue: 4, freeAgency: "closed", nextRun: previewWaivers.runs[0]!.at } as const;
export const previewGameweeks: GameweeksSeam = {
  useLeagueGameweeks: () => ({
    gameweeks: previewSeason,
    scoringStart: previewScoringStart,
    setUsed: previewSays("no gameweek was changed"),
    waivers: PREVIEW_WAIVERS,
    runWaiversNow: previewSays("no bids were settled"),
  }),
};
