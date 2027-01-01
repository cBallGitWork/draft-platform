import { Problem, Status } from "../../ui/Panel";
import { TickBox } from "../../ui/TickBox";
import { useTermHover } from "../../ui/GuideTerm";
import { TERM_ENTRIES } from "../../guide/paths";
import type { OpenTactics } from "./seam";
import {
  allFormationsWords,
  formationsWords,
  pickFormationLabel,
  presetLabel,
  yourPresetsWords,
  quickPickWords,
  runsExplained,
  runsWords,
  savePresetWords,
  toolbarLabel,
  undoWords,
} from "./words";

// The Tactics tab's controls (#14; spec/05), on the pitch's own plate (Craig, 1 Jan 2027: "Yes, build
// the fewer rows and merge it"): the formations list, Undo, Best XI (Quick Pick) and the desk's
// switch for the roles' runs; and, in classic mode's strip, what stops the eleven standing. The lineup
// they change is kept in ./useLineupEdits.ts, called from ./LineupEditor.tsx. The team instructions'
// two lists are in ./widgets/InstructionsWidget.tsx.

/** A button on the pitch's plate: closer in on the desk, where its height is the plate's. */
const PLATE_BUTTON = "secondary-action lg:px-3 lg:text-data";
const PLATE_BUTTON_IDLE = "action-idle lg:px-3 lg:text-data";

/** An alert strip in a row of controls. */
const ALERT_IN_ROW = "alert-strip flex items-center py-1";

/** What classic mode's strip says of the eleven, one at a time, a refusal first, until the next move;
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
    <button type="button" aria-disabled={!canUndo} onClick={onUndo} className={canUndo ? PLATE_BUTTON : PLATE_BUTTON_IDLE}>
      {undoWords}
    </button>
  );
}

/** The pitch's plate (Craig, 1 Jan 2027): the formations list, Undo, Best XI and Show movement. */
export function PitchControls({
  formations,
  canUndo,
  onUndo,
  onQuickPick,
  runsShown,
  onRunsShown,
}: {
  formations: FormationsListProps;
  canUndo: boolean;
  onUndo: () => void;
  /** Fills the formation with the best eleven by stars (spec/05, Moving players). */
  onQuickPick: () => void;
  runsShown: boolean;
  onRunsShown: (shown: boolean) => void;
}) {
  // A button, so the Best XI Guide entry is its hover alone (#3196).
  const quickPickHover = useTermHover(TERM_ENTRIES.bestXi);
  return (
    <div role="toolbar" aria-label={toolbarLabel} className="flex min-w-0 grow items-center gap-2 desk-controls-bar-control">
      <FormationsList {...formations} />
      <UndoButton canUndo={canUndo} onUndo={onUndo} />
      <button type="button" onClick={onQuickPick} title={quickPickHover} className={PLATE_BUTTON}>
        {quickPickWords}
      </button>
      <span className="ml-auto shrink-0">
        <RunsSwitch shown={runsShown} onChange={onRunsShown} />
      </span>
    </div>
  );
}

/** What a choice in the formations list does: picks a preset or loads a saved plan, by name, or
 *  opens the formation window, at the formations or at saving a preset. */
type FormationChoice = { kind: "preset" | "plan"; name: string } | { kind: "all" | "save" };
const choiceValue = (choice: FormationChoice) => JSON.stringify(choice);

type FormationsListProps = {
  presets: OpenTactics["presets"];
  /** The preset the eleven stand in, by name; null on a classic formation, or in none. */
  inUse: string | null;
  /** What the list shows while no preset is in use: a classic formation's name, null for none. */
  otherInUse: string | null;
  onPreset: (name: string) => void;
  /** The manager's saved plans he can load now, by name. */
  plans: readonly string[];
  onPlan: (name: string) => void;
  onAllFormations: () => void;
  onSavePreset: () => void;
};

/** The formation in use, over the browser's own list of every one of the league's, the manager's
 *  saved plans, All formations… and Save preset…. Loading a plan is a move, so the list goes back to
 *  the formation it stands in. */
function FormationsList({ presets, inUse, otherInUse, onPreset, plans, onPlan, onAllFormations, onSavePreset }: FormationsListProps) {
  const choose = (choice: FormationChoice) => {
    if (choice.kind === "preset") onPreset(choice.name);
    else if (choice.kind === "plan") onPlan(choice.name);
    else if (choice.kind === "all") onAllFormations();
    else onSavePreset();
  };
  return (
    <select
      aria-label={presetLabel}
      value={inUse === null ? "" : choiceValue({ kind: "preset", name: inUse })}
      onChange={(event) => choose(JSON.parse(event.target.value) as FormationChoice)}
      className="text-box max-w-36 min-w-0 font-semibold"
    >
      {inUse === null && (
        <option value="" disabled>
          {otherInUse ?? pickFormationLabel}
        </option>
      )}
      <optgroup label={formationsWords}>
        {presets.map(({ name }) => (
          <option key={name} value={choiceValue({ kind: "preset", name })}>
            {name}
          </option>
        ))}
        <option value={choiceValue({ kind: "all" })}>{allFormationsWords}</option>
      </optgroup>
      <optgroup label={yourPresetsWords}>
        {plans.map((name) => (
          <option key={name} value={choiceValue({ kind: "plan", name })}>
            {name}
          </option>
        ))}
        <option value={choiceValue({ kind: "save" })}>{savePresetWords}</option>
      </optgroup>
    </select>
  );
}

/** The desk's switch for the roles' runs, what movement is on its hover; a phone shows just the
 *  tapped player's run (spec/05 Runs). */
export function RunsSwitch({ shown, onChange }: { shown: boolean; onChange: (shown: boolean) => void }) {
  // A switch, so the Movement Guide entry is its hover alone (#3196).
  const hover = useTermHover(TERM_ENTRIES.movement, runsExplained);
  return (
    <div title={hover} className="max-lg:hidden">
      <TickBox inTableRow checked={shown} onChange={onChange}>
        {runsWords}
      </TickBox>
    </div>
  );
}
