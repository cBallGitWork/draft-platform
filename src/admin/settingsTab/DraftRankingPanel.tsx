import { useRef, useState } from "react";
import { writePlayersFile, type RankingProblem } from "../../../convex/draft/rankingFile";
import { whenWords } from "../../shared/when/words";
import { useChange } from "../../shared/useChange";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { PANEL_ACTIONS, PANEL_BODY, Panel, Problem, Status } from "../../ui/Panel";
import type { AdminSeam } from "../seam";
import {
  downloadPlayersWords,
  neverUploadedWords,
  playersFileName,
  playersRankedLabel,
  rankingAside,
  rankingHint,
  rankingProblemColumns,
  rankingProblemsLabel,
  rankingRefusedWords,
  rankingTitle,
  rankingUploadedWords,
  uploadedLabel,
  uploadRankingWords,
} from "./words";

// Settings' Draft ranking (docs/design/approved/admin/1440-settings.png and
// 1440-settings-ranking-refused.png; spec/04 S04.8, S04.9, S04.40): how many the ranking every
// league's auto-pick takes from holds and when it went up, the file of every player to type the
// ranks into, and the upload, which says which lines it skipped or which to fix.

/** What the last upload came to: stored, with the lines skipped, or refused for its bad lines. */
type Outcome = { kind: "uploaded"; skippedLines: number[] } | { kind: "refused"; fileName: string; problems: RankingProblem[] };

/** Saves `text` as a file named `name` on the admin's machine. */
function saveFile(name: string, text: string) {
  const address = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  URL.revokeObjectURL(address);
}

const problemClass = (column: keyof typeof rankingProblemColumns) => `px-3 ${column === "line" ? "w-number-box text-right" : "text-left"}`;

export function DraftRankingPanel({ seam }: { seam: AdminSeam }) {
  const ranking = seam.useDraftRanking();
  const change = useChange();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const held = ranking != null;

  function upload(file: File) {
    setOutcome(null);
    void change.run(
      async () => seam.uploadRanking(await file.text()),
      (answer) => setOutcome(answer.ok ? { kind: "uploaded", skippedLines: answer.skipped.map(({ line }) => line) } : { kind: "refused", fileName: file.name, problems: answer.problems }),
    );
  }
  function download() {
    setOutcome(null);
    void change.run(seam.playersToRank, (players) => saveFile(playersFileName, writePlayersFile(players)));
  }

  return (
    <Panel title={rankingTitle} aside={<span className="text-soft">{rankingAside}</span>}>
      <div className={PANEL_BODY}>
        <p className="flex justify-between gap-3">
          <span className="text-soft">{playersRankedLabel}</span>
          <span className="text-figure">{ranking === undefined ? "" : (ranking?.ranked ?? 0)}</span>
        </p>
        <p className="flex justify-between gap-3">
          <span className="text-soft">{uploadedLabel}</span>
          <span>{ranking === undefined ? "" : ranking === null ? neverUploadedWords : whenWords(ranking.uploadedAt)}</span>
        </p>
        <p className="text-soft">{rankingHint}</p>
        <Status words={outcome?.kind === "uploaded" ? rankingUploadedWords(outcome.skippedLines) : null} className="text-fact" />
      </div>
      <Problem problem={outcome?.kind === "refused" ? rankingRefusedWords(outcome.fileName, outcome.problems.length, held) : change.problem} />
      {outcome?.kind === "refused" && (
        <div className="max-h-ranking-problems overflow-y-auto">
          <table aria-label={rankingProblemsLabel} className="w-full border-collapse">
            <ColumnHeads columns={rankingProblemColumns} classOf={problemClass} />
            <tbody>
              {outcome.problems.map(({ line, words }, index) => (
                <tr key={`${line}-${index}`} className="h-row border-t border-panel-rule">
                  <td className={problemClass("line")}>{line}</td>
                  <td className={`${problemClass("problem")} text-soft`}>{words}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className={`${PANEL_ACTIONS} justify-end`}>
        <button type="button" disabled={change.busy} onClick={download} className="secondary-action">
          {downloadPlayersWords}
        </button>
        <button type="button" disabled={change.busy} onClick={() => picker.current?.click()} className="action">
          {uploadRankingWords(held)}
        </button>
        <input
          ref={picker}
          type="file"
          accept=".csv,text/csv"
          aria-label={uploadRankingWords(held)}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) upload(file);
          }}
        />
      </div>
    </Panel>
  );
}
