import { useState } from "react";
import { STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { GOALS, OWN_GOALS } from "../../../convex/stats/matchRecords";
import { WORKED_OUT } from "../../../convex/football/feed/sportmonksPlayerStats";
import { useChange } from "../../shared/useChange";
import { cellClassOf, ColumnHeads } from "../../ui/ColumnHeads";
import { OFFERED_STATS } from "../../shared/offeredStats";
import { Loading, Panel, Problem } from "../../ui/Panel";
import type { AdminSeam, PlayerMatchStats } from "../seam";
import { loadingWords } from "../words";
import { figureInk } from "./figureInk";
import { anotherStatWords, figureOrNone, saveStatsWords, statColumns, takeLabel, takeWords, yoursLabel } from "./words";

// The picked man's stats beside his match (#3881, part of #2194; spec/07 S07.13, S07.16, S07.17,
// S07.19; docs/design/approved/admin-matches/1440.png and 1440-newer.png): full time's worked-out
// figures in cyan, Sportmonks' in yellow, and his own in lilac, typed over either and standing until
// he empties the box or takes Sportmonks' figure. Once the match locks the panel only shows.

type Row = PlayerMatchStats["stats"][number];

/** The stats a goal sets, never boxes here: they are set on the goal (#2335). */
const SET_ON_THE_GOAL = new Set<string>([GOALS, OWN_GOALS, WORKED_OUT.winningGoal]);
const STAT_NAMES = new Map(STAT_CATALOGUE.map(({ stat, name }) => [stat, name]));
const CHOOSABLE = OFFERED_STATS.filter(({ stat }) => !SET_ON_THE_GOAL.has(stat)).toSorted((one, other) => one.name.localeCompare(other.name));
const nameOf = (stat: string) => STAT_NAMES.get(stat) ?? stat;
const textOf = (figure: number | null) => (figure === null ? "" : String(figure));

const classOf = (column: "stat" | "figure" | "take" | "yours") => cellClassOf(column === "stat");

export function PlayerStatsPanel({ seam, fixtureCode, playerCode, name, club }: { seam: AdminSeam; fixtureCode: number; playerCode: number; name: string; club: string }) {
  const figures = seam.usePlayerMatchStats(fixtureCode, playerCode);
  return (
    <Panel title={name} aside={<span className="text-soft">{club}</span>}>
      {figures === undefined ? <Loading className="p-3">{loadingWords}</Loading> : <Stats seam={seam} fixtureCode={fixtureCode} playerCode={playerCode} name={name} figures={figures} />}
    </Panel>
  );
}

function Stats({ seam, fixtureCode, playerCode, name, figures }: { seam: AdminSeam; fixtureCode: number; playerCode: number; name: string; figures: PlayerMatchStats }) {
  const change = useChange();
  /** What he has typed, by stat, and the stats he added a row for. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<readonly string[]>([]);
  const held = figures.stats.filter(({ stat }) => !SET_ON_THE_GOAL.has(stat));
  const rows: Row[] = [...held, ...added.filter((stat) => !held.some((row) => row.stat === stat)).map((stat) => ({ stat, sportmonks: null, workedOut: null, yours: null, newer: false }))];
  const changed = rows.filter((row) => row.stat in typed && typed[row.stat].trim() !== textOf(row.yours));
  const columns = statColumns(rows.some(({ workedOut }) => workedOut !== null));
  const editable = !figures.locked;

  /** Each changed figure set, or cleared where he emptied its box; the first refused stops the rest. */
  async function save() {
    for (const { stat } of changed) {
      const text = typed[stat].trim();
      const refused = text === "" ? await seam.clearMatchStat(fixtureCode, playerCode, stat) : await seam.setMatchStat(fixtureCode, playerCode, stat, Number(text));
      if (refused !== null) return refused;
    }
    return null;
  }
  async function saveAll() {
    if (await change.run(save)) {
      setTyped({});
      setAdded([]);
    }
  }
  /** Sportmonks' figure taken in one press: his is cleared (S07.17). */
  function take(stat: string) {
    void change.run(() => seam.clearMatchStat(fixtureCode, playerCode, stat)).then((made) => {
      if (made) setTyped(({ [stat]: _taken, ...rest }) => rest);
    });
  }

  return (
    <>
      <table aria-label={name} className="w-full border-collapse">
        <ColumnHeads columns={columns} classOf={classOf} unseen={["take"]} />
        <tbody>
          {rows.map((row) => {
            const figure = row.workedOut ?? row.sportmonks;
            const ink = figureInk(figure, row.workedOut !== null ? "workedOut" : "sportmonks");
            return (
              <tr key={row.stat} className="h-row border-t border-panel-rule">
                <th scope="row" className={`${classOf("stat")} font-semibold`}>
                  {nameOf(row.stat)}
                </th>
                <td className={`${classOf("figure")} ${ink}`}>{figureOrNone(figure)}</td>
                <td className={classOf("take")}>
                  {editable && row.newer && row.sportmonks !== null && (
                    <button type="button" disabled={change.busy} aria-label={takeLabel(row.sportmonks, nameOf(row.stat))} onClick={() => take(row.stat)} className="secondary-action lg:min-h-bar-control">
                      {takeWords(row.sportmonks)}
                    </button>
                  )}
                </td>
                <td className={`${classOf("yours")} text-overridden`}>
                  {editable ? (
                    <input
                      type="number"
                      min={0}
                      step={1}
                      aria-label={yoursLabel(nameOf(row.stat))}
                      value={typed[row.stat] ?? textOf(row.yours)}
                      onChange={(event) => setTyped({ ...typed, [row.stat]: event.target.value })}
                      className="number-box text-right text-overridden lg:min-h-bar-control"
                    />
                  ) : (
                    figureOrNone(row.yours)
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {editable && (
        <span className="flex items-center justify-between gap-2 p-3">
          <select aria-label={anotherStatWords} value="" onChange={(event) => setAdded([...added, event.target.value])} className="text-box">
            <option value="">{anotherStatWords}</option>
            {CHOOSABLE.filter(({ stat }) => !rows.some((row) => row.stat === stat)).map(({ stat, name }) => (
              <option key={stat} value={stat}>
                {name}
              </option>
            ))}
          </select>
          <button type="button" disabled={change.busy || changed.length === 0} onClick={() => void saveAll()} className={changed.length === 0 ? "action-idle" : "action"}>
            {saveStatsWords}
          </button>
        </span>
      )}
      <Problem problem={change.problem} />
    </>
  );
}
