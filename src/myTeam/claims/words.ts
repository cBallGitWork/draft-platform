// What My team's Transactions tab says of waiver claims, the waiver order and the runs (#1200), in
// one place for Craig to change in the pull request. League settings' Waivers tab says the order's
// and the runs' the same way.

import { shortThenLongName } from "../../shared/controls/words";
import { type LeaguePosition, shownPosition } from "../../../convex/positions/positionTables";
import type { WaiverOrderType } from "../../../convex/rules/leagueRulesShape";
import { PERIOD_GAMEWEEKS } from "../../../convex/scouting/periods";
import { placeWords, pointsShort } from "../header/words";
import { BIDS_TITLE, BID_ORDER_TITLE, BIDS_SETTLE_TITLE, bidsWord, bottomBidsFirstWords, everyTeamWords } from "../../shared/words";
import { afterLastMatchWords, type FirstRun, gameweekShort, noRunWords, weekdayTimeWords, weekdayWords, whenWords } from "../../shared/when/words";

export { pointsShort };

export const PENDING_CLAIMS_TITLE = "Bids waiting";
export const CLAIMS_TITLE = BIDS_TITLE;
export const HISTORY_TITLE = "History";
export { newestFirstWords } from "../../shared/words";
export const noClaimsWords = "No bids waiting.";
export const claimsLoadingWords = "Loading your bids…";
/** While League settings' Claims panel loads every team's, for a commissioner with no team (#1487). */
export const everyTeamClaimsLoadingWords = "Loading every team's bids…";
export const claimsClosedWords = "Bids reopen after the gameweek's last match.";
export const claimsNotOpenWords = "Bids open after the draft.";
export const playersOnWaiversWords = "Released players, in Scouting ›";

export const claimColumns = {
  handle: { short: "", long: "Drag to reorder" },
  rank: { short: "Priority", long: "Your order for bids that settle together" },
  positions: { short: "Pos", long: "Positions" },
  claim: { short: "Bid", long: "Bid" },
  points: { short: `Last ${PERIOD_GAMEWEEKS.last6} GWs`, long: `Points, last ${PERIOD_GAMEWEEKS.last6} gameweeks` },
  run: { short: "Settles", long: "When bids on him first settle" },
  drop: { short: "Drop", long: "Drop" },
  /** The manager's own claims say Claim and Drop as In and Out (the team-transactions picture,
   *  #1031); the commissioner's Every team view keeps the waivers picture's words. */
  in: { short: "In", long: "In" },
  out: { short: "Out", long: "Out" },
};
export const claimsTableLabel = "Your bids waiting";
export const everyTeamTableLabel = "Every team's bids waiting";

/** A run, in the viewer's own zone like every time on a screen (spec/12, Times): "Wed 11 Nov, 6pm". */
export const runWords = whenWords;
/** A run, short: "Wed 6pm". */
export const runShort = weekdayTimeWords;
/** A run's day alone: "Wed". */
export const runDayWords = weekdayWords;
export { type FirstRun, firstRunShort } from "../../shared/when/words";
/** A run by its day: "Wed run", or "Run after GW12's last match". */
export const runNameWords = (run: FirstRun) =>
  run === null ? noRunWords : run.skippedIf !== null ? `Settles ${afterLastMatchWords(run.skippedIf)}` : `Settles ${runDayWords(run.at)}`;
/** A run's group in the pending claims: "Wed 11 Nov, 6pm run", and how many it holds. */
export const runGroupWords = (run: FirstRun) => (run === null || run.skippedIf !== null ? runNameWords(run) : `Settles ${runWords(run.at)}`);
/** The same over his own bids, whose panel has no title: "Bids, settle Wed 11 Nov, 6pm". */
export const bidsGroupWords = (run: FirstRun) =>
  run === null ? `${CLAIMS_TITLE}, ${noRunWords.toLowerCase()}` : `${CLAIMS_TITLE}, settle ${run.skippedIf !== null ? afterLastMatchWords(run.skippedIf) : runWords(run.at)}`;
export const claimsInWords = (claims: number) => `${claims} ${bidsWord(claims)}`;
/** Who goes when a claim names nobody. */
export const freePlaceWords = "No drop";
/** A claim whose drop an earlier claim in its run names too. */
export const failsIfWords = (rank: number) => `Fails if bid ${rank} goes through`;
/** A claim whose drop is in a trade under review, which holds him: it can only go through if that
 *  trade is stopped first (`S08.57`). */
export const failsUnlessStoppedWords = "Fails unless his trade is stopped";
/** The selected claim's panel title, "Claim 2", its run on the plate (the team-transactions
 *  picture, #1031). */
export const claimPanelTitle = (rank: number) => `Bid ${rank}`;
export const claimInLabel = "In";
export const dropLabel = "Out";
export { chooseDropWords, dropNobodyWords } from "../../shared/words";
/** A player the Out list offers, in one line as a browser's list takes: "ST Calvert-Lewin, Leeds". Nothing in
 *  such a list can be hovered or tapped for its name, so the club is whole. */
export const dropOptionWords = ({ name, positions: [main], club }: { name: string; positions: readonly LeaguePosition[]; club: { name: string } }) =>
  `${main === undefined ? "" : `${shownPosition(main)} `}${name}, ${club.name}`;
export const moveUpWords = "Move up";
export const moveDownWords = "Move down";
export { withdrawWords } from "../../shared/controls/words";
export { playerCardWords } from "../../shared/words";
export const dragHandleLabel = (playerName: string) => `Drag the bid for ${playerName} to reorder it`;
export const dragGlyph = "⋮⋮";
/** A claim's player button: his name and club as it shows them first (WCAG 2.5.3; S12.14), then the
 *  club's name in full (S12.113). */
export const selectClaimLabel = (playerName: string, club: { name: string; shortName: string }) =>
  `${playerName} ${shortThenLongName({ short: club.shortName, long: club.name })}: open the bid`;
export const claimFailedWords = "That bid couldn't be changed. Try again.";

/** The commissioner's switch between his own claims and every team's. */
export const claimsViews = ["mine", "everyTeam"] as const;
export type ClaimsView = (typeof claimsViews)[number];
export const claimsViewWords: Record<ClaimsView, string> = { mine: "Mine", everyTeam: everyTeamWords };
export const claimsViewLabel = "Whose bids";
/** A team's group under Every team: "1st in the waiver order, 1 claim". */
export const teamGroupWords = (place: number | null, claims: number) =>
  `${place === null ? "" : `${placeWords(place)} in the bid order, `}${claimsInWords(claims)}`;
export const teamsWithoutClaimsWords = (teams: number) => `${teams} ${teams === 1 ? "team" : "teams"} with no bids`;

export const WAIVER_ORDER_TITLE = BID_ORDER_TITLE;
export const waiverOrderWords: Record<WaiverOrderType, string> = { reverseStandings: "Reverse table order", rotating: "Rolling" };
/** A team's line in the waiver order: "8th," then its points (Craig, 10 Nov 2026: "dont need to say
 *  x in the table"). */
export const tablePlaceWords = (place: number) => `${placeWords(place)}, `;
/** Which table the order's places and points are from while a gameweek is on (#4527): the one the
 *  last finished gameweek left, or, with none of the league's finished, the one before the first. */
export const orderTableWords = (tableAfter: number | null) =>
  tableAfter === null ? "Table before the first gameweek." : `Table after ${gameweekShort(tableAfter)}.`;
/** The table order's first sentence while every team is still on 0: level teams go by the reverse
 *  of the draft order (S08.18; the second playtest, #5031). */
export const levelBidsFirstWords = "Every team is level on 0, so the last team in the draft order bids first.";
/** Under the waiver order: how it works now, naming the gameweek whose end resets it (the one under
 *  way in the lock, else the next deadline's); while a gameweek is on, `tableAfter` names the table
 *  first (`orderTableWords`), and between gameweeks it is undefined. `level` is whether every team
 *  is still on 0, none of the league's gameweeks ended (`WaiversView.tableAfter` null). */
export const waiverOrderNote = (type: WaiverOrderType, resetsAfter: number | null, tableAfter?: number | null, level = false) => {
  const backUntil = `A successful bid sends you to the back until ${resetsAfter === null ? "the gameweek" : gameweekShort(resetsAfter)} ends.`;
  const how =
    type === "rotating"
      ? "A successful bid sends a team to the back, and the order never resets."
      : level
        ? `${levelBidsFirstWords} ${backUntil}`
        : `${bottomBidsFirstWords} ${backUntil} Teams level on points go by the table's tie-breaks.`;
  return tableAfter === undefined ? how : `${orderTableWords(tableAfter)} ${how}`;
};
export const waiverOrderLoadingWords = "Loading the bid order…";

export const RUNS_TITLE = BIDS_SETTLE_TITLE;
export const nextRunWords = "Next";
export const freeAgentsWords = "Free agents";
/** A run still failing after its retries (Craig, 14 Nov 2026, S08.23). */
export const waiversDelayedWords = "Bids delayed";
/** Free agents before the league's draft is over (S08.1), matching `claimsNotOpenWords`. */
export const freeAgentsNotOpenWords = "Open after the draft";
/** A run that falls after a gameweek's deadline: it is skipped if that gameweek's last match isn't
 *  over by then, which isn't known ahead (Craig, 11 Nov 2026, on #1488). */
export const skippedIfWords = (gameweek: number) => `Skipped if ${gameweekShort(gameweek)} is still on`;
/** A run's note: the manager's claims in it, then Next or when it is skipped, "2 claims, next";
 *  null where there is none. */
export const runNoteWords = ({ claims, next, skippedIf }: { claims: number; next: boolean; skippedIf: number | null }) => {
  const state = skippedIf !== null ? skippedIfWords(skippedIf) : next ? nextRunWords : null;
  if (claims === 0) return state;
  return state === null ? claimsInWords(claims) : `${claimsInWords(claims)}, ${state[0].toLowerCase()}${state.slice(1)}`;
};
/** When free agents can be picked up: never before the league's draft is over (S08.1). In the lock,
 *  or shut with its first run after the next deadline, it waits on `waitsOn`'s last match, whose
 *  time isn't known ahead, so it says so in words (Craig, 11 Nov 2026: "after GW12's last match"). */
export const windowWords = ({ drafted, open, locked, firstRun, waitsOn, gameweek }: { drafted: boolean; open: boolean; locked: boolean; firstRun: number | null; waitsOn: number | null; gameweek: number | null }) => {
  if (!drafted) return freeAgentsNotOpenWords;
  const to = gameweek === null ? "" : ` to the ${gameweekShort(gameweek)} deadline`;
  if (open && !locked) return `Open${to}`;
  if (locked || waitsOn !== null) return `From when bids settle after ${waitsOn === null ? "the gameweek" : gameweekShort(waitsOn)}'s last match${to}`;
  return firstRun === null ? "Closed" : `From ${runShort(firstRun)}${to}`;
};
