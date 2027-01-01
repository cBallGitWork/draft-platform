// The Tactics tab's screen tests' shared setup (#14): a small Arsenal squad, four starting and two
// on the bench, and the ways to find the pitch, its players and targets, and the squad's rows.

import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LANES, type Cell } from "../../../convex/lineup/pitch";
import { ROWS_DRAWN } from "../../../src/ui/pitch/rowLayout";
import type { Position } from "../../../convex/positions/positionTables";
import { MY_TEAM_PATH } from "../../../src/frame/menu";
import type { OpenTactics } from "../../../src/myTeam/tactics/seam";
import { allFormationsWords, BENCH_TITLE, instructionLabel, moreAboutRolesWords, onPitchWords, pitchLabel, presetLabel, roleMenuLabel, savePresetWords, selectionTableLabel, swapLabel, undoWords, whoseRoleWords } from "../../../src/myTeam/tactics/words";
import { applyWords, CLASSIC_FORMATIONS, WINDOW_TITLE } from "../../../src/myTeam/tactics/formationWindow/words";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { ARSENAL } from "../convex/footballRows.harness";
import type { MyTeamData } from "./myTeam.harness";
import { manager, openApp } from "./shell.harness";
import { TACTICS_GAMEWEEK, openTactics } from "./tactics.harness";
import { TWELVE_HOUR } from "./twelveHour";

export type Member = OpenTactics["squad"][number];
export const member = (playerCode: number, name: string, positions: Position[], number: number | null = null): Member => ({
  playerCode,
  name,
  clubShortName: ARSENAL.shortName,
  clubName: ARSENAL.name,
  clubCode: ARSENAL.code,
  unheld: false,
  gone: false,
  positions,
  flagged: [],
  number,
  stars: [],
  availability: "available",
  availabilityReason: null,
  sidelineKind: null,
  noGame: false,
  oneBookingAway: null,
  notPlaying: false,
});

export const RAYA = member(1, "Raya", ["GK"]);
export const SALIBA = member(2, "Saliba", ["CB"]);
export const RICE = member(3, "Rice", ["CDM", "CM"]);
export const HAVERTZ = member(4, "Havertz", ["ST"]);
export const ARRIZABALAGA = member(5, "Arrizabalaga", ["GK"]);
export const WHITE = member(6, "White", ["FB", "WB"]);
export const SQUAD = [RAYA, SALIBA, RICE, HAVERTZ, ARRIZABALAGA, WHITE];

export const at = (player: Member, cell: Cell) => ({ playerCode: player.playerCode, ...cell });
/** Saliba's cell in the saved lineup, left-centre of defence. */
export const SALIBAS_CELL = { area: "defence", lane: "leftCentre" } as const satisfies Cell;
/** Havertz's cell in the saved lineup, centre of attack. */
export const HAVERTZS_CELL = { area: "attack", lane: "centre" } as const satisfies Cell;
/** Four starters and two on the bench: the screen never judges whether eleven stand. */
export const STARTERS = [
  at(RAYA, { area: "goalkeeper", lane: "centre" }),
  at(SALIBA, SALIBAS_CELL),
  at(RICE, { area: "midfield", lane: "centre" }),
  at(HAVERTZ, HAVERTZS_CELL),
];
export const SAVED = openTactics({
  squad: SQUAD,
  lineup: { fromGameweek: TACTICS_GAMEWEEK, starters: STARTERS, bench: [ARRIZABALAGA.playerCode, WHITE.playerCode], leftSquad: [], joinedBench: [], vacated: [] },
});

export const openTacticsTab = (myTeam: MyTeamData = { tactics: SAVED }, session = manager) => openApp(MY_TEAM_PATH, session, { myTeam });
export const pitch = () => screen.getByRole("group", { name: pitchLabel });
export const selectionTable = () => screen.getByRole("table", { name: selectionTableLabel });
/** Each row of the Selection table under its heads, as its words read; the bench's plate as its
 *  title. */
export const squadRows = () =>
  within(selectionTable())
    .getAllByRole("row")
    .slice(1)
    .map((row) => (row.querySelector('th[scope="rowgroup"]') ? BENCH_TITLE : row.textContent));
/** The bench in order, by name. */
export const benchOrder = () => {
  const rows = within(selectionTable()).getAllByRole("row");
  const plate = rows.findIndex((row) => row.querySelector('th[scope="rowgroup"]'));
  return rows.slice(plate + 1).map((row) => row.querySelector("th button")?.textContent);
};
/** The player's row in the Selection table, by his name on it. */
export const rowOf = (player: Member) => within(selectionTable()).getByRole("button", { name: player.name }).closest("tr")!;
/** His panel opened by a tap on his name in the Selection table, unless it is open already. */
export async function openPanel(player: Member) {
  const name = within(await screen.findByRole("table", { name: selectionTableLabel })).getByRole("button", { name: player.name });
  if (name.getAttribute("aria-pressed") !== "true") await userEvent.click(name);
}
/** The player picked up: the tap that opens his panel picks him up too (S12.44). */
export const pickUp = openPanel;
/** The list of formations on the pitch's plate. */
const formationsList = () => screen.getByRole<HTMLSelectElement>("combobox", { name: presetLabel });
/** The name of the formation it shows. */
export const formationShown = () => formationsList().selectedOptions[0].textContent;
/** What it offers under one of its heads, in order. */
export const formationsUnder = (head: string) => within(within(formationsList()).getByRole("group", { name: head })).getAllByRole("option").map((option) => option.textContent);
/** A formation, or a saved preset, picked from the list. */
export const pickFormation = (name: string) => userEvent.selectOptions(formationsList(), name);
/** The formation window opened from the list's All formations…. */
export const openAllFormations = () => pickFormation(allFormationsWords);
/** The same opened on its name box, from the list's Save preset…. */
export const openSavePreset = () => pickFormation(savePresetWords);
/** The formation window opened from All formations on its classic formations. */
export async function openClassicFormations() {
  await openAllFormations();
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${CLASSIC_FORMATIONS}`) }));
  return within(screen.getByRole("region", { name: WINDOW_TITLE }));
}
/** One side's team instruction picker. */
export const instructionPicker = (side: "attacking" | "defensive") => screen.getByRole<HTMLSelectElement>("combobox", { name: instructionLabel(side) });
/** A classic formation picked from the formation window. */
export async function pickClassicFormation(name: string) {
  const window = await openClassicFormations();
  await userEvent.click(window.getByRole("radio", { name }));
  await userEvent.click(window.getByRole("button", { name: applyWords }));
}
/** A player's block on the pitch: its name opens with the words it shows, his name among them, and
 *  ends with his positions and cell (`playerOnPitchLabel`). */
export const blockOf = (player: Member, cell: Cell) =>
  within(pitch()).getByRole("button", {
    name: (label) => {
      const ending = `, ${onPitchWords(player.positions, cell.area, cell.lane)}`;
      return label.endsWith(ending) && ` ${label.slice(0, -ending.length)} `.includes(` ${player.name} `);
    },
  });
/** A player's block on the pitch, wherever he stands, or null: his name among the words it shows,
 *  which come before the name's first comma (`playerOnPitchLabel`). */
export const onPitchNamed = (name: string) =>
  within(pitch()).queryByRole("button", { name: (label) => ` ${label.split(", ")[0]} `.includes(` ${name} `) });
/** The swap a lit player's name ends with, after the words his pitch block or table row shows
 *  (`swapOnPitchLabel`, `swapInTableLabel`). */
const swapOf = (label: string | null) => label?.replace(/^.*?(?=Swap )/, "") ?? null;
const SWAP = /(^|, )Swap /;
/** A lit player, on the pitch or in the Selection table, to swap the one picked up with. */
export const swapNamed = (name: string, other: string) => (label: string) => swapOf(label) === swapLabel(name, other);
/** Every player lit on the pitch for the player picked up, to swap with, by the swap his name ends
 *  with: there are no empty cells to move into (presets only; #1022). */
export const swaps = () => within(pitch()).queryAllByRole("button", { name: SWAP }).map((target) => swapOf(target.getAttribute("aria-label")));
/** Every player lit for the player picked up, on the pitch and in the Selection table. */
export const allSwaps = () => screen.queryAllByRole("button", { name: SWAP }).map((target) => swapOf(target.getAttribute("aria-label")));
/** The player picked up and swapped with a lit one, by a tap on him wherever he is lit. */
export async function swap(player: Member, other: Member) {
  await pickUp(player);
  await userEvent.click(screen.getAllByRole("button", { name: swapNamed(player.name, other.name) })[0]);
}
/** The pitch's cell, empty or not, as a drop lands on it: the pitch's cells are its only child
 *  divs, drawn attack first, left to right. */
export const cellOn = (cell: Cell) => pitch().querySelectorAll(":scope > div")[ROWS_DRAWN.indexOf(cell.area) * LANES.length + LANES.indexOf(cell.lane)];
/** Each a stand-in for a drag's data, which some browsers need to start a drag. */
const DATA_TRANSFER = { setData: () => undefined, effectAllowed: "" };
/** A player's block or row dragged and dropped on `onto`, as a manager's mouse would. */
export function drag(from: Element, onto: Element) {
  fireEvent.dragStart(from, { dataTransfer: DATA_TRANSFER });
  fireEvent.dragOver(onto, { dataTransfer: DATA_TRANSFER });
  fireEvent.drop(onto, { dataTransfer: DATA_TRANSFER });
}
export const undo = () => screen.getByRole("button", { name: undoWords }) as HTMLButtonElement;
/** Undo greyed, no move left to take back; it still takes the focus. */
export const nothingToUndo = () => undo().getAttribute("aria-disabled") === "true";
/** A starter's Role ▾ in the Selection table, which drops his role menu (`S05.45`). */
export const roleButton = (name: string) => screen.getByRole("button", { name: whoseRole(name) });
/** A Role ▾'s name ends with whose role it is, after the role it shows (`roleLabel`). */
export const whoseRole = (name: string) => (label: string) => label.endsWith(`, ${whoseRoleWords(name)}`);
/** The role a starter plays, by name, as his Role ▾ shows it; null for one with none (the bench). */
export const roleShown = (name: string) => screen.queryByRole("button", { name: whoseRole(name) })?.firstChild?.textContent ?? null;
/** A starter's open role menu, or null. */
export const roleMenu = (name: string) => screen.queryByRole("group", { name: roleMenuLabel(name) });
/** His role card, opened by More about roles in his open role menu. */
export const moreAboutRoles = (name: string) => userEvent.click(within(roleMenu(name)!).getByRole("button", { name: moreAboutRolesWords }));
/** His role card, opened by his Role ▾. */
export async function openRoleCard(name: string) {
  await userEvent.click(roleButton(name));
  await moreAboutRoles(name);
}
/** A starter's open role card. */
export const roleCard = (name: string) => screen.getByRole("region", { name: new RegExp(`^${name}\\b.*'s role$`) });
/** The roles his open card lists, by name, in its order. */
export const rolesOnCard = (name: string) =>
  within(roleCard(name))
    .getAllByRole("button")
    .filter((button) => button.hasAttribute("aria-pressed"))
    .map((button) => button.textContent);
/** `role` (its name) picked for him in the menu his Role ▾ drops. */
export async function pickRole(name: string, role: string) {
  await userEvent.click(roleButton(name));
  await userEvent.click(within(roleMenu(name)!).getByRole("button", { name: new RegExp(`^${role}\\b`), pressed: false }));
}
/** The server's refusal of a lineup starting five, in its own words: what a save answers in a
 *  refused-save test. */
export const REFUSAL = problemWords({ kind: "wrongStarterCount", starterCount: 5 }, String);
/** The line a save leaves, "Line-up saved 2.02pm", at whatever minute it landed. */
export const SAVED_LINE = new RegExp(`^Line-up saved ${TWELVE_HOUR}$`);
/** Eleven standing in the 4-4-2, each playing his cell's area, none on the bench. */
export const IN_A_442 = (() => {
  const starters = FIRST_RULES.presets.find(({ name }) => name === "4-4-2")!.cells.map((cell, index) => ({ playerCode: index + 1, ...cell }));
  const squad = starters.map(({ playerCode, area }) => member(playerCode, `Player ${playerCode}`, area === "goalkeeper" ? ["GK"] : area === "defence" ? ["CB", "FB"] : area === "attack" ? ["CAM", "ST"] : ["CM", "WM"]));
  return { tactics: openTactics({ squad, lineup: { ...SAVED.lineup, starters, bench: [] } }) };
})();

/** The tab opened on the lineup held, once its pitch is up. */
export async function openedPitch(myTeam?: MyTeamData) {
  const app = openTacticsTab(myTeam);
  await screen.findByRole("group", { name: pitchLabel });
  return app;
}

