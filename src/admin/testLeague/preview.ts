import type { Id } from "../../../convex/_generated/dataModel";
import { miniBeta, previewSays } from "../../shared/preview";
import type { TestLeagueSeam } from "./seam";

// The Test league panel in the preview: one league with its bots in it.

const bots = ["Alex", "Sam", "Jamie", "Chris", "Robin", "Lee", "Charlie"].map((managerName) => ({ teamId: `preview-bot-${managerName}` as Id<"teams">, teamName: `${managerName} FC`, managerName }));

export const previewTestLeague: TestLeagueSeam = {
  seed: previewSays("no league was seeded"),
  useBots: () => ({ leagues: [{ leagueId: miniBeta.leagueId, leagueName: miniBeta.name, bots }], more: false }),
  signInAs: previewSays("nobody was signed in"),
};
