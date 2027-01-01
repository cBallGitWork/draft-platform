import { Panel, PANEL_LIST_ROW } from "../../../ui/Panel";
import { offeredOn, SIDES, type Instruction, type InstructionPair, type Side } from "../../../../convex/lineup/instructions";
import type { Cell } from "../../../../convex/lineup/pitch";
import type { OpenTactics } from "../seam";
import { INSTRUCTIONS_TITLE, instructionLabel, instructionLines, pointsLine, SIDE_WORDS } from "../words";

/** The two team instructions, one a side, down the Tactics tab's right (spec/05, Team instructions;
 *  #990): the list each is picked from (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge
 *  it"), what the one picked rewards, and under it what it costs, then the same in points as
 *  the scoring in force holds them (`S05.84`). `cells` are where the eleven stand, which decides
 *  what is offered. */
export function InstructionsWidget({
  instructions,
  cells,
  picked,
  onPick,
  points,
}: {
  instructions: readonly Instruction[];
  cells: readonly Cell[];
  picked: InstructionPair;
  onPick: (side: Side, key: string) => void;
  points: OpenTactics["instructionPoints"];
}) {
  return (
    <Panel title={INSTRUCTIONS_TITLE}>
      {SIDES.map((side) => {
        const instruction = instructions.find(({ key }) => key === picked[side]);
        const scored = points.find((each) => each.instruction === picked[side]);
        return (
          <section key={side} aria-label={SIDE_WORDS[side]} className={PANEL_LIST_ROW}>
            <InstructionPicker side={side} offered={offeredOn(side, cells, instructions)} picked={picked[side]} onPick={onPick} />
            {instruction !== undefined && instructionLines(instruction.description).map((line) => <p key={line}>{line}</p>)}
            {scored !== undefined &&
              [scored.gains, scored.costs].map(
                (lines) =>
                  lines.length > 0 && (
                    <p key={pointsLine(lines)} className="text-data text-figure">
                      {pointsLine(lines)}
                    </p>
                  ),
              )}
          </section>
        );
      })}
    </Panel>
  );
}

/** One side's team instruction: only what the formation offers (spec/05, Team instructions; Craig,
 *  6 Nov 2026, on #990), each by its name alone, as the points of the one picked are under it (`S05.93`). */
function InstructionPicker({ side, offered, picked, onPick }: { side: Side; offered: readonly Instruction[]; picked: string; onPick: (side: Side, key: string) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-soft">{SIDE_WORDS[side]}</span>
      <select aria-label={instructionLabel(side)} value={picked} onChange={(event) => onPick(side, event.target.value)} className="text-box min-w-0 grow font-semibold">
        {offered.map(({ key, name }) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
