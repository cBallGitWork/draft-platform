// What My team's Tactics tab says (#14), in one place for Craig to change in the pull request.

import { andListWords, capitalised, orListWords } from "../../../convex/shared/moments";
import type { Area, Lane } from "../../../convex/lineup/pitch";
import type { Side } from "../../../convex/lineup/instructions";
import type { AreaLimit } from "../../../convex/lineup/lineup";
import { AREA_IN_WORDS, AREA_WORDS, LANE_WORDS } from "../../../convex/lineup/pitchWords";
import { failedWords, menShortWords, menuWords, noRoleBonusWords } from "../../shared/words";
import { shownPosition, shownPositions } from "../../../convex/positions/positionTables";
import { bestRoleExplained, roleFitExplained } from "../../shared/match/words";
import { timeOfDayWords } from "../../shared/when/words";
import { gameweekShort } from "../header/words";
import { benchShort, lastGameweekLong, lastPointsLong } from "../words";
import type { MoveRefusal } from "./swaps";

export const TACTICS_TITLE = menuWords.tactics;
export { BENCH_TITLE, noRoleBonusWords } from "../../shared/words";

export const tacticsLoadingWords = "Loading your line-up…";
export { seasonOverWords, stillToDraftWords } from "../words";
/** Under it, the way on to the draft room. */
export const draftRoomLink = "Draft room";

/** The pitch's panel, named for screen readers with the formation the eleven stand in, where it is a
 *  preset or a classic formation. */
export const pitchTitle = (formation: string | null) => (formation === null ? "Pitch" : `Pitch ${formation}`);
/** A classic formation once its manager has changed a role (spec/05; Craig, 6 Nov 2026). */
export const customWords = (classicFormation: string) => `${classicFormation} (custom)`;
/** The pitch, named for screen readers, and its cells. */
export const pitchLabel = "The pitch, attack at the top";
const cellWords = (area: Area, lane: Lane) => `${AREA_WORDS[area]}, ${LANE_WORDS[lane]}`;
/** A player the one picked up can swap with, lit on the pitch and in the squad (spec/05, Moving players). */
export const swapLabel = (name: string, other: string) => `Swap ${name} with ${other}`;
/** What a lit player's stars rate: the player who would land in that slot, on his role there (#11). */
export const landingSubject = (name: string, role: string) => `${name} as ${role}`;
/** A player on the pitch, for screen readers: the words his block shows first, in its order, so a
 *  voice saying what it sees reaches him (WCAG 2.5.3; S12.14), then his positions and his cell:
 *  "11 PCH ST Haaland IPS (A), ST, in Attack, centre". */
export const playerOnPitchLabel = (shown: string, positions: readonly string[], area: Area, lane: Lane) => `${shown}, ${onPitchWords(positions, area, lane)}`;
/** Who his club meets, in full, after what his block shows (S12.113). */
export const againstClubsWords = (clubs: readonly string[]) => `against ${clubs.join(" and ")}`;
export const onPitchWords = (positions: readonly string[], area: Area, lane: Lane) => `${shownPositions(positions)}, in ${cellWords(area, lane)}`;
/** A lit player on the pitch: what his block shows, then the swap (WCAG 2.5.3; S12.14). */
export const swapOnPitchLabel = (shown: string, name: string, other: string) => `${shown}, ${swapLabel(name, other)}`;
export const emptySlotLabel = (area: Area, lane: Lane) => `Empty position: ${cellWords(area, lane)}`;

/** The desk's switch for the roles' runs on the pitch (spec/05 Runs), shown as "movement" (Glossary, run). */
export const runsWords = "Show movement";
/** Beside the switch, what movement is (Craig, 18 Nov 2026, on #2655; Glossary, run: it never changes points). */
export const runsExplained = "Arrows show where each player's role takes him. They never change points.";

/** For screen readers, what is in hand: nobody, or the player picked up. */
export const pickHintWords = "Choose a player to move or swap.";
export const movingHintWords = (name: string, positions: readonly string[]) =>
  `${name} (${shownPositions(positions)}) chosen. Pick a lit spot or the player to swap him with. Escape puts him back.`;

/** The controls on the pitch's plate. */
export const toolbarLabel = "Formation, presets and moves";
/** The list of formations (spec/05, The pitch): every one of the league's, then the manager's own. */
export const presetLabel = "Formation";
export const formationsWords = "Formations";
export const yourPresetsWords = "Your presets";
/** What the list shows while the eleven stand in none of them. */
export const pickFormationLabel = "Pick one";
/** Opens the formation window, every formation drawn and described. */
export const allFormationsWords = "All formations…";
/** The two team instruction pickers, in the Instructions panel (spec/05; Craig,
 *  6 Nov 2026, on #990: "Attacking: Play out from the back", "Defending: Keep it tight early"). */
export const SIDE_WORDS: Record<Side, string> = { attacking: "Attacking", defensive: "Defending" };
export const instructionLabel = (side: Side) => `${SIDE_WORDS[side]} instruction`;
/** The right column's box: the two instructions picked, what each rewards on a line and what it
 *  costs on the next, from its own description ("Rewards crosses; costs failed crosses."). */
export const INSTRUCTIONS_TITLE = "Instructions";
export const instructionLines = (description: string) => description.replace(/\.$/, "").split("; ").map(capitalised);
/** An instruction's points in numbers, as the scoring in force holds them (spec/05 `S05.84`): the
 *  panel's line of what it can gain, and the one of what it can cost. */
export const pointsLine = (lines: readonly string[]) => lines.join("; ");
/** The formations list's last line and the formation window's tile that both save a preset. */
export const savePresetWords = "Save preset…";
/** Fills the formation with the best eleven by stars (spec/05, Moving players; #849). */
export const quickPickWords = "Best XI";
/** What Best XI changed, said until the next move (spec/05 `S05.77`), and that it picks on stars,
 *  as the points beside it can differ (`S05.98`): "Picked on role stars. In: Saka. Out: Palmer." */
export function bestXiWords({ cameIn, droppedOut, moved }: { cameIn: readonly string[]; droppedOut: readonly string[]; moved: boolean }): string {
  const changed = inOutWords({ cameIn, droppedOut }) ?? (moved ? "Same XI, in new positions." : "No changes. This is already your best XI.");
  return `Picked on role stars. ${changed}`;
}
/** Who came into the eleven and who dropped out, as Best XI says it (`S05.77`, `S05.80`): null when
 *  nobody did. */
export function inOutWords({ cameIn, droppedOut }: { cameIn: readonly string[]; droppedOut: readonly string[] }): string | null {
  const said = (head: string, names: readonly string[]) => (names.length === 0 ? [] : [`${head}: ${names.join(", ")}.`]);
  const lines = [...said("In", cameIn), ...said("Out", droppedOut)];
  return lines.length === 0 ? null : lines.join(" ");
}

/** What happens to the line-up if the manager does nothing before the deadline (spec/05 `S05.91`). */
export const leaveItWords = (gameweek: number) => `Leave it and your XI plays ${gameweekShort(gameweek)}. Subs cover anyone missing.`;
/** Said in place of `leaveItWords` while the eleven is `short` (spec/05 `S05.99`): how many, and
 *  each empty slot nobody on the bench can play, "A man short: nobody can play DM."; the count left
 *  out where the alert over it says it already (`countSaid`), null if that leaves nothing. */
export function shortLineWords({ short, nobodyFor, countSaid }: { short: number; nobodyFor: readonly string[]; countSaid: boolean }): string | null {
  const nobody = nobodyFor.length === 0 ? null : `nobody can play ${orListWords(nobodyFor.map(shownPosition))}.`;
  if (countSaid) return nobody && capitalised(nobody);
  return nobody === null ? `${menShortWords(short)}.` : `${menShortWords(short)}: ${nobody}`;
}
/** Back one move, through every move since the tab was opened (spec/05, Moving players). */
export const undoWords = "Undo";
/** When the lineup last saved, by the server's clock (spec/05, Moving players); `forGameweek`, the
 *  next gameweek, when the deadline passed before it landed (TC-065). */
export const savedWords = (at: number, forGameweek?: number) =>
  `Line-up saved ${timeOfDayWords(at)}${forGameweek === undefined ? "" : ` for ${gameweekShort(forGameweek)}`}`;
export const saveFailedWords = failedWords("the line-up wasn't saved");
/** Said once the tab reloads a line-up another tab saved (spec/05 `S05.55`); a move this tab sent
 *  meanwhile is refused in the server's words (lineupWords.ts `changedElsewhere`). */
export const reloadedWords = "Line-up reloaded. It was changed in another tab.";
export const planSaveFailedWords = failedWords("the preset wasn't saved");
export const planDeleteFailedWords = failedWords("the preset wasn't deleted");
/** A plan loaded with roles the league no longer offers in their slot (Craig, 6 Nov 2026, #992). */
export const rolesLostWords = (name: string, lost: number) =>
  `${name}: ${lost === 1 ? "1 role is" : `${lost} roles are`} no longer allowed. ${lost === 1 ? "That player now plays his" : "Those players now play their"} best role by stars.`;
/** Why a drop was refused, said with the tab's other notes (spec/05, The pitch; Craig, 4 Nov
 *  2026): presets only, so the formation changes only by picking one. `nameOf` names a squad player. */
export function refusalWords(refusal: MoveRefusal, nameOf: (playerCode: number) => string): string {
  switch (refusal.kind) {
    case "emptyCell":
      return "You can't move a player into an empty space. Pick a formation instead.";
    case "offThePitch":
      return "To take a player out of your XI, swap him with a bench player.";
    case "goal":
      return "A keeper can only swap with another keeper.";
    case "doesNotPlay":
      return `${nameOf(refusal.playerCode)} doesn't play ${LANE_WORDS[refusal.cell.lane]} ${AREA_IN_WORDS[refusal.cell.area]}.`;
    case "areaLimits":
      return "That breaks the league's limits for defence, midfield or attack.";
  }
}

/** The Selection table beside the pitch, named for screen readers: the eleven, then the bench in order. */
export const SELECTION_TITLE = "Selection";
export const selectionTableLabel = "Your squad";
/** A lit player's name in the Selection table: the name his row shows, then the swap (WCAG 2.5.3;
 *  S12.14): "Watkins, Swap Haaland with Watkins". */
export const swapInTableLabel = (name: string, other: string) => `${other}, ${swapLabel(name, other)}`;
/** What a row's stars rate, named on them: "Suits 4 of 5" (plate.md, Marks: Stars; #2448's
 *  name for it); also the Selection table's and the role card's column head. */
export const ROLE_FIT_SUBJECT = "Suits";
export const selectionColumns = {
  position: { short: "Pos", long: "Position" },
  player: { short: "Player", long: "Player" },
  next: { short: "Next", long: "Next fixture" },
  gameweek: { short: "GW", long: lastPointsLong },
  season: { short: "Season", long: "Points this season" },
  roleFit: { short: ROLE_FIT_SUBJECT, long: roleFitExplained },
  role: { short: "Role", long: "Role" },
} as const;
/** The points column once a gameweek has begun, named by it: "GW8". */
export const gameweekPointsColumn = (gameweek: number) => ({ short: gameweekShort(gameweek), long: lastGameweekLong(gameweek) });
export { blankWeekWords } from "../words";
/** Over the bench's Role column: the role each has the most stars for at his main position. */
export const BEST_ROLE_HEAD = "Best role";
export { bestRoleExplained };
/** A bench player's place in the bench order, by his index: "S1", the first on. */
export const benchPlaceWords = (index: number) => benchShort(index + 1);
export const benchPlaceLong = (index: number) => `Substitute ${index + 1}`;
/** A starter's role picker, for screen readers (spec/05 Roles): the role it shows first (WCAG
 *  2.5.3; S12.14), "Poacher, Haaland's role". */
export const roleLabel = (name: string, role: string) => `${role}, ${whoseRoleWords(name)}`;
export const whoseRoleWords = (name: string) => `${name}'s role`;
export const emptyBenchWords = "Nobody on the bench.";

/** The selected player's panel, on top of the right-hand column (plate.md, Tables and panels). */
/** A bench player's place, after his club's code where he has one: "ARS, bench S1", "Bench S1". */
export const benchWhereWords = (afterClub: boolean, index: number) => {
  const place = `bench ${benchPlaceWords(index)}`;
  return afterClub ? `, ${place}` : capitalised(place);
};
export const closeSelectedLabel = (name: string) => `Close ${name}'s panel`;
export const rolesHead = (slot: string) => `Role, ${shownPosition(slot)} position`;
export const nowWords = "now";
export const moreAboutRolesWords = "More about roles";
/** Names a starter's role menu, dropped from his role. */
export const roleMenuLabel = (name: string) => `Roles for ${name}`;
export const playsHead = "Can play";
/** His points, in the selected player's panel on a phone and on the role card. */
export const pointsHead = "Points";
/** Marks the formation or the role in use now (the formation window, the role card). */
export const inUseWords = "In use";
export const lastShort = "Last";
export const seasonShort = "Season";
/** A bench player's buttons for the bench order (spec/05 Auto-subs), and what each says. */
export const upWords = "Up";
export const downWords = "Down";
export const upLabel = (name: string) => `Move ${name} up the bench`;
export const downLabel = (name: string) => `Move ${name} down the bench`;
export const playerCardLabel = (name: string) => `${name}'s player card`;

/** The mark after a player's name while one of his positions is at stake (#23; Craig, 6 Nov 2026),
 *  read on hover and by screen readers: "Could lose ST: his last 4 starts were elsewhere" (S06.27). */
export const flaggedMarkLabel = (position: string, startsElsewhere: number) => `Could lose ${shownPosition(position)}: his last ${startsElsewhere} starts were elsewhere`;
/** What that mark shows: "ST?". */
export const flaggedMarkWords = (position: string) => `${shownPosition(position)}?`;
export const outOfPositionMarkLabel = (position: string) => `${noRoleBonusWords}: out of position at ${shownPosition(position)}`;

/** The alert while the eleven can't stand as it is: "No keeper", "Two men short, no
 *  keeper", then each area outside the league's limits; null while there is nothing to say. */
export function standingLineWords({ short, noKeeper, areas }: { short: number; noKeeper: boolean; areas: readonly string[] }): string | null {
  const men = [...(short > 0 ? [menShortWords(short)] : []), ...(noKeeper ? ["no keeper"] : [])];
  const lines = [...(men.length > 0 ? [`${capitalised(men.join(", "))}${areas.length > 0 ? "." : ""}`] : []), ...areas];
  return lines.length === 0 ? null : lines.join(" ");
}
/** A line for each area whose starters a lowered or raised league limit leaves outside it, to fix
 *  before the deadline (S03.11; Craig, 2 Dec 2026, on #2788). */
export const areaLimitLineWords = (area: Area, starting: number, { minimum, maximum }: AreaLimit) =>
  starting > maximum ? `${AREA_WORDS[area]}: ${starting} starting. The league allows at most ${maximum}.` : `${AREA_WORDS[area]}: ${starting} starting. The league needs at least ${minimum}.`;

/** Who joined the squad since the lineup was saved. */
export const joinedBenchWords = (names: readonly string[]) => `${andListWords(names)} joined your squad and sit${names.length === 1 ? "s" : ""} at the end of the bench.`;
