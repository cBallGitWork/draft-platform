import { seasonName } from "../../../convex/shared/time";
import { gameweekWords, nextDeadlineWords } from "../../shared/when/words";
import type { TestGameweek } from "./seam";

// Test mode's Play a gameweek panel's words (spec/20 S20.46 to S20.48, S20.50).

export const testGameweekTitle = "Play a gameweek";
export const playWords = "Play the next gameweek";
export const fullTimeWords = "Full time";
export const playHint =
  "Plays the next gameweek from start to finish in every league on this site: deadline, live scores, full time, auto-subs, table and bids. " +
  "Each player scores what he did in the same gameweek last season, whoever his club plays, so a clean sheet may not match the score. It can't be undone.";
export const playFirstHint = `Don't press ${nextDeadlineWords} first. A gameweek already under way can only be ended with ${fullTimeWords}.`;
export const fullTimeHint =
  "Ends every match in the gameweek under way, kicked off or not, on the whole site. A match with no score ends 0–0. Players keep the stats they have and get no new ones.";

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
export const ifStuckWords = ({ how }: TestGameweek) => `If that number sticks for a few minutes, press ${how === "fullTime" ? fullTimeWords : playWords} again.`;
export const leaguesLeftWords = (names: readonly string[]) => `Something went wrong in: ${names.join(", ")}. The Convex logs say why.`;
