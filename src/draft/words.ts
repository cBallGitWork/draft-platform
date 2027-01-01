// What the draft room says (spec/04, The draft room; the approved draft room pictures,
// docs/design/approved/draft-room/), in one place for Craig to change in the pull request.

import { shownPosition } from "../../convex/positions/positionTables";
import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from "../../convex/shared/time";
import type { Area, SlotPosition } from "../../convex/lineup/pitch";
import { AREA_ONE_PLAYER_WORDS } from "../../convex/lineup/pitchWords";
import { AREA_PLAYER_WORDS, autoWords, failedWords, listSeparator, POSITION_NAMES, placeWords, playersCount, statColumns, viaWords } from "../shared/words";
import { timeOfDayWords, weekdayTimeWords, whenWords } from "../shared/when/words";
import type { DraftList } from "./seam";
import type { Need } from "./stillToDraft";

/** The page's title, its menu tab's too, and the state beside it. */
export { DRAFT_TITLE, readDraftReportLink, stateWords, draftLoadingWords as loadingWords } from "../shared/words";
/** An old link to the draft room in a league that said "We're not drafting" (S04.68). */
export const noDraftWords = "There's no draft in this league. The squads were filled by hand.";
/** Beside the state while the pick on the clock is back on its full clock after the site was down
 *  (Craig, 14 Nov 2026, on #2204; S04.22). */
export const afterBreakWords = "Draft resumed after a break";
/** A queued player who has left the Premier League, greyed out in his place (S04.25), as the shortlist says it. */
export { leftLeagueWords as goneWords } from "../shared/words";

/** The header's heads and readings, before the start. */
export { draftOrderWords as draftOrderHead } from "../shared/words";
/** Craig, 16 Nov 2026, on #2073: "yes approve set by comish". */
export const setByCommissionerWords = "Set by the commissioner";
export const youPickHead = "You pick";
export const clockHead = "Clock";
/** "Starts Sun 15 Nov, 8.02pm", or "Starts" with no date set. */
export const startsHead = (at: number | null) => (at === null ? "Starts" : `Starts ${whenWords(at)}`);
export const noStartWords = "When the commissioner starts it";

/** Where a team picks in the first two rounds: "8th, then 13th". */
export const youPickWords = (first: number, second: number | null) => (second === null ? placeWords(first) : `${placeWords(first)}, then ${placeWords(second)}`);

/** A pick time, short, in the largest unit it is a whole number of: "90s", "2m", "8h". */
export function pickTimeWords(seconds: number): string {
  const ms = seconds * SECOND_MS;
  if (ms % HOUR_MS === 0) return `${ms / HOUR_MS}h`;
  if (ms % MINUTE_MS === 0) return `${ms / MINUTE_MS}m`;
  return `${seconds}s`;
}
export const aPickWords = (seconds: number) => `${pickTimeWords(seconds)} a pick`;

/** Time left, as a clock counts it: "0:48" under an hour, then "5h 12m", then "1d 4h". */
export function timeLeftWords(left: number): string {
  const ms = Math.max(0, left);
  if (ms < HOUR_MS) {
    const whole = Math.ceil(ms / SECOND_MS) * SECOND_MS;
    return `${Math.floor(whole / MINUTE_MS)}:${String((whole % MINUTE_MS) / SECOND_MS).padStart(2, "0")}`;
  }
  return hoursLeftWords(ms);
}

/** Time left of an hour or more: "5h 12m", then "1d 4h". */
export function hoursLeftWords(ms: number): string {
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h ${Math.floor((ms % HOUR_MS) / MINUTE_MS)}m`;
}
export const inWords = (left: number) => `in ${timeLeftWords(left)}`;

/** The header's heads and readings, while the draft runs. */
export const pickOfHead = (pick: number, picks: number) => `Pick ${pick} of ${picks}`;
export const roundPickWords = (round: number, pickInRound: number) => `Round ${round}, pick ${pickInRound}`;
export const onTheClockHead = "On the clock";
export { teamAndYouWords as yourTeamWords, youTagWords } from "../shared/words";
export const clockAPickHead = (seconds: number) => `${clockHead}, ${aPickWords(seconds)}`;
export const nextHead = "Next";
/** Between the next two teams: "Xhaka Laka, then Havertz Rent". */
export const thenWords = ", then ";
export const yourNextHead = (onTheClock: boolean) => (onTheClock ? "Your next pick after this" : "Your next pick");
/** The title bar's last fact while the draft is live (S04.48): each area his squad is short in, back
 *  to front, "2 goalkeepers, 1 midfielder". */
export const stillNeedHead = "You still need";
const areaCountWords = ({ area, count }: { area: Area; count: number }) => `${count} ${count === 1 ? AREA_ONE_PLAYER_WORDS[area] : AREA_PLAYER_WORDS[area]}`;
export const stillNeedWords = (needs: readonly { area: Area; count: number }[]) => needs.map(areaCountWords).join(listSeparator);
/** Once every minimum is met, each position his squad lacks to field eleven (S04.76): "a central
 *  midfielder", "2 centre-backs, a striker". */
export const stillNeedForElevenWords = (needs: readonly { position: SlotPosition; count: number }[]) =>
  needs
    .map(({ position, count }) => {
      const named = POSITION_NAMES[position].toLowerCase();
      return count === 1 ? aWords(named) : `${count} ${named}s`;
    })
    .join(listSeparator);
/** What a team must still draft, positions alone as above, and with an area among them all by
 *  number: "1 goalkeeper, 2 centre-backs". */
const needsWords = (needs: readonly Need[]) => {
  const positions = needs.filter((need) => "position" in need);
  if (positions.length === needs.length) return stillNeedForElevenWords(positions);
  return needs
    .map((need) => ("area" in need ? areaCountWords(need) : `${need.count} ${POSITION_NAMES[need.position].toLowerCase()}${need.count === 1 ? "" : "s"}`))
    .join(listSeparator);
};
/** Why a man who'd leave the reader's squad short can't be drafted (S04.86): "You still need 1
 *  goalkeeper, 2 centre-backs". */
export const leavesShortWords = (needs: readonly Need[]) => (needs.length === 0 ? notLegalWords.areasShort : `${stillNeedHead} ${needsWords(needs)}`);
/** "a forward", "an attacking midfielder". */
const aWords = (named: string) => `${/^[aeiou]/.test(named) ? "an" : "a"} ${named}`;
export const inPicksWords = (picks: number) => (picks === 1 ? "in 1 pick" : `in ${picks} picks`);
/** The same in a slow draft, by the time those picks could take: "in about 5 days", hours under a day. */
export function inAboutWords(ms: number): string {
  const [size, unit] = ms < DAY_MS ? [HOUR_MS, "hour"] : [DAY_MS, "day"];
  const count = Math.round(ms / size);
  return `in about ${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** The board. */
export const BOARD_TITLE = "Board";
export const roundsShownWords = (first: number, last: number, rounds: number) => `Rounds ${first} to ${last} of ${rounds}`;
export const theOrderRoundsWords = (first: number, last: number, rounds: number) => `The order, rounds ${first} to ${last} of ${rounds}`;
export const wholeBoardWords = "All rounds";
export const roundHead = { short: "Rd", long: "Round" };
/** Which way a round runs, for screen readers: the snake turns each round. */
export const roundWayLabel = (leftToRight: boolean) => (leftToRight ? "runs left to right" : "runs right to left");
/** Which way a round runs, as the board draws it beside the round, decoration, as roundWayLabel
 *  says it; the text-presentation selector keeps the arrows from drawing as bright emoji. */
export const roundWayGlyph = (leftToRight: boolean) => (leftToRight ? "▶︎" : "◀︎");
/** A pick's slot, "4.03": src/shared/words.ts, as the Table's Draft tab says it too, with the
 *  auto-pick's mark, `autoWords`. */
export { slotWords } from "../shared/words";
/** Before the time it has left: "4.03, 0:48". */
export const onTheClockSlotWords = (slot: string) => `${slot}, `;
/** A pick made: "MCI, 1.01", and "MCI, 1.01, auto" for one auto-pick made, which the whole league
 *  sees (Craig, 5 Nov 2026, on #1100). */
export const pickedWords = (clubShortName: string, slot: string, auto: boolean) => `${clubShortName}, ${slot}${auto ? `, ${autoWords}` : ""}`;
/** A traded pick (#1096): "via" the team it came from, whose turn it falls on, under the team that
 *  holds it now (spec/04, The picks; the approved draft room picture): "via Bale Out". */
export { viaWords } from "../shared/words";
/** A traded pick made or on the clock, whose first lines are taken: "Rovers XI via Bale Out". */
export const heldViaWords = (owner: string, team: string) => `${owner} ${viaWords(team)}`;
/** A pick whose player the football data no longer holds (#323). */
export const lostPlayerWords = "Player missing from the football data";
/** A pick whose team the draft order no longer holds. */
export const lostTeamWords = "Team missing from the draft order";
/** The queue and do-not-draft panels (spec/04, The queue and the ranking; #1100). */
export const QUEUE_TITLE = "Your queue";
/** How many of the queue's men are still to be had, of how many are in it, once any are drafted or gone (#4941). */
export const queueAside = (left: number, listed: number) => `${left === listed ? left : `${left} of ${listed} left`}, only you see it`;
export const loadingListsWords = "Loading your queue…";
export const emptyQueueWords = "No one in your queue.";
export const fromShortlistWords = "Add from your Scouting shortlist";
export const addWholeShortlistWords = "Add my whole shortlist";
export { shortlistAddedWords } from "../shared/words";
export const DO_NOT_DRAFT_TITLE = "Do not draft";
/** In the selected player's panel, beside "Do not draft" (the approved draft room picture), as
 *  Scouting's shortlist says it. */
export { addToQueueWords } from "../shared/words";
export const doNotDraftAside = (count: number) => `${count}, auto-pick skips them`;
/** The lists, for screen readers. */
export const queueListLabel = QUEUE_TITLE;
export const doNotDraftListLabel = "Your do-not-draft list";
/** On a row's cross, for screen readers: whom it takes off which list. */
export const takeOffLabel = (name: string, list: DraftList) =>
  list === "queue" ? `Take ${name} off your queue` : `Take ${name} off your do-not-draft list`;
/** On a queued row's handle, for screen readers: it drags, or moves a place with the arrow keys. */
export const moveLabel = (name: string, place: number) => `Move ${name}, ${placeWords(place)} in your queue. Drag, or use the up and down arrows`;
/** A queued row's handle, decoration, as moveLabel says it. */
export const dragGlyph = "⠿";
/** A row's cross and a link onwards ("Player card ▸"), decoration, as each carries its label. */
export { closeGlyph, foldedGlyph } from "../shared/controls/words";
export const listChangeFailedWords = failedWords("your draft lists didn't change");

/** The auto-pick panel (spec/04, Auto-pick; #1100). */
export const AUTO_PICK_TITLE = "Auto-pick";
export const autoPickAside = "you pick";
/** A clock run out is a missed pick on screen (Craig, 24 Dec 2026, on #3344: "Missed picks"). */
export const missedPicksHead = "Missed picks";
/** "1 missed pick", "2 missed picks". */
const missedPicksCount = (count: number) => (count === 1 ? "1 missed pick" : `${count} missed picks`);
/** After "Missed picks 1 of 2": what the limit does, or that the league has none. */
export const missedPicksWords = (limit: number | null) =>
  limit === null ? "Your league never puts you on auto-pick." : `After ${missedPicksCount(limit)} you go on auto-pick. It picks from your queue first, then the site's ranking.`;
/** Why he is on auto-pick and what comes next, for the notice under the title bar (S04.29; the
 *  approved draft room README): missed picks or the commissioner put him on it with his full clock
 *  still to come, on the clock now (`thisOne`) or not, or his picks are made at once, with the last
 *  one it made if any. */
export type OnAutoPick =
  | { kind: "missed"; missed: number; thisOne: boolean }
  | { kind: "commissioner"; thisOne: boolean }
  | { kind: "atOnce"; lastAutoSlot: string | null };
const FROM_QUEUE = "from your queue first, then the site's ranking.";
/** The notice's words: its first sentence, in orange, then the rest. */
export function onAutoPickWords(on: OnAutoPick): { lead: string; rest: string } {
  if (on.kind === "atOnce") {
    return { lead: "You're on auto-pick.", rest: on.lastAutoSlot === null ? `Your picks are made at once, ${FROM_QUEUE}` : `It made your last pick, ${on.lastAutoSlot}.` };
  }
  const lead = on.kind === "missed" ? `You're on auto-pick after ${missedPicksCount(on.missed)}.` : "The commissioner has put you on auto-pick.";
  return { lead, rest: `${on.thisOne ? "This one is still yours." : "Your next pick is still yours."} Miss it and the rest are made for you at once, ${FROM_QUEUE}` };
}
/** The notice while "you're up next" emails are off for the day (S11.3), till `backAt`, told in the
 *  reader's own zone: its first sentence, in orange, then the rest. */
export const emailsOffWords = (backAt: number) => ({
  lead: `Up-next emails are off until ${weekdayTimeWords(backAt)}.`,
  rest: "The site has used up today's emails. You'll still get a letter in Mail when you're up. Keep an eye on the draft room.",
});
/** The notice after a missed pick (S04.79), its first sentence in orange: who auto-pick took for
 *  him ("Auto-pick made your pick." when the football data has lost him), then his missed picks
 *  so far. */
export const missedPickWords = (name: string | null, missed: number, limit: number | null) => ({
  lead: "Time's up.",
  rest: `${name === null ? "Auto-pick made your pick." : `Auto-pick took ${name} for you.`} ${missedPicksHead} ${missed}${limit === null ? "" : ` of ${limit}`}.`,
});
export const turnOnAutoPickWords = "Turn auto-pick on";
export const takeControlBackWords = "Take control back";

/** The players list (spec/04, The draft room; #1099): Scouting's, each player the reader's team
 *  can't take greyed out in his place, with why. */
export { PLAYERS_TITLE, loadingPlayersWords } from "../shared/words";
/** How many are listed: "440 players" before the start, "412 left" from then on. */
export const listedCountWords = (count: number, started: boolean) => (started ? `${count} left` : playersCount(count));
export const notLegalWords = {
  squadFull: "Squad full",
  clubFull: "Club full",
  areasShort: "Leaves a position short",
  /** Picking him would leave no legal squad from the players still undrafted (#1088). */
  noFinish: "Can't complete your squad",
  /** Picking him would leave another team unable to reach a position's minimum (S04.35). */
  othersShort: "Leaves another team short",
} as const;
export const selectLabel = (name: string) => `Show ${name}`;
export const closePanelLabel = "Close";
/** The players list's title bar (the approved picture): the position tabs, Find and the stats. */
export const positionTabsLabel = "Position";
export const everyPositionTabWords = "All";
export const findLabel = "Find";
export const findPlaceholder = "Player or club";
export const statsLabel = "Stats:";
/** The stats the list opens on (spec/04, The draft room: "a easy to see view first"). */
export const overviewWords = "Overview";
/** The list's own columns besides Scouting's Pos and Player: a short head, and what it stands for. */
export const draftColumns = {
  rank: { short: "Rank", long: "The site's ranking" },
  ...statColumns,
} as const;
export { lastSeasonPointsColumn, pointsInSeasonColumn } from "../shared/words";
/** A row's mark for a player in the reader's queue, by his place in it. */
export const queueMarkWords = (place: number) => `Queue ${place}`;

/** The selected player's panel. */
export const draftPlayerWords = (name: string) => `Draft ${name}`;
/** A Draft or Pick for button while the last pick can still be undone and the next clock waits
 *  (S04.60): "Draft Saka in 0:07", "Pick for Saka Potatoes in 0:07". */
export const waitWords = (action: string, left: number) => `${action} ${inWords(left)}`;
/** Under the Draft button while the reader is on the clock: "Pick 4.03, 0:48 left". */
export const pickLeftWords = (slot: string) => `Pick ${slot}, `;
export const leftSuffixWords = " left";
/** The Draft button for the 10 seconds after the reader's own pick (spec/04, The draft room;
 *  #1458), naming the man it takes back: "Undo Guéhi", and under it "0:08 left"; "Undo" when the
 *  football data has lost him (#4521). */
export const undoMyPickWords = (name: string | null) => (name === null ? "Undo" : `Undo ${name}`);
export { DRAFT_PAUSED_SUBJECT as pausedPickWords } from "../../convex/mail/draftLetterWords";
/** Under a Draft button that waits (S04.80): the last manager can still undo his pick. */
export const undoStillOpenWords = (teamName: string) => `${teamName} can still undo their pick`;
/** Under it when the last pick was the reader's own, his next one straight after (S04.87). */
export const yourUndoOpenWords = "You can still undo your last pick";
export const takenWords = (teamName: string) => `On ${teamName}`;
export const playsHead = "Plays";
export const rankHead = "Rank";
/** After a season's points: "in 36 games". */
export const inGamesWords = (games: number) => (games === 1 ? " in 1 game" : ` in ${games} games`);
/** A player not in last season's data (Craig, 4 Nov 2026). */
export const newcomerWords = "Not in last season's data";
export { YOUR_SQUAD_TITLE as yourSquadHead } from "../shared/words";
/** How many of his position and of his club the reader's squad holds: "AM 0, MUN 1 of 2", the club
 *  maximum left off where the league sets none. */
export const yourSquadWords = (position: string, atPosition: number, club: string, atClub: number, maxPerClub: number | null) =>
  `${shownPosition(position)} ${atPosition}, ${club} ${atClub}${maxPerClub === null ? "" : ` of ${maxPerClub}`}`;
/** After it, while he'd fill an area the squad is still short in (S04.48): ", counts as a forward",
 *  ", counts as a defender or midfielder". */
export function countsAsWords(areas: readonly Area[]): string {
  return `, counts as ${aWords(areas.map((area) => AREA_ONE_PLAYER_WORDS[area]).join(" or "))}`;
}
/** After it, for an attacking midfielder while the squad is short of midfielders (S04.83). */
export const notAMidfielderWords = `, doesn't count as ${aWords(AREA_ONE_PLAYER_WORDS.midfield)}`;
/** While the reader's squad is empty. */
export const emptySquadWords = "No players yet";
export { playerCardWords } from "../shared/words";
export const pickFailedWords = "The pick couldn't be made. Try again.";
export const undoFailedWords = "The pick couldn't be undone. Try again.";

export const noRoundsWords = "The league has no squad size limit yet, so the draft has no rounds.";

/** The commissioner's panel (spec/04, The commissioner; #1101), which only whoever runs the league
 *  sees. */
export const COMMISSIONER_TITLE = "Commissioner";
export const onlyYouWords = "only you see this";
export const startNowWords = "Start the draft now";
/** Opens League settings' draft panel, where the start date is set or cleared (#1476). */
export const changeStartWords = "Change the start";
export const pauseWords = "Pause the draft";
export const resumeWords = "Resume the draft";
export const undoLastWords = "Undo last pick";
export const pickForTeamWords = (team: string) => `I'll pick for ${team}`;
export const stopPickingForWords = (team: string) => `Stop picking for ${team}`;
/** While the draft runs: he makes the pick for the team on the clock, with the selected player. */
export const pickForWords = (team: string) => `Pick for ${team}`;
/** While the draft runs: he puts the team chosen in the box beside it, one with a manager, on
 *  auto-pick (S04.45; #4786). The box opens on its first words. */
export const putOnAutoPickWords = "Put on auto-pick";
export const chooseTeamWords = "Choose a team";
/** Under the box, the teams with a manager he has on auto-pick, in the draft's order: "On auto-pick: Team 1, Team 4". */
export const onAutoPickTeamsWords = (teams: string[]) => `On auto-pick: ${teams.join(", ")}`;
/** Why the team on the clock can't take the selected player, as a sentence: the team he is already
 *  on, or the squad rule the pick would break: "Rice is already on Gaffer Gareth FC" (#4941). */
export const pickForWhyNotWords = (player: string, team: string, why: { on: string } | keyof typeof notLegalWords, needs: readonly Need[]) => {
  if (typeof why === "object") return `${player} is already on ${why.on}`;
  // What the team must still draft, as the manager's own refusal names it (S04.86).
  return why === "areasShort" && needs.length > 0 ? `${team} still needs ${needsWords(needs)}` : pickForNotLegalWords[why](player, team);
};
const pickForNotLegalWords: Record<keyof typeof notLegalWords, (player: string, team: string) => string> = {
  squadFull: (_player, team) => `${team} has a full squad`,
  clubFull: (player, team) => `${team} can't take another player from ${player}'s club`,
  areasShort: (player, team) => `${player} would leave ${team} short in a position`,
  noFinish: (player, team) => `${team} couldn't complete its squad after ${player}`,
  othersShort: (player) => `${player} would leave another team short`,
};
/** In the same place, with no player selected for Pick for to take. */
export const pickForNobodyWords = "Choose a player from the list first";
export const unmanagedWords = (team: string) => `${team} has no manager. It's on auto-pick unless you pick for it`;
export const youPickForWords = (team: string) => `You pick for ${team}. If its clock runs out, auto-pick takes over`;
/** With when it was made in a slow draft, null in a quick one: "…took Gordon NEW, 4.02, at 9.14am". */
export const lastPickWords = (team: string, player: string, slot: string, at: number | null) =>
  `Last pick: ${team} took ${player}, ${slot}${at === null ? "" : `, at ${timeOfDayWords(at)}`}`;
export const pickTimeLabel = "Pick time";
export const whilePausedWords = "change it while paused";
export const badPickTimeWords = "Type a time like 90s, 2m or 8h.";
