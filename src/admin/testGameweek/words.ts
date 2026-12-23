import { seasonName } from "../../../convex/shared/time";
import { gameweekWords, nextDeadlineWords } from "../../shared/when/words";
import type { TestGameweek } from "./seam";

// Test mode's Play a gameweek panel's words (spec/20 S20.46 to S20.48, S20.50).

export const testGameweekTitle = "Play a gameweek";
export const playWords = "Play the next gameweek";
export const fullTimeWords = "Full time";
export const playHint = "Players score what they did in the same gameweek last season.";
export const playAsked = { question: "Play the next gameweek in every league? It can't be undone.", yes: "Play it" };
export const playFirstHint = `Don't press ${nextDeadlineWords} first. After that, only ${fullTimeWords} can end the gameweek.`;
export const fullTimeHint = "Matches with no score end 0–0, and players get no more stats.";
export const fullTimeAsked = { question: "End the gameweek under way in every league? It can't be undone.", yes: "End it" };

/** The server's reason as a sentence, without the code around it: Convex puts the error's kind before
 *  it, and the lines it was thrown from under it. Nothing for no reason. */
function reasonOf(problem: string | null): string {
  const reason = (problem ?? "").split("\n")[0]!.replace(/^(?:Uncaught |\w*Error: )+/, "").replace(/\.$/, "");
  return reason === "" ? "" : ` ${reason}.`;
}

/** How far the gameweek has got, or how it ended. */
export function testGameweekWords({ gameweek, how, state, recordedSeason, problem, matchesEnded, matches }: TestGameweek): string {
  const name = gameweekWords(gameweek);
  if (state === "stopped") return `${name} stopped part-way.${reasonOf(problem)} Press ${how === "fullTime" ? `${fullTimeWords} to carry on` : `${playWords} to carry on, or ${fullTimeWords} to end it as it stands`}.`;
  const played = how === "recording" && recordedSeason !== null;
  if (state === "playing") return `${name} is being ${played ? "played" : "ended"}. ${matchesEnded} of ${matches} matches finished.`;
  if (played) return `${name} is finished. It was played from a recording of ${seasonName(recordedSeason)}, and real results won't change it.`;
  return `${name} is over. Real results won't change it.`;
}
/** What to do about one whose job died, which the server can't say. */
export const ifStuckWords = ({ how }: TestGameweek) => `Stuck for a few minutes? Press ${how === "fullTime" ? fullTimeWords : playWords} again.`;
export const leaguesLeftWords = (names: readonly string[]) => `Failed in ${names.join(", ")}. Check the Convex logs.`;
