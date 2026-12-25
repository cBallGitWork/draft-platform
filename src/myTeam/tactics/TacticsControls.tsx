import { Choice } from "../../ui/Choice";
import { NextGlyph } from "../../ui/MoreLink";
import { Problem, Status } from "../../ui/Panel";
import { TickBox } from "../../ui/TickBox";
import { useTermHover } from "../../ui/GuideTerm";
import { TERM_ENTRIES } from "../../guide/paths";
import type { OpenTactics } from "./seam";
import {
  allFormationsWords,
  presetLabel,
  presetsWords,
  quickPickWords,
  runsExplained,
  runsWords,
  savePresetWords,
  SIDE_WORDS,
  instructionLabel,
  instructionOption,
  toolbarLabel,
  undoWords,
} from "./words";
import { offeredOn, SIDES, type Instruction, type InstructionPair, type Side } from "../../../convex/lineup/instructions";
import type { Cell } from "../../../convex/lineup/pitch";

// The Tactics tab's controls (#14; spec/05; the approved Tactics picture): the toolbar over the
// pitch and the table, with the Formation keys, All formations, the attacking and defensive
// instruction, Presets, Undo and Best XI (Quick Pick), and what the last save and formation change said; and
// the desk's switch for the roles' runs. The lineup they change is kept in ./useLineupEdits.ts,
// called from ./LineupEditor.tsx.

/** How many of the league's presets the Formation keys show, in its order: the rest are in the
 *  formation window (the approved picture draws five). */
export const FORMATION_KEYS = 5;

/** The keys' radio group's name. */
const FORMATION_KEYS_NAME = "formation";
/** The saved plans' keys' radio group's name: none is pressed in, as loading one is a move. */
const PLAN_KEYS_NAME = "plan";

/** The presets the Formation keys show: the league's first, and the one in use where it is not one
 *  of them, so the shape the eleven stand in is always pressed in. */
export function keyedPresets(presets: OpenTactics["presets"], inUse: string | null): string[] {
  const first = presets.slice(0, FORMATION_KEYS).map(({ name }) => name);
  return inUse === null || first.includes(inUse) ? first : [...first, inUse];
}

/** A toolbar button on the desk: a little closer in, so a refusal has room beside them. */
const TOOLBAR_BUTTON = "secondary-action lg:px-3 lg:text-data";

/** An alert strip in the toolbar's row. */
const ALERT_IN_ROW = "alert-strip flex items-center py-1";

/** What the toolbar's row says of the eleven, one at a time, a refusal first, until the next move;
 *  drawn over the row's padding, so three lines are no taller than the buttons. The live region
 *  stays while empty, taking no room (ui/Panel.tsx's Status). */
export function ToolbarAlert({ problem, standing }: { problem: string | null; standing: string | null }) {
  return (
    <span className={problem === null && standing === null ? "sr-only" : "-my-1.5 flex min-w-0 grow basis-40 leading-4"}>
      <Status words={standing} className={problem === null ? `${ALERT_IN_ROW} font-semibold` : "sr-only"} />
      <Problem problem={problem} className={ALERT_IN_ROW} />
    </span>
  );
}

/** Undo, back through every move since the tab was opened: never disabled, which would drop the
 *  focus of whoever undid the last move by keyboard. */
export function UndoButton({ canUndo, onUndo }: { canUndo: boolean; onUndo(): void }) {
  return (
    <button type="button" aria-disabled={!canUndo} onClick={onUndo} className={canUndo ? TOOLBAR_BUTTON : "action-idle lg:px-3 lg:text-data"}>
      {undoWords}
    </button>
  );
}

/** The toolbar, with the line the last save left under it. A refused swap or save says why in the
 *  row itself, so nothing below it moves (the approved Tactics pictures), and so does what stops
 *  the eleven standing as they are (`standing`: "No keeper"), for as long as it does. */
export function TacticsToolbar({
  presets,
  inUse,
  onPreset,
  windowOpen,
  onAllFormations,
  plans,
  onPlan,
  onSavePreset,
  canUndo,
  onUndo,
  onQuickPick,
  note,
  problem,
  standing,
  cells,
  instructions,
  picked,
  points,
  onInstruction,
}: {
  presets: OpenTactics["presets"];
  inUse: string | null;
  onPreset: (name: string) => void;
  /** Where the eleven stand: the shape that decides which instructions are offered. */
  cells: readonly Cell[];
  instructions: readonly Instruction[];
  picked: InstructionPair;
  /** Each instruction's points in numbers, so a menu shows them before one is picked (spec/05
   *  `S05.84`). */
  points: OpenTactics["instructionPoints"];
  onInstruction: (side: Side, key: string) => void;
  /** What the last move did, who came in and who dropped out first, in words (./useLineupEdits.ts). */
  note: string | null;
  windowOpen: boolean;
  onAllFormations: () => void;
  /** The manager's saved plans he can load now, by name. */
  plans: readonly string[];
  onPlan: (name: string) => void;
  onSavePreset: () => void;
  canUndo: boolean;
  onUndo: () => void;
  /** Fills the formation with the best eleven by stars (spec/05, Moving players). */
  onQuickPick: () => void;
  problem: string | null;
  /** What stops the eleven on the pitch standing, in words; null while nothing does. */
  standing: string | null;
}) {
  const keyed = keyedPresets(presets, inUse);
  // A button, so the Best XI Guide entry is its hover alone (#3196).
  const quickPickHover = useTermHover(TERM_ENTRIES.bestXi);
  return (
    <div className="bg-panel">
      <div role="toolbar" aria-label={toolbarLabel} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <Choice label={presetLabel} name={FORMATION_KEYS_NAME} options={keyed} words={(name) => name} chosen={inUse} onChoose={onPreset} />
        <button type="button" aria-expanded={windowOpen} onClick={onAllFormations} className={`${TOOLBAR_BUTTON} gap-1`}>
          {allFormationsWords}
          <NextGlyph />
        </button>
        {SIDES.map((side) => (
          <InstructionPicker key={side} side={side} offered={offeredOn(side, cells, instructions)} picked={picked[side]} points={points} onPick={onInstruction} />
        ))}
        <span className="flex max-w-full flex-wrap items-center gap-3">
          {plans.length > 0 && <Choice label={presetsWords} name={PLAN_KEYS_NAME} options={plans} words={(name) => name} chosen={null} onChoose={onPlan} />}
          <button type="button" onClick={onSavePreset} className={TOOLBAR_BUTTON}>
            {savePresetWords}
          </button>
        </span>
        <ToolbarAlert problem={problem} standing={standing} />
        <span className="ml-auto flex gap-2">
          <UndoButton canUndo={canUndo} onUndo={onUndo} />
          <button type="button" onClick={onQuickPick} title={quickPickHover} className={TOOLBAR_BUTTON}>
            {quickPickWords}
          </button>
        </span>
      </div>
      <MoveNote words={note} />
    </div>
  );
}

/** What the last move did, under the toolbar in either game mode: its row is kept while there is
 *  nothing to say, so the pitch and the table never move under the manager's next tap. */
export const MoveNote = ({ words }: { words: string | null }) => (
  <div className="min-h-row px-3 pb-2">
    <Status words={words} className="" />
  </div>
);

/** One side's team instruction: only what the formation offers (spec/05, Team instructions; Craig,
 *  6 Nov 2026, on #990), each with its points in numbers (`S05.84`). The box is held to about a
 *  name's width, so the toolbar stays one row: the picked one's points run under its edge, the
 *  open list shows them whole, and the Instructions panel the picked one's. */
function InstructionPicker({
  side,
  offered,
  picked,
  points,
  onPick,
}: {
  side: Side;
  offered: readonly Instruction[];
  picked: string;
  points: OpenTactics["instructionPoints"];
  onPick(side: Side, key: string): void;
}) {
  return (
    <label className="flex max-w-full items-center gap-3">
      <span className="text-soft">{SIDE_WORDS[side]}</span>
      <select aria-label={instructionLabel(side)} value={picked} onChange={(event) => onPick(side, event.target.value)} className="text-box max-w-52 lg:text-data">
        {offered.map(({ key, name }) => (
          <option key={key} value={key}>
            {instructionOption(
              name,
              points.find((each) => each.instruction === key),
            )}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The desk's switch for the roles' runs, what movement is on its hover; a phone shows just the
 *  tapped player's run (spec/05 Runs). */
export function RunsSwitch({ shown, onChange }: { shown: boolean; onChange: (shown: boolean) => void }) {
  // A switch, so the Movement Guide entry is its hover alone (#3196).
  const hover = useTermHover(TERM_ENTRIES.movement, runsExplained);
  return (
    <div title={hover} className="-my-1 self-center max-lg:hidden">
      <TickBox inTableRow checked={shown} onChange={onChange}>
        {runsWords}
      </TickBox>
    </div>
  );
}
