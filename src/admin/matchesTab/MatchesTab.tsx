import { useState, type FormEvent } from "react";
import { FIRST_GAMEWEEK, seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { nextGameweekLabel, nextGlyph, previousGameweekLabel, previousGlyph } from "../../shared/controls/words";
import { openingGameweek } from "../../shared/openingGameweek";
import { useChange } from "../../shared/useChange";
import { useChoiceAmong } from "../../shared/useChoiceAmong";
import { dateWords, gameweekShort, gameweekWords, whenWords } from "../../shared/when/words";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { Confirm } from "../../ui/Confirm";
import { Loading, Notice, PAGE_STACK, PANEL_BODY, Panel, PanelNote, Problem } from "../../ui/Panel";
import { subTabClasses } from "../../ui/SectionTabs";
import { FieldRow, LIST_AND_PANEL } from "../fields";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { AdminSeam, GameweekMatch } from "../seam";
import { loadingWords } from "../words";
import { MatchPanel } from "./MatchPanel";
import {
  fixtureColumns,
  fixturesTitle,
  fixtureWords,
  gameweekTabsLabel,
  matchMarkWords,
  moreMovesWords,
  movedFromWords,
  moveLogColumns,
  moveLogTitle,
  moveLogWords,
  moveLocksNo,
  moveLocksQuestion,
  moveLocksYes,
  moveToLabel,
  moveWords,
  noGameweekMatchesWords,
  noKickoffWords,
  noMovesWords,
  pickMatchLabel,
  undoMoveWords,
} from "./words";

// The dashboard's Matches tab (#1417; spec/07 S07.9: "The admin can move a match";
// docs/design/approved/admin/1440-matches.png): a gameweek's fixtures, the picked one to move to
// another gameweek or put back, the server warning him when a deadline lands badly; and his log of
// moves, which only he sees (spec/15). Beside them the picked match, marked where its stats need
// him (#3880; spec/07 S07.13, S07.17; docs/design/approved/admin-matches/1440.png).

const LEFT = () => "px-3 text-left";
/** How many gameweeks' tabs show at once, the chosen one kept among them, in the middle where it can be, so they stay on one row. */
const TABS_SHOWN = 5;
const TABS_BEFORE = 2;

export function MatchesTab({ seam }: { seam: AdminSeam }) {
  const season = seam.useGameweeks();
  return (
    <div className={PAGE_STACK}>
      {season === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        // No league here, so it opens on the gameweek whose default deadline, 15 minutes before its
        // first kickoff, has passed, not on the one whose first match has kicked off (S07.9).
        <Matches seam={seam} last={season.seasonGameweeks} opening={openingGameweek(season.firstKickoffs, Date.now())} />
      )}
    </div>
  );
}

function Matches({ seam, last, opening }: { seam: AdminSeam; last: number; opening: number }) {
  const [gameweek, setGameweek] = useState(opening);
  const [picked, pick] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const matches = seam.useGameweekMatches(gameweek);
  const marks = seam.useMatchMarks();
  const open = matches?.find((match) => match.fixtureCode === picked) ?? matches?.[0];
  function show(next: number) {
    setGameweek(next);
    pick(null);
    setWarnings([]);
  }
  return (
    <div className={LIST_AND_PANEL}>
      <div className="flex flex-col gap-2">
        <Panel title={fixturesTitle}>
          <GameweekTabs gameweek={gameweek} last={last} show={show} />
          {matches === undefined ? (
            <Loading className="p-3">{loadingWords}</Loading>
          ) : matches.length === 0 ? (
            <PanelNote>{noGameweekMatchesWords}</PanelNote>
          ) : (
            <table aria-label={fixturesTitle} className="w-full border-collapse">
              <ColumnHeads columns={fixtureColumns} classOf={LEFT} />
              <tbody>
                {matches.map((match) => {
                  const marked = marks?.matches.find(({ fixtureCode }) => fixtureCode === match.fixtureCode)?.marks;
                  return (
                    <PickRow key={match.fixtureCode} picked={match === open}>
                      <td className="w-32 pl-3 whitespace-nowrap text-soft">{match.kickoff === null ? noKickoffWords : whenWords(match.kickoff)}</td>
                      <th scope="row" className="px-3 text-left font-normal">
                        <PickButton picked={match === open} label={pickMatchLabel(fixtureWords(match))} onPick={() => pick(match.fixtureCode)}>
                          <span className="font-semibold">{fixtureWords(match)}</span>
                        </PickButton>
                        {match.move !== null && <span className="mx-2 text-event">{movedFromWords(match.move.unmoved)}</span>}
                        {marked !== undefined && <span className="float-right text-event">{matchMarkWords(marked)}</span>}
                      </th>
                    </PickRow>
                  );
                })}
              </tbody>
            </table>
          )}
        </Panel>
        {warnings.map((warning) => (
          <Notice key={warning}>{warning}</Notice>
        ))}
        {open !== undefined && <MovePanel key={open.fixtureCode} match={open} gameweek={gameweek} last={last} seam={seam} warn={setWarnings} />}
        <MoveLog seam={seam} />
      </div>
      {open !== undefined && <MatchPanel key={open.fixtureCode} seam={seam} fixtureCode={open.fixtureCode} />}
    </div>
  );
}

/** The gameweeks around the one shown, and an arrow either way to the rest. */
function GameweekTabs({ gameweek, last, show }: { gameweek: number; last: number; show: (gameweek: number) => void }) {
  const first = Math.max(FIRST_GAMEWEEK, Math.min(gameweek - TABS_BEFORE, last - TABS_SHOWN + 1));
  const shown = seasonGameweeks(last).filter((each) => each >= first && each < first + TABS_SHOWN);
  return (
    <span role="group" aria-label={gameweekTabsLabel} className="flex flex-wrap">
      <button type="button" aria-label={previousGameweekLabel} disabled={gameweek <= FIRST_GAMEWEEK} onClick={() => show(gameweek - 1)} className={`${subTabClasses} disabled:text-muted`}>
        <span aria-hidden="true">{previousGlyph}</span>
      </button>
      {shown.map((each) => (
        <button key={each} type="button" aria-pressed={each === gameweek} title={gameweekWords(each)} onClick={() => show(each)} className={subTabClasses}>
          {gameweekShort(each)}
        </button>
      ))}
      <button type="button" aria-label={nextGameweekLabel} disabled={gameweek >= last} onClick={() => show(gameweek + 1)} className={`${subTabClasses} disabled:text-muted`}>
        <span aria-hidden="true">{nextGlyph}</span>
      </button>
    </span>
  );
}

/** The picked match: the gameweek to move it to, or his move of it undone. */
function MovePanel({
  match,
  gameweek,
  last,
  seam,
  warn,
}: {
  match: GameweekMatch;
  gameweek: number;
  last: number;
  seam: AdminSeam;
  warn: (warnings: readonly string[]) => void;
}) {
  const change = useChange();
  const others = seasonGameweeks(last).filter((each) => each !== gameweek);
  const [to, choose] = useChoiceAmong(others, others.find((each) => each > gameweek));
  /** A move that would lock a gameweek at once, asked about before it is made (#4441). */
  const [asking, ask] = useState<{ to: number | null; leagues: readonly string[] } | null>(null);
  /** Moves the match, or with null undoes his move, keeping the server's warnings to show. */
  function moveTo(chosen: number | null) {
    ask(null);
    warn([]);
    void change.run(
      () => seam.moveMatch(match.fixtureCode, chosen),
      (answer) => warn(answer.warnings),
    );
  }
  /** Asks first where the move would lock a gameweek at once, else moves it. */
  async function askThenMove(chosen: number | null) {
    warn([]);
    let leagues: readonly string[] = [];
    if (!(await change.run(() => seam.moveLocks(match.fixtureCode, chosen), (answer) => (leagues = answer.leagues)))) return;
    if (leagues.length === 0) moveTo(chosen);
    else ask({ to: chosen, leagues });
  }
  function move(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (to !== undefined) void askThenMove(to);
  }
  return (
    <Panel title={match.match} aside={<span className="text-soft">{gameweekShort(gameweek)}</span>}>
      <form onSubmit={move} className={PANEL_BODY}>
        <FieldRow label={moveToLabel} htmlFor="move-to">
          <select id="move-to" value={to} onChange={(event) => choose(Number(event.target.value))} className="text-box">
            {others.map((each) => (
              <option key={each} value={each}>
                {gameweekShort(each)}
              </option>
            ))}
          </select>
        </FieldRow>
        {asking === null ? (
          <span className="flex items-center justify-end gap-2">
            {match.move !== null && (
              <button type="button" disabled={change.busy} onClick={() => void askThenMove(null)} className="secondary-action">
                {undoMoveWords}
              </button>
            )}
            <button type="submit" disabled={change.busy} className="action">
              {moveWords}
            </button>
          </span>
        ) : (
          <Confirm
            question={moveLocksQuestion(asking.to ?? match.move?.unmoved ?? gameweek, asking.leagues)}
            yes={moveLocksYes}
            no={moveLocksNo}
            busy={change.busy}
            onYes={() => moveTo(asking.to)}
            onNo={() => ask(null)}
          />
        )}
        <Problem problem={change.problem} />
      </form>
    </Panel>
  );
}

/** His moves and those undone, newest first: for his eyes only (spec/15). */
function MoveLog({ seam }: { seam: AdminSeam }) {
  const log = seam.useMatchMoveLog();
  return (
    <Panel title={moveLogTitle}>
      {log === undefined ? (
        <Loading className="p-3">{loadingWords}</Loading>
      ) : log.rows.length === 0 ? (
        <PanelNote>{noMovesWords}</PanelNote>
      ) : (
        <table aria-label={moveLogTitle} className="w-full border-collapse">
          <ColumnHeads columns={moveLogColumns} classOf={LEFT} />
          <tbody>
            {log.rows.map((row) => (
              <tr key={`${row.fixtureCode}-${row.at}`} className="h-row border-t border-panel-rule">
                <td className="px-3 whitespace-nowrap text-soft">{dateWords(row.at)}</td>
                <td className="px-3 font-semibold">{row.match}</td>
                <td className="px-3 whitespace-nowrap">{moveLogWords(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {log?.more === true && <PanelNote>{moreMovesWords(log.rows.length)}</PanelNote>}
    </Panel>
  );
}
