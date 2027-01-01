// The player card's screen tests' cards (playerCard.test.tsx, season.test.tsx, breakdown.test.tsx), and the card opened
// as a manager in the league opens it (playerCard.harness.ts is its fake seam).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Id } from "../../../convex/_generated/dataModel";
import { playerCardPath } from "../../../src/playerCard/paths";
import type { CardAction, PlayedMatch, PlayerCard } from "../../../src/playerCard/seam";
import { breakdownLabel } from "../../../src/playerCard/words";
import { previewGameMode } from "../../../src/shared/preview";
import { meetingRead } from "./clubCode";
import { ARSENAL, COVENTRY } from "../convex/footballRows.harness";
import type { PlayerCardData } from "./playerCard.harness";
import { league, manager, openApp } from "./shell.harness";

/** The team that owns SAKA. */
export const SAKA_POTATOES = "team-saka-potatoes" as Id<"teams">;

export type Category =Extract<PlayedMatch["points"][number]["categories"][number], { points: number }>;
export type Why = Category["why"];
/** A per-action rule's why, the same for all: `actions` at `each` points. */
export const perAction = (actions: number, each: number): Why => ({ actions, value: { shape: "perAction", points: each }, pricedBy: { by: "all" }, cut: null });
export const category = (stat: string, name: string, points: number, why: Why = perAction(1, points)): Category => ({ stat, name, points, why });
const atPosition = (position: "CAM" | "W", each: number): Why => ({ ...perAction(1, each), pricedBy: { by: "position", position } });
const NINETY_MINUTES: Why = { actions: 90, value: { shape: "bands", earned: [{ atLeast: 60, points: 2 }] }, pricedBy: { by: "all" }, cut: null };
export const CATEGORIES = [
  category("goals_scored", "Goals", 5),
  category("assists", "Assists", 4, atPosition("W", 4)),
  category("minutes", "Minutes", 2, NINETY_MINUTES),
  category("yellow_cards", "Yellow cards", 0, perAction(0, -1)),
];
/** The version PRICED was scored under. */
export const PRICED_VERSION = "26_27.2";
/** The selected match's breakdown lines, the match of `gameweek`, in the right column. */
export const breakdownLines = (gameweek: number) =>
  within(screen.getByLabelText(breakdownLabel(gameweek)))
    .getAllByRole("listitem")
    .map((line) => line.textContent);
/** The priced match's row as the game log names it: Arsenal at home to Coventry. */
export const PRICED_OPPONENT = `${COVENTRY.shortName} (H)`;
/** The same as a screen reader says it. */
export const PRICED_OPPONENT_READ = meetingRead(COVENTRY, true);
/** Selects a match in the game log by its opponent, so its breakdown shows; the `index`th of those
 *  so named, as two of the harness's matches share one. */
export async function selectMatch(opponent = PRICED_OPPONENT_READ, index = 0) {
  await userEvent.click((await screen.findAllByRole("button", { name: opponent }))[index]);
}
export const PRICED: PlayedMatch = {
  fixtureCode: 1,
  gameweek: 2,
  kickoff: Date.parse("2026-08-29T14:00:00Z"),
  home: ARSENAL,
  away: COVENTRY,
  minutes: 90,
  score: { home: 2, away: 1 },
  stats: { minutes: 90, goals_scored: 1, assists: 1, touches: 54 },
  // At CAM, where his assist is worth one more, then at W: back to front, as pricedAt.
  points: [
    { position: "CAM", total: 12, categories: CATEGORIES.map((each) => (each.stat === "assists" ? category("assists", "Assists", 5, atPosition("CAM", 5)) : each)) },
    { position: "W", total: 11, categories: CATEGORIES },
  ],
  version: PRICED_VERSION,
  override: null,
  provisional: false,
  live: false,
};
export const NOT_ARRIVED: PlayedMatch = {
  ...PRICED,
  fixtureCode: 2,
  gameweek: 3,
  minutes: null,
  score: null,
  stats: null,
  points: PRICED.points.map((each) => ({ ...each, total: null, categories: each.categories.map((one) => ({ ...one, points: null })) })),
};
/** PRICED with only the winger's price, for a card priced at one position. */
export const AT_W: PlayedMatch = { ...PRICED, points: [PRICED.points[1]] };
/** The game log's scoring columns, at CAM then W: clean sheets score at neither. */
export const LOG_CATEGORIES: PlayerCard["categories"] = [
  { stat: "goals_scored", shortCode: "G", name: "Goals", scoresAt: [true, true] },
  { stat: "assists", shortCode: "A", name: "Assists", scoresAt: [true, true] },
  { stat: "clean_sheets", shortCode: "CS", name: "Clean sheets", scoresAt: [false, false] },
  { stat: "yellow_cards", shortCode: "YC", name: "Yellow cards", scoresAt: [true, true] },
];
export const SAKA: PlayerCard = {
  code: 1001,
  // The name he goes by, and Sportmonks' legal name, which no manager reads (#5045).
  name: "Bukayo Saka",
  fullName: "Bukayo Ayoyinka Temidayo Saka",
  club: ARSENAL,
  clubNumber: 7,
  photo: null,
  gone: false,
  bookings: null,
  positions: ["W", "CAM"],
  pricedAt: ["CAM", "W"],
  ownerTeamName: "Saka Potatoes",
  ownerTeamId: SAKA_POTATOES,
  availability: "out",
  availabilityReason: "Hamstring Injury - Expected back 22 Nov",
  sidelineKind: "injury",
  noGame: false,
  oneBookingAway: null,
  matches: [NOT_ARRIVED, PRICED],
  postponed: [],
  noMatch: [],
  categories: LOG_CATEGORIES,
  // At CAM, then at W, as each match's points.
  lastSeason: { season: 2025, played: { appearances: 34, minutes: 2810, points: [212, 198] } },
  nextFixtures: [{ fixtureCode: 9, gameweek: 10, kickoff: Date.parse("2026-11-07T15:00:00Z"), home: COVENTRY, away: ARSENAL }],
  mode: previewGameMode,
};
/** A man whose two names differ by more than a middle name: the one he goes by, and his legal one
 *  (#5045). */
export const JOELINTON_NAMES = { name: "Joelinton", fullName: "Joelinton Cássio Apolinário de Lira" }; // one-home-ok: the tests' own fixture; the admin preview's copy isn't exported
/** Saka priced at one position, so with no switch. */
export const AT_ONE: PlayerCard = { ...SAKA, pricedAt: ["W"] };
export const RICE: PlayerCard = { ...SAKA, code: 1002, name: "Declan Rice", fullName: "Declan Rice", ownerTeamName: null, ownerTeamId: null, availability: "available", availabilityReason: null, sidelineKind: null, matches: [], nextFixtures: [] };
export const HELD: PlayerCardData = { cards: [SAKA, RICE] };

/** The card's waiver action tests' (waiverAction.test.tsx, waiverActionShut.test.tsx): the run that
 *  can first take a man on waivers, the manager's squad, and the two cards with `action` on one. */
export const FIRST_RUN = { at: Date.parse("2026-11-12T18:00:00Z"), skippedIf: null };
export const SQUAD = [
  { playerCode: 2001, playerName: "Mbeumo" },
  { playerCode: 2002, playerName: "Wissa" },
];
/** Reverse table order, the caller's team with no win holding it at the back. */
export const REVERSE = { closed: false, order: "reverseStandings", wonBid: false, bids: [], promised: [] } satisfies Partial<CardAction>;
export const withAction = (playerCode: number, action: CardAction, waiverRefusal: string | null = null): PlayerCardData => ({ ...HELD, actions: new Map([[playerCode, action]]), waiverRefusal });

/** His card, opened on the match `match` names, as a league home name opens it (S12.37); on his
 *  newest without. */
export const openCard = (card: PlayerCard = SAKA, playerCard: PlayerCardData = HELD, match?: number) =>
  openApp(`${playerCardPath(league.leagueId, card.code)}${match === undefined ? "" : `?match=${match}`}`, manager, { playerCard });
