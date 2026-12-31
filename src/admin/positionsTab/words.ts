// What the Positions tab says (spec/06, The admin oversees them), in one place for Craig to change
// in the pull request.

import type { ChangeThresholds } from "../../../convex/positions/positionChanges";
import { shownPosition, type Position } from "../../../convex/positions/positionTables";
import type { PositionSource } from "../../../convex/positions/positions";
import { READING_SITES, siteSearchUrl } from "../paths";
import type { WaitingKind } from "./waitingRows";

export const waitingTitle = "Waiting for you";
export const nothingWaitingWords = "Nothing waiting.";
export const waitingColumns = {
  positions: { short: "Pos", long: "Positions" },
  player: { short: "Player", long: "Player" },
  kind: { short: "Waiting", long: "Why he's waiting" },
  what: { short: "What", long: "What's waiting" },
} as const;

/** The list's filters: everyone, or one kind. */
export const filtersLabel = "Show";
export const allWords = "All";
export const filterWords: Record<WaitingKind, string> = {
  newSigning: "New signings",
  unplaced: "No position",
  starts: "Starts",
  flagged: "Flagged",
  removed: "Removed",
};
/** Why a player waits, on his row. */
export const kindWords: Record<WaitingKind, string> = { ...filterWords, newSigning: "New signing" };

const startsWords = (count: number) => `${count} ${count === 1 ? "start" : "starts"}`;
/** What flags a position, then removes it (spec/06, When positions change). */
const elsewhereWords = (count: number | string) => `${count} starts in a row elsewhere`;
export const labelWords = (label: string) => `Label: ${label}`;
export const setAreaWords = "Set his area";
export const proposedWords = (proposals: readonly { position: Position; starts: number }[]) =>
  `Proposed: ${proposals.map(({ position, starts }) => `${shownPosition(position)}, ${startsWords(starts)} there`).join("; ")}`;
export const flaggedWords = (position: Position, startsElsewhere: number, { removeAfter }: ChangeThresholds) =>
  `${shownPosition(position)}: ${elsewhereWords(startsElsewhere)}; removed at ${removeAfter}`;
export const removedWords = (position: Position, { removeAfter }: ChangeThresholds) => `${shownPosition(position)}: ${elsewhereWords(`${removeAfter}+`)}`;

/** The search box on the list's plate: it finds any player, waiting or not. */
export const findAnyWords = "Find any player";
/** A row's button: his name and club, as it shows them (WCAG 2.5.3; S12.14), then what it does. */
export const openPlayerLabel = (name: string, club: string) => `${name} ${club}: open his positions`;

/** Beside his name on his panel: his club, and why he waits. */
export const playerAsideWords = (club: string, kind: WaitingKind | null) => (kind === null ? club : `${club}, ${kindWords[kind].toLowerCase()}`);
export const labelTitle = "Label";
export { noPositionWords } from "../../shared/words";
export const positionsListLabel = (name: string) => `${name}'s positions`;
const sourceNames: Record<PositionSource, string> = { starts: "from his starts", label: "from his label", admin: "set by you" };
export const sourceWords = (source: PositionSource, confirmed: boolean) => (source === "starts" && confirmed ? `${sourceNames.starts}, approved` : sourceNames[source]);
export const unconfirmedWords = "Unconfirmed";
export const proposedChipWords = "Proposed";
export const removedChipWords = "Removed";
export const flaggedChipWords = (startsElsewhere: number) => `Flagged: ${startsElsewhere} in a row elsewhere`;
export const removeLabel = (position: Position, name: string) => `Remove ${shownPosition(position)} from ${name}`;

export const startsTableLabel = (name: string) => `${name}'s starts`;
export const startsColumns = {
  position: { short: "Pos", long: "Position" },
  starts: { short: "Starts", long: "Starts there" },
  last: { short: "Last", long: "Last started there" },
} as const;

export const confirmLabelWords = "Confirm his label";
export const approveStartsWords = (name: string) => `Approve ${name}'s starts`;
export const goesWords = (position: Position, { removeAfter }: ChangeThresholds) => `${shownPosition(position)} goes after ${removeAfter} in a row elsewhere`;
export const wentWords = (position: Position, { removeAfter }: ChangeThresholds) => `${shownPosition(position)} removed after ${removeAfter} in a row elsewhere`;
export const keepWords = (position: Position) => `Keep ${shownPosition(position)}`;

/** A player with no positions counts towards one area's squad minimum, the admin's choice, until a
 *  feed places him (spec/06 `S06.1`). */
export const areaLabel = "His area until a feed places him";
export const noAreaWords = "None";
export const giveLabel = "Give him";
export const setWords = "Set";
export const setPositionLabel = "Set his position";

/** His name on the draft board and the pitch: whole, "Gabriel Jesus", or cut, "G.Jesus" and "Jesus";
 *  as Sportmonks has it until the admin sets it (spec/04 `S04.64`). */
export const nameShownLabel = "Name on board and pitch";
export const nameShownWords = { whole: "Full name", cut: "Short name" } as const;
export const asFeedWords = (wholeFromFeed: boolean) => `As Sportmonks has it (${wholeFromFeed ? "full" : "short"})`;
export const setNameShownWords = "Set how his name shows";
export const staysWords = "What you set stays until you remove it. Remove one and managers playing him there get a letter.";

/** Where to read up on a player, as a web search on one site each: nothing is fetched (spec/06). */
export const readingLinks = (fullName: string) => [
  { label: "Transfermarkt", href: siteSearchUrl(READING_SITES.transfermarkt, fullName) },
  { label: "FotMob", href: siteSearchUrl(READING_SITES.fotMob, fullName) },
  { label: "Understat", href: siteSearchUrl(READING_SITES.understat, fullName) },
];

export const clubTitle = "Approve a whole club";
export const clubLabel = "Club";
export const clubWaitingWords = (name: string, count: number) => (count === 0 ? name : `${name}, ${count} waiting`);
export const approveClubWords = "Approve the club";
export const approveClubAsked = (club: string) => ({ question: `Approve everyone waiting at ${club}?`, yes: "Approve them" });
