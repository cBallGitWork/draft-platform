import { useState } from "react";
import { CLASSIC_SCORING } from "../../convex/scoring/classicScoring";
import { scoringRows, type ScoringColumn, type ScoringRow } from "./scoringRows";
import type { ScoringSeam, ScoringVersion } from "./seam";
import { PATCH_NOTES_PATH } from "../patches/paths";
import type { PatchesSeam } from "../patches/seam";
import { figureWords, noFigureWords } from "../shared/words";
import { dateWords, gameweekShort } from "../shared/when/words";
import { useMinute } from "../shared/useMinute";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { cellClassOf, ColumnHeads, PINNED } from "../ui/ColumnHeads";
import { MoreLink } from "../ui/MoreLink";
import { Loading, PAGE_STACK, Panel, PanelNote } from "../ui/Panel";
import {
  changedWords,
  classicScoringColumns,
  classicSetWords,
  leastInAMatchWords,
  loadingWords,
  minutesNeededWords,
  mostInAMatchWords,
  noPointsHereWords,
  noVersionsWords,
  nothingScoresDifferentlyWords,
  patchNotesLinkWords,
  POSITION_WORDS,
  SCORING_TAB_TITLE,
  scoresByLineWords,
  scoresByPositionWords,
  scoringColumns,
  scoringRowWords,
  splitPointsWords,
  THIS_SET_TITLE,
  thisSetLabels,
} from "./words";

// The Table page's Scoring tab (spec/12 S12.19, spec/14 S14.35; docs/design/approved/table,
// 1440-scoring.png): the site's scoring in force, read only, for every manager. The admin edits it on
// his dashboard (ScoringPage.tsx).

/** What the tab reads: the site's set and its versions, and what each version changed. */
export type ScoringReads = { scoring: Pick<ScoringSeam, "useScoring">; patches: Pick<PatchesSeam, "useNotes"> };

const cellClasses = (column: string) => cellClassOf(column === "stat");
/** The stat's name, pinned at the left while its areas slide under it on a phone (#4520), at the
 *  box's own edge, over the table's `p-2`, so nothing slides past it there. */
const PINNED_AT = "-left-2";
const headClasses = (column: string) => `${cellClasses(column)}${column === "stat" ? ` ${PINNED.head} ${PINNED_AT}` : ""}`;
/** A column's name in the picked stat's panel, as its head shows it. */
const columnShort = (column: ScoringColumn) => ({ ...scoringColumns, ...classicScoringColumns })[column].short;
/** One label and its figure in a side panel, ruled off from the next. */
const FACT = "flex min-h-row items-center justify-between gap-3 border-b border-panel-rule px-3";
/** A line of words under a side panel's facts. */
const FOOT = "px-3 py-2 text-soft";

/** Every stat by area on the left; on the right the picked one's points and the set in force. A
 *  `classic` league's is classic's own set by position (spec/22 `S22.13`, `S22.19`), which no site
 *  version changes, so its This set names none. */
export function ScoringPanels({ reads: { scoring, patches }, classic }: { reads: ScoringReads; classic: boolean }) {
  const view = scoring.useScoring();
  const [picked, setPicked] = useState<string | null>(null);
  // On a phone the picked stat's panel sits under the table, so a tap scrolls to it; the first, open by default, doesn't.
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>();
  const pick = (key: string) => {
    setPicked(key);
    reveal();
  };
  if (view === undefined) return <Loading>{loadingWords}</Loading>;
  const rows = classic ? scoringRows(CLASSIC_SCORING, true) : scoringRows(view.inForce);
  const chosen = rows.find(({ key }) => key === picked) ?? rows.at(0);
  return (
    <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-table">
      <Panel title={SCORING_TAB_TITLE}>
        {/* `relative` keeps the words for screen readers inside what scrolls, so the page never does. */}
        <div className="relative overflow-x-auto p-2">
          <table className="w-full border-collapse">
            <ColumnHeads columns={classic ? classicScoringColumns : scoringColumns} classOf={headClasses} />
            <tbody>
              {rows.map((row) => (
                <StatRow key={row.key} row={row} isPicked={row.key === chosen?.key} onPick={() => pick(row.key)} />
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <div ref={column} className={PAGE_STACK}>
        {chosen !== undefined && <PickedStat row={chosen} classic={classic} />}
        {classic ? (
          <Panel title={THIS_SET_TITLE}>
            <PanelNote>{classicSetWords}</PanelNote>
          </Panel>
        ) : (
          <ThisSet versions={view.versions} useNotes={patches.useNotes} />
        )}
      </div>
    </div>
  );
}

/** One stat's points in each area: a tap anywhere on it picks it, its name the row's button for the
 *  keyboard and screen readers. */
function StatRow({ row, isPicked, onPick }: { row: ScoringRow; isPicked: boolean; onPick: () => void }) {
  return (
    <tr
      onClick={onPick}
      aria-current={isPicked || undefined}
      className="h-row cursor-pointer border-b border-panel-rule aria-current:bg-derived/10 aria-current:shadow-current-edge aria-current:[--pinned-row:color-mix(in_oklab,var(--color-derived)_10%,transparent)]"
    >
      {/* Pinned, it covers the row's edge, so it draws the picked row's itself; a long name runs on
          to a second line on a phone, so the areas keep most of the width. */}
      <th scope="row" className={`${cellClasses("stat")} ${PINNED.cell} ${PINNED_AT} max-lg:min-w-28 lg:whitespace-nowrap${isPicked ? " shadow-current-edge" : ""}`}>
        <button
          type="button"
          aria-pressed={isPicked}
          onClick={(event) => {
            // The row's own tap would pick it a second time.
            event.stopPropagation();
            onPick();
          }}
          className="inline-flex min-h-tap min-w-tap items-center text-left font-semibold lg:min-h-0 lg:min-w-0"
        >
          {scoringRowWords(row.name, row.count)}
        </button>
      </th>
      {row.columns.map((points) => (
        <td key={points.column} className={`${cellClasses(points.column)} whitespace-nowrap`}>
          {"points" in points ? <Points points={points.points} /> : <span className="font-bold text-figure">{splitPointsWords(points.positions.map((each) => each.points))}</span>}
        </td>
      ))}
    </tr>
  );
}

/** Points as the picture draws them: the figure, or the muted empty mark where the stat scores nothing. */
function Points({ points }: { points: number }) {
  if (points !== 0) return <span className="font-bold text-figure">{figureWords(points)}</span>;
  return (
    <span className="text-muted">
      <span aria-hidden="true">{noFigureWords}</span>
      <span className="sr-only">{noPointsHereWords}</span>
    </span>
  );
}

/** The picked stat: its points in each area, an area whose positions differ a line for each, then
 *  anything it needs and which area a player scores in. */
function PickedStat({ row: { name, count, columns, terms }, classic }: { row: ScoringRow; classic: boolean }) {
  const lines = columns.flatMap((each) =>
    "points" in each ? [{ label: columnShort(each.column), points: each.points }] : each.positions.map(({ position, points }) => ({ label: POSITION_WORDS[position], points })),
  );
  return (
    <Panel title={scoringRowWords(name, count)}>
      <dl>
        {lines.map(({ label, points }) => (
          <div key={label} className={FACT}>
            <dt className="text-soft">{label}</dt>
            <dd>
              <Points points={points} />
            </dd>
          </div>
        ))}
      </dl>
      <div className={FOOT}>
        {terms.minutes.length > 0 && <p>{minutesNeededWords(terms.minutes)}</p>}
        {terms.most.length > 0 && <p>{mostInAMatchWords(terms.most)}</p>}
        {terms.least.length > 0 && <p>{leastInAMatchWords(terms.least)}</p>}
        <p>{classic ? scoresByLineWords : scoresByPositionWords}</p>
      </div>
    </Panel>
  );
}

/** The version in force: when it was announced, its first gameweek and what it changed, with the way
 *  to every version's changes; before any, that nothing has changed. One still to come has the banner. */
function ThisSet({ versions, useNotes }: { versions: readonly ScoringVersion[]; useNotes: PatchesSeam["useNotes"] }) {
  const now = useMinute();
  const notes = useNotes();
  const inForce = versions.findLast((version) => version.takesEffectAt <= now);
  return (
    <Panel title={THIS_SET_TITLE}>
      {inForce === undefined ? (
        <PanelNote>{noVersionsWords}</PanelNote>
      ) : (
        <dl>
          <SetFact label={thisSetLabels.announced} value={dateWords(inForce.announcedAt)} />
          <SetFact label={thisSetLabels.from} value={gameweekShort(inForce.fromGameweek)} />
          <SetFact label={thisSetLabels.changed} value={changesWords(notes?.find(({ name }) => name === inForce.name)?.changes)} />
        </dl>
      )}
      <MoreLink to={PATCH_NOTES_PATH} className="px-3 lg:min-h-9">
        {patchNotesLinkWords}
      </MoreLink>
    </Panel>
  );
}

/** What a version changed, in a line: its first change, and how many more; blank while they load. */
function changesWords(changes: readonly string[] | undefined): string {
  if (changes === undefined) return "";
  const [first, ...rest] = changes;
  return first === undefined ? nothingScoresDifferentlyWords : changedWords(first, rest.length);
}

function SetFact({ label, value }: { label: string; value: string }) {
  return (
    <div className={FACT}>
      <dt className="shrink-0 text-soft">{label}</dt>
      <dd className="py-1 text-right wrap-anywhere">{value}</dd>
    </div>
  );
}
