import { Panel, PANEL_LIST_ROW } from "../../../ui/Panel";
import { SIDES, type Instruction, type InstructionPair } from "../../../../convex/lineup/instructions";
import { INSTRUCTIONS_TITLE, instructionLines, SIDE_WORDS } from "../words";

/** The two team instructions picked, one a side, down the Tactics tab's right (spec/05, Team
 *  instructions; #990): what each rewards, and under it what it costs. What else the formation
 *  offers is in the toolbar's two menus (Craig, 23 Dec 2026: "a sea of info"). */
export function InstructionsWidget({ instructions, picked }: { instructions: readonly Instruction[]; picked: InstructionPair }) {
  return (
    <Panel title={INSTRUCTIONS_TITLE}>
      {SIDES.map((side) => {
        const instruction = instructions.find(({ key }) => key === picked[side]);
        return (
          instruction !== undefined && (
            <section key={side} aria-label={SIDE_WORDS[side]} className={PANEL_LIST_ROW}>
              <h3 className="text-lead font-bold">
                {instruction.name} <span className="text-data font-normal text-soft">{SIDE_WORDS[side]}</span>
              </h3>
              {instructionLines(instruction.description).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </section>
          )
        );
      })}
    </Panel>
  );
}
