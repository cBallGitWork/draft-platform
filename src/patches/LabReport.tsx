import type { ReactNode } from "react";
import type { LabInstruction, LabReport, LabRole } from "../../convex/balanceLab/labReportShape";
import { instructionName } from "../../convex/lineup/instructions";
import { SLOT_POSITIONS } from "../../convex/lineup/pitch";
import { roleName } from "../../convex/lineup/roles";
import { categoryName } from "../../convex/scoring/categories";
import { signedWords } from "../../convex/shared/numberWords";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { thousandsWords } from "../shared/words";
import {
  instructionColumns,
  instructionsUntestedHint,
  labColumns,
  labSummaryWords,
  noRolesWords,
  noStartsWords,
  noPositionWords,
  noTeamInstructionsWords,
  noXisWords,
  notTestedWords,
  notTestedYetWords,
  offTargetWords,
  pastDayWords,
  xisTestedWords,
} from "./words";

// The rule balance lab's report (spec/14, The rule balance lab; #843): on the draft patch once the
// admin runs it, and in an announced patch's notes, the admin's alone (S14.32). Each role the set scores, slot by slot, its
// average a start against its slot's target, flagged off it, or "not tested", naming the stats the
// past seasons lack. Then each team instruction the set scores, its average for a whole XI over the
// clubs' real XIs (S14.9; #1541), or "not tested", naming any stat they lack.

type LabColumn = keyof typeof labColumns;
const LEFT_COLUMNS: readonly LabColumn[] = ["slot", "role", "check"];
const cellClasses = (column: LabColumn) => cellClassOf(LEFT_COLUMNS.includes(column));
const instructionCellClasses = (column: keyof typeof instructionColumns) => cellClassOf(column === "instruction");
const ROW = "h-row border-t border-panel-rule";
/** The report's tables, side by side where there is room for them. */
const LIST = "min-w-0 grow basis-lab-list";

/** "Not tested", naming the stats the past seasons lack. */
const notTestedOn = (missing: readonly string[]) => notTestedWords(missing.map((stat) => categoryName(stat)));

/** The report: what it ran on, with `action` beside it, then the roles, the team instructions and
 *  the past starters with no position, each its own table (docs/design/approved/admin-scoring). */
export function LabReportView({ report, action }: { report: LabReport; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-soft">{labSummaryWords(report.seasons, report.starts, report.startsSkipped)}</p>
        {action}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 grow-2 basis-lab-roles">{report.roles.length === 0 ? <PanelNote>{noRolesWords}</PanelNote> : <LabRoles roles={report.roles} />}</div>
        {report.instructions !== undefined && <LabInstructions instructions={report.instructions} xis={report.xis} xisShort={report.xisShort} />}
        {report.noPosition !== undefined && <NoPosition {...report.noPosition} />}
      </div>
    </div>
  );
}

function LabRoles({ roles }: { roles: readonly LabRole[] }) {
  return (
    <table className="w-full border-collapse">
      <ColumnHeads columns={labColumns} classOf={cellClasses} unseen={["check"]} />
      <tbody>
        {roles.map((role) => (
          <LabRow key={`${role.slot}-${role.role}`} role={role} />
        ))}
      </tbody>
    </table>
  );
}

function LabRow({ role }: { role: LabRole }) {
  const slot = SLOT_POSITIONS.find((position) => position === role.slot);
  const tested = "missing" in role ? null : role;
  return (
    <tr className={ROW}>
      <td className={cellClasses("slot")}>{slot === undefined ? role.slot : <PositionChip label={slot} />}</td>
      <th scope="row" className={`${cellClasses("role")} font-semibold`}>
        {roleName(role.role)}
      </th>
      <td className={cellClasses("target")}>{signedWords(role.target)}</td>
      <td className={`${cellClasses("average")} ${tested?.average === null ? "text-muted" : "text-derived"}`}>{tested && (tested.average === null ? noStartsWords : signedWords(tested.average))}</td>
      <td className={`${cellClasses("starts")} text-soft`}>{tested && thousandsWords(tested.starts)}</td>
      <td className={cellClasses("check")}>
        {"missing" in role ? <span className="text-muted">{notTestedOn(role.missing)}</span> : role.offTarget && <span className="font-semibold text-event">{offTargetWords}</span>}
      </td>
    </tr>
  );
}

/** Each team instruction the set scores: its average for a whole XI over the clubs' real XIs it was
 *  tested on (S14.9), or "not tested", naming any stat the past seasons lack (S14.13). A report kept
 *  before #1541 holds no list, and LabReportView shows none for it; one kept before its averages
 *  holds no XI count, and each of its instructions is "not tested". */
function LabInstructions({ instructions, xis, xisShort }: { instructions: readonly LabInstruction[]; xis?: number; xisShort?: number }) {
  if (instructions.length === 0) {
    return (
      <div className={LIST}>
        <PanelNote>{noTeamInstructionsWords}</PanelNote>
      </div>
    );
  }
  return (
    <div className={LIST}>
      <table className="w-full border-collapse">
        <ColumnHeads columns={instructionColumns} classOf={instructionCellClasses} />
        <tbody>
          {instructions.map((each) => (
            <tr key={each.instruction} className={ROW}>
              <th scope="row" className={`${instructionCellClasses("instruction")} font-semibold`}>
                {instructionName(each.instruction)}
              </th>
              {"missing" in each ? (
                <td colSpan={2} className={`${instructionCellClasses("average")} text-muted`}>
                  {each.missing.length > 0 ? notTestedOn(each.missing) : notTestedYetWords}
                </td>
              ) : (
                <>
                  <td className={`${instructionCellClasses("average")} ${each.average === null ? "text-muted" : "text-derived"}`}>{each.average === null ? noXisWords : signedWords(each.average)}</td>
                  <td className={`${instructionCellClasses("xis")} text-soft`}>{thousandsWords(each.xis)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-2 pt-1 text-muted">{xis === undefined ? instructionsUntestedHint : xisTestedWords(xis, xisShort ?? 0)}</p>
    </div>
  );
}

/** Past starters whose match gives no position (S14.25): how many, and the first ones by name, club,
 *  which an older report may not hold, and match day. */
function NoPosition({ count, first }: NonNullable<LabReport["noPosition"]>) {
  return (
    <div className={LIST}>
      <table className="w-full border-collapse">
        <thead className="bg-head text-ground">
          <tr>
            <th colSpan={NO_POSITION_COLUMNS} scope="colgroup" className={cellClassOf(true)}>
              {noPositionWords(count, first.length)}
            </th>
          </tr>
        </thead>
        <tbody>
          {first.map(({ name, club, kickoff }) => (
            <tr key={`${name}-${kickoff}`} className={ROW}>
              <th scope="row" className={`${cellClassOf(true)} font-semibold`}>
                {name}
              </th>
              <td className={`${cellClassOf(true)} text-soft`}>{club}</td>
              <td className={`${cellClassOf(false)} text-soft`}>{pastDayWords(kickoff)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/** Name, club and match day. */
const NO_POSITION_COLUMNS = 3;
