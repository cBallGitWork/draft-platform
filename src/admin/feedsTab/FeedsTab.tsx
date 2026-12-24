import { useState, type ReactNode } from "react";
import type { FeedState } from "../../../convex/admin/feedState";
import { whenWords } from "../../shared/when/words";
import { ColumnHeads, DESK_ONLY_CELL } from "../../ui/ColumnHeads";
import { Loading, PAGE_STACK, Panel, PANEL_FACT_ROW, PanelNote } from "../../ui/Panel";
import { Placeholder } from "../../ui/Placeholder";
import { LIST_AND_PANEL } from "../fields";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { AdminSeam, FeedsReport } from "../seam";
import { needingYouFirst, needsYou } from "./needsYou";
import {
  agoWords,
  behindColumns,
  behindTitle,
  changeWords,
  correctedPlayerWords,
  correctedStatWords,
  correctionColumns,
  correctionsTitle,
  feedColumns,
  feedNameWords,
  feedsLoadingWords,
  feedStateWords,
  feedsTitle,
  lastErrorWords,
  leaguesSkippedTitle,
  leaguesSkippedToCome,
  listedWords,
  matchWords,
  missingToComeLabel,
  neverWords,
  noCorrectionsWords,
  noneBehindWords,
  openFeedLabel,
  pickedFeedWords,
} from "./words";

// The dashboard's Feeds tab (#35, #2272; spec/15 The admin; docs/design/approved/admin-feeds): each
// feed, those that need him first, the picked one open on the right with its last error; the stat
// corrections that came after a match's points locked; and the matches not final when they should be.

type FeedRow = FeedsReport["feeds"][number];

const keyOf = ({ feed, competition }: FeedRow) => `${feed}-${competition ?? ""}`;
/** What needs him in the event colour, and a feed with nothing to bring muted. */
const stateClass = (state: FeedState) => (needsYou(state) ? "font-semibold text-event" : state === "fine" ? "text-soft" : "text-muted");
const Count = ({ children }: { children: ReactNode }) => <span className="text-soft">{children}</span>;

export function FeedsTab({ seam }: { seam: AdminSeam }) {
  const report = seam.useFeeds();
  const [picked, pick] = useState<string | null>(null);
  if (report === undefined) return <Loading>{feedsLoadingWords}</Loading>;
  const rows = needingYouFirst(report.feeds);
  const open = rows.find((row) => keyOf(row) === picked) ?? rows[0];
  return (
    <div className={PAGE_STACK}>
      <div className={LIST_AND_PANEL}>
        <div className="flex flex-col gap-2 lg:col-span-2">
          <Feeds rows={rows} open={open} pick={pick} now={report.now} />
          <Corrections report={report} />
        </div>
        <div className="flex flex-col gap-2">
          {open !== undefined && <PickedFeed row={open} />}
          <Behind report={report} />
          <Panel title={leaguesSkippedTitle}>
            <div className="p-3">
              <Placeholder label={leaguesSkippedToCome} className="w-full" written={leaguesSkippedToCome} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

const feedCell = (column: keyof typeof feedColumns) => `px-3 ${column === "arrived" ? "text-right" : "text-left"}${column === "source" ? ` ${DESK_ONLY_CELL}` : ""}`;

function Feeds({ rows, open, pick, now }: { rows: readonly FeedRow[]; open: FeedRow | undefined; pick: (key: string) => void; now: number }) {
  return (
    <Panel title={feedsTitle}>
      <table aria-label={feedsTitle} className="w-full border-collapse">
        <ColumnHeads columns={feedColumns} classOf={feedCell} />
        <tbody>
          {rows.map((row) => {
            const { name, source } = feedNameWords(row.feed, row.competition);
            return (
              <PickRow key={keyOf(row)} picked={row === open}>
                <th scope="row" className={`${feedCell("feed")} font-normal`}>
                  <PickButton picked={row === open} label={openFeedLabel(name)} onPick={() => pick(keyOf(row))}>
                    <span className="font-semibold">{name}</span>
                  </PickButton>
                </th>
                <td className={`${feedCell("source")} text-soft`}>{source}</td>
                <td className={feedCell("arrived")}>{row.lastSuccessAt === null ? <span className="text-muted">{neverWords}</span> : agoWords(row.lastSuccessAt, now)}</td>
                <td className={`${feedCell("state")} ${stateClass(row.state)}`}>{feedStateWords[row.state]}</td>
              </PickRow>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

/** The picked feed: its state, when it last arrived and last emailed him, and its last error. */
function PickedFeed({ row: { feed, competition, state, lastSuccessAt, emailedAt, lastError } }: { row: FeedRow }) {
  const at = (time: number | null) => (time === null ? <span className="text-muted">{neverWords}</span> : whenWords(time));
  const facts: readonly (readonly [string, ReactNode])[] = [
    [pickedFeedWords.state, <span className={stateClass(state)}>{feedStateWords[state]}</span>],
    [pickedFeedWords.arrived, at(lastSuccessAt)],
    [pickedFeedWords.emailed, at(emailedAt)],
  ];
  return (
    <Panel title={feedNameWords(feed, competition).name}>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label} className={PANEL_FACT_ROW}>
            <dt className="grow text-soft">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {lastError && (
        <p className="border-t border-panel-rule p-3 break-words">
          <span className="text-soft">{lastErrorWords(lastError.at)}</span> {lastError.error}
        </p>
      )}
    </Panel>
  );
}

const behindCell = (column: keyof typeof behindColumns) => `px-3 ${column === "fullTime" ? "text-right" : "text-left"}`;

/** The matches still not final past the correction window, longest first. */
function Behind({ report: { behind, moreBehind } }: { report: FeedsReport }) {
  return (
    <Panel title={behindTitle} aside={behind.length > 0 && <Count>{listedWords(behind.length, moreBehind)}</Count>}>
      {behind.length === 0 ? (
        <PanelNote>{noneBehindWords}</PanelNote>
      ) : (
        <table aria-label={behindTitle} className="w-full border-collapse">
          <ColumnHeads columns={behindColumns} classOf={behindCell} />
          <tbody>
            {behind.map(({ fixtureCode, match, fullTimeAt }) => (
              <tr key={fixtureCode} className="h-row border-t border-panel-rule">
                <th scope="row" className={`${behindCell("match")} font-semibold`}>
                  {matchWords(match, fixtureCode)}
                </th>
                <td className={behindCell("missing")}>
                  <Placeholder label={missingToComeLabel} className="h-4 w-16 align-middle" />
                </td>
                <td className={`${behindCell("fullTime")} text-soft`}>{whenWords(fullTimeAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

const RIGHT_CORRECTIONS: readonly string[] = ["change", "seen"];
const correctionCell = (column: keyof typeof correctionColumns) => `px-3 ${RIGHT_CORRECTIONS.includes(column) ? "text-right" : "text-left"}`;

/** Each stat a feed changed after its match locked, newest first, a row a stat. */
function Corrections({ report: { corrections, moreCorrections } }: { report: FeedsReport }) {
  return (
    <Panel title={correctionsTitle} aside={corrections.length > 0 && <Count>{listedWords(corrections.length, moreCorrections)}</Count>}>
      {corrections.length === 0 ? (
        <PanelNote>{noCorrectionsWords}</PanelNote>
      ) : (
        <table aria-label={correctionsTitle} className="w-full border-collapse">
          <ColumnHeads columns={correctionColumns} classOf={correctionCell} />
          <tbody>
            {corrections.flatMap(({ fixtureCode, match, playerCode, player, seenAt, changes }) =>
              changes.map((change) => (
                <tr key={`${fixtureCode}-${playerCode}-${seenAt}-${change.stat}`} className="h-row border-t border-panel-rule">
                  <th scope="row" className={`${correctionCell("player")} font-semibold`}>
                    {correctedPlayerWords(player, playerCode)}
                  </th>
                  <td className={`${correctionCell("match")} text-soft`}>{matchWords(match, fixtureCode)}</td>
                  <td className={correctionCell("stat")}>{correctedStatWords(change.stat)}</td>
                  <td className={correctionCell("change")}>{changeWords(change)}</td>
                  <td className={`${correctionCell("seen")} text-soft`}>{whenWords(seenAt)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
