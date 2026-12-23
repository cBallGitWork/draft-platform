import type { Id } from "../../../convex/_generated/dataModel";
import { miniBeta, previewSays } from "../../shared/preview";
import type { TestLeagueSeam } from "./seam";

// The Test league panel in the preview: one league with two bots in it.

const bots = ["alex", "sam"].map((managerName, index) => ({ teamId: `preview-bot-${managerName}` as Id<"teams">, teamName: `Team ${index + 2}`, managerName }));

export const previewTestLeague: TestLeagueSeam = {
  seed: previewSays("no league was seeded"),
  useBots: () => ({ leagues: [{ leagueId: miniBeta.leagueId, leagueName: miniBeta.name, bots }], more: false }),
  signInAs: previewSays("nobody was signed in"),
};
