import { useId, useState } from "react";
import { statHolding, type OwnStat } from "../../convex/scoring/ownStats";
import { ownStatParts } from "../../convex/scoring/patchChanges";
import { STAT_CATALOGUE } from "../../convex/scoring/statCatalogueList";
import { NumberBox } from "../rules/NumberBox";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { CloseButton, Panel, Problem } from "../ui/Panel";
import { StatOptions } from "../ui/StatBox";
import type { OwnStatMade } from "./editing";
import {
  addPartWords,
  countsWords,
  discardStatWords,
  makeOwnStatWords,
  makeWords,
  ownStatNameLabel,
  ownStatProblemWords,
  ownStatShortCodeLabel,
  partStatLabel,
  partWeightLabel,
  partColumns,
  removePartLabel,
  takenWords,
} from "./words";

/** The catalogue by name, which an own stat's parts are chosen from (spec/14, Own stats). */
const CATALOGUE_BY_NAME = STAT_CATALOGUE.toSorted((one, other) => one.name.localeCompare(other.name));
/** A part just added: the first stat by name, counted once. */
const newPart = () => ({ stat: CATALOGUE_BY_NAME[0].stat, weight: 1 });

/** Why an own stat as typed can't be made yet, or null: what the server would refuse as no reason
 *  the admin can act on (a weight left without a number), or refuse anyway (no name). */
function ownStatProblem(made: OwnStatMade): string | null {
  if (made.name.trim() === "") return ownStatProblemWords.name;
  if (made.shortCode.trim() === "") return ownStatProblemWords.shortCode;
  if (made.parts.length === 0) return ownStatProblemWords.parts;
  if (made.parts.some((part) => !Number.isFinite(part.weight))) return ownStatProblemWords.weight;
  return null;
}

/** "Make a stat of your own" (spec/14, Own stats; docs/design/approved/admin-scoring): a name, a
 *  short code, and catalogue stats each with a weight, negative ones too, with what it counts in
 *  words. A name or short code another stat has is refused beside its box as it is typed, as saving
 *  would. `onMake` hands up the stat once it is sound to make. */
export function OwnStatMaker({ ownStats, onMake, onDiscard }: { ownStats?: readonly OwnStat[]; onMake: (made: OwnStatMade) => void; onDiscard: () => void }) {
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [parts, setParts] = useState([newPart()]);
  const [problem, setProblem] = useState<string | null>(null);
  const nameTaken = statHolding("name", name, ownStats) === undefined ? null : takenWords.name();
  const codeHolder = statHolding("shortCode", shortCode, ownStats);
  const codeTaken = codeHolder === undefined ? null : takenWords.shortCode(shortCode.trim(), codeHolder);

  function make() {
    const made = { name: name.trim(), shortCode: shortCode.trim(), parts };
    const reason = ownStatProblem(made);
    setProblem(reason);
    if (reason === null && nameTaken === null && codeTaken === null) onMake(made);
  }
  const setPart = (index: number, changed: { stat: string; weight: number }) => setParts(parts.map((each, at) => (at === index ? changed : each)));

  return (
    <Panel title={makeOwnStatWords} className="min-w-0 grow">
      <div className="flex flex-col gap-2 p-3">
        <TextField label={ownStatNameLabel} value={name} onChange={setName} refusal={nameTaken} />
        <TextField short label={ownStatShortCodeLabel} value={shortCode} onChange={setShortCode} refusal={codeTaken} />
        <table className="w-full max-w-xl border-collapse">
          <ColumnHeads columns={partColumns} classOf={partCell} unseen={["remove"]} />
          <tbody>
            {parts.map((part, index) => (
              <tr key={index} className="h-row border-b border-panel-rule">
                <td className={partCell("stat")}>
                  <select
                    aria-label={partStatLabel(index + 1)}
                    value={part.stat}
                    onChange={(event) => setPart(index, { ...part, stat: event.target.value })}
                    className="text-box w-full min-w-0 lg:min-h-bar-control lg:py-0"
                  >
                    <StatOptions stats={CATALOGUE_BY_NAME} />
                  </select>
                </td>
                <td className={partCell("weight")}>
                  <NumberBox dense label={partWeightLabel(index + 1)} value={part.weight} onChange={(weight) => setPart(index, { ...part, weight })} />
                </td>
                <td className={partCell("remove")}>
                  <CloseButton label={removePartLabel(index + 1)} close={() => setParts(parts.filter((_, at) => at !== index))} className="lg:min-h-bar-control" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" onClick={() => setParts([...parts, newPart()])} className="link-look min-h-tap self-start font-semibold lg:min-h-bar-control">
          {addPartWords}
        </button>
        {parts.length > 0 && parts.every((part) => Number.isFinite(part.weight)) && (
          <p>
            <span className="text-soft">{countsWords}</span> <span className="text-derived">{ownStatParts(parts)}</span>
          </p>
        )}
      </div>
      <Problem problem={problem} />
      <div className="flex justify-end gap-2 border-t border-panel-rule px-3 py-2">
        <button type="button" onClick={onDiscard} className="secondary-action">
          {discardStatWords}
        </button>
        <button type="button" onClick={make} className="action">
          {makeWords}
        </button>
      </div>
    </Panel>
  );
}

const partCell = (column: keyof typeof partColumns) => cellClassOf(column === "stat");

/** A labelled box of words, with why what is typed is refused beside it. */
function TextField({ label, short = false, value, onChange, refusal }: { label: string; short?: boolean; value: string; onChange: (value: string) => void; refusal: string | null }) {
  const id = useId();
  const refusalId = useId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="w-24 text-soft">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={refusal !== null || undefined}
        aria-describedby={refusal === null ? undefined : refusalId}
        className={`text-box min-w-0 ${short ? "w-24" : "w-72"}`}
      />
      <span id={refusalId} role="status" className="text-event">
        {refusal}
      </span>
    </div>
  );
}
