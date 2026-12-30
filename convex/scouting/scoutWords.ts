import type { PlayerFlag } from "../shared/playerAvailability";
import type { Words } from "../mail/letterShape";
import type { GameMode } from "../rules/gameMode";
import { shownPosition, shownPositions } from "../positions/positionTables";
import { REPORT_HEADS } from "./reportParts";
import { NO_DATA, UNSURE, type Stars } from "../shared/starsShape";

// What scouts say (spec/19, Scouts and The report; #375), in one place for Craig to change: the
// refusals, the Mail letters (a report is in, and nothing more; or the player left first), and the
// brief Claude writes the report from.

export const scoutRefusals = {
  allOut: (scouts: number) =>
    scouts === 0 ? "Your team has no scouts." : `All ${scouts} of your scouts are out. One is free again when his report is in.`,
  alreadyOut: (name: string) => `One of your scouts is already watching ${name}.`,
  playerGone: (name: string) => `${name} has left the Premier League, so he can't be scouted.`,
};

/** To the manager, once a scout's report is written: that it is in, and nothing more (spec/19). */
export function reportInLetter(playerName: string): Words {
  return { subject: `Your scout's report on ${playerName} is in`, body: `Your scout is back from watching ${playerName}. The report is in.` };
}

/** To the manager, when the player left the Premier League while a scout was out on him: the scout
 *  is back with no report, and free again (Craig, 6 Nov 2026, on #375). */
export function playerLeftLetter(playerName: string): Words {
  return {
    subject: `Your scout is back from ${playerName} with no report`,
    body: `${playerName} has left the Premier League, so your scout came back with no report. Your scout is free to send again.`,
  };
}

/** To the manager, when a day of tries couldn't write the report: the scout is back with none,
 *  and free again (Craig, 12 Nov 2026, on #1437). */
export function notFiledLetter(playerName: string): Words {
  return {
    subject: `Your scout couldn't file a report on ${playerName}`,
    body: `The report didn't come through. Your scout is free, so send him again.`,
  };
}

/** One starter's slot in the brief: its position and role. */
interface BriefSlot {
  position: string;
  role: string;
}

/** What the report is written from: the player's own figures, and the team's shape. */
export interface ScoutBrief extends PlayerFlag {
  playerName: string;
  clubName: string;
  positions: readonly string[];
  /** His stars for each role in each area he plays (spec/05). */
  stars: readonly { area: string; role: string; stars: Stars }[];
  /** The team's starters as its lineup stands: each slot's position and role. Empty with none. */
  shape: readonly BriefSlot[];
  /** This season's matches he played in, newest first: each one's gameweek, whether he started
   *  (null while his whole record hasn't arrived), and his base points at each position. */
  matches: readonly {
    gameweek: number | null;
    opponent: string;
    home: boolean;
    started: boolean | null;
    minutes: number | null;
    points: readonly { position: string | null; total: number | null }[];
  }[];
  /** How many of his club's finished matches in a row he has had no minutes in, NO_MINUTES with
   *  none this season, null while his club has finished none (notPlaying.ts's `clubMatchesMissed`). */
  missedInARow: number | typeof NO_MINUTES | null;
  /** His club's next matches, soonest first. */
  fixtures: readonly { opponent: string; home: boolean; gameweek: number | null }[];
}

/** The longest report Claude may write, in tokens: room for a few sentences. */
export const REPORT_MAX_TOKENS = 400;

/** How Claude is told to write a report: spec/19's four judgements, each a plain sentence or two on
 *  a line of its own under its head, which reportParts.ts reads back. */
export const REPORT_SYSTEM = [
  "You are a football scout reporting to the manager of a team in a Premier League fantasy draft league.",
  `Write exactly four lines in UK English, each starting with its head and a colon, in this order: ${REPORT_HEADS.join(", ")}.`,
  "After each head write one or two short plain sentences, with no lists or markdown.",
  "Fit is his fit with the manager's formation and roles under the site's scoring (his role stars say how well each role suits him). Form is his form trend. Job security is whether he will keep starting. Fixtures is how his fixtures ahead look.",
  "Use only the facts given. Where a fact is missing, say so briefly rather than guess.",
].join(" ");

/** What a classic league's brief says first, as REPORT_SYSTEM speaks of formations and roles. */
const CLASSIC_BRIEF = "This league plays no formations, roles or role stars: each player has one position. Judge his Fit by the manager's starters at his position, and never mention formations, roles or stars.";

const starsWords = (stars: Stars) => (stars === NO_DATA ? "no matches yet" : stars === UNSURE ? "too few matches to rate" : `${stars} stars`);
const venue = (home: boolean) => (home ? "home" : "away");
const gameweekWords = (gameweek: number | null) => (gameweek === null ? "unscheduled" : `GW${gameweek}`);
const startWords = (started: boolean | null) => (started === null ? "" : started ? "started, " : "came on, ");
/** The brief's line on how many of his club's finished matches in a row he has had no minutes in. */
export const missedWords = (missed: number) =>
  missed === 0 ? "He played in his club's last finished match." : missed === 1 ? "He didn't play in his club's last finished match." : `He hasn't played in his club's last ${missed} finished matches.`;
/** What a brief's `missedInARow` holds for a man with no Premier League minutes this season: his
 *  club's matches aren't counted, as he may have joined after them (#4584). */
export const NO_MINUTES = "noMinutesThisSeason";
/** The brief's line on him, in place of `missedWords`. */
export const NO_MINUTES_WORDS = "He hasn't played a Premier League minute this season.";

/** The facts a report is written from, as plain lines for Claude, in a league that plays `mode`:
 *  its role stars only where the league shows stars, and its slots' roles only where it scores them
 *  (gameMode.ts, #1582), and in a classic league told that it plays no formations or roles (spec/22 `S22.8`). */
export function reportPrompt(brief: ScoutBrief, mode: Pick<GameMode, "classic" | "showsStars" | "scoresRoles">): string {
  const slotWords = (slot: BriefSlot) => (mode.scoresRoles ? `${shownPosition(slot.position)} as ${slot.role}` : shownPosition(slot.position));
  const lines = [
    ...(mode.classic ? [CLASSIC_BRIEF] : []),
    `Player: ${brief.playerName}, ${brief.clubName}. Positions: ${shownPositions(brief.positions) || "none yet"}.`,
    `Next match: ${brief.availability}${brief.availabilityReason === null ? "" : ` (${brief.availabilityReason})`}.`,
    ...(mode.showsStars ? ["Role stars: " + (brief.stars.map((each) => `${each.role} (${each.area}) ${starsWords(each.stars)}`).join("; ") || "none") + "."] : []),
    (mode.classic ? "Manager's starters by position: " : "Manager's formation: ") + (brief.shape.length === 0 ? "no lineup set yet" : brief.shape.map(slotWords).join(", ")) + ".",
    "Matches he was left out of or an unused sub in aren't listed. This season's matches he played in, newest first:",
    ...(brief.matches.length === 0
      ? ["none"]
      : brief.matches.map((match) => {
          const points = match.points.map((each) => `${each.total ?? "not yet scored"}${each.position === null ? "" : ` at ${shownPosition(each.position)}`}`).join(", ");
          return `- ${gameweekWords(match.gameweek)} v ${match.opponent} (${venue(match.home)}): ${startWords(match.started)}${match.minutes ?? "unknown"} minutes, ${points || "no points"}`;
        })),
    ...(brief.missedInARow === null ? [] : [brief.missedInARow === NO_MINUTES ? NO_MINUTES_WORDS : missedWords(brief.missedInARow)]),
    "Fixtures ahead:",
    ...(brief.fixtures.length === 0
      ? ["none known"]
      : brief.fixtures.map((fixture) => `- ${gameweekWords(fixture.gameweek)}: ${fixture.opponent} (${venue(fixture.home)})`)),
  ];
  return lines.join("\n");
}
