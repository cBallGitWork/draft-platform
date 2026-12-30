import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { isLocked } from "../../convex/gameweeks/deadline";
import type { LeagueGameweek } from "../../convex/gameweeks/leagueGameweeks";
import { BackToLeagues } from "../leagues/LeagueLinks";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { Loading, PAGE_STACK, Panel, Problem } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import { TickBox } from "../ui/TickBox";
import { useChange } from "../shared/useChange";
import { useNowEachMinute } from "../shared/useMinute";
import { notSetWords } from "../shared/words";
import { countdownWords, gameweekShort, gameweekWords, whenWords } from "../shared/when/words";
import type { LeagueGameweeksView } from "./seam";
import type { EveryTeamClaimsLink } from "../myTeam/claims/paths";
import { WaiversPanel } from "./WaiversPanel";
import {
  begunWords,
  gameweekColumns,
  GAMEWEEKS_TITLE,
  howTickingWorks,
  loadingWords,
  noDeadlineWords,
  notUsedWords,
  playedWords,
  scoringStartsWords,
  seasonWidgetTitle,
  seasonWords,
} from "./words";

/** Each column's cells, the week and its deadline as wide as the picture draws them on the desk, and in line down
 *  the two halves on a phone. */
const CELLS: Record<keyof typeof gameweekColumns, string> = {
  gameweek: `${cellClassOf(true)} w-16 lg:w-20`,
  deadline: `${cellClassOf(true)} w-32 lg:w-40`,
  plays: cellClassOf(true),
};

/** The commissioner's gameweeks (spec/13, Gameweeks), built to docs/design/approved/commissioner-gameweeks:
 *  the season in two halves, a tick for each gameweek the league plays, all of its season's by
 *  default (#1618), until it begins, and beside them This season, what the ticks lead to. Each
 *  tick is sent as it's made; the server says why one wasn't. The scoring start's Edit › opens
 *  `settingsPath`. Under it, the Waivers panel (WaiversPanel.tsx), its See them › there with
 *  `claimsLink`. `inSection` under the Commissioner section's title plate, which is the page's
 *  heading there. */
export function GameweeksPage({
  view,
  settingsPath,
  inSection = false,
  claimsLink,
}: {
  view: LeagueGameweeksView;
  settingsPath: string;
  inSection?: boolean;
  /** Where See them › opens every team's claims; none, no link. */
  claimsLink?: EveryTeamClaimsLink;
}) {
  const { gameweeks, scoringStart, setUsed } = view;
  /** Which gameweek's tick is waiting on the server; useChange's own busy can't say which row. */
  const [sending, setSending] = useState<number | null>(null);
  const { problem, run } = useChange();
  // A gameweek that begins while the page is open stops taking ticks.
  const now = useNowEachMinute();
  const underWay = gameweeks === undefined ? null : underWayIn(gameweeks, view.waivers, now);

  async function tick({ gameweek, used }: LeagueGameweek) {
    setSending(gameweek);
    await run(() => setUsed(gameweek, !used));
    setSending(null);
  }

  return (
    <div className="grid items-start gap-2 lg:grid-cols-table">
      <Panel title={GAMEWEEKS_TITLE} pageTitle={!inSection}>
        <div className="flex flex-col gap-2 px-2 py-2">
          <Problem problem={problem} />
          {gameweeks ? (
            <div className="grid gap-2 lg:grid-cols-2">
              {halves(gameweeks).map((rows, index) => (
                <GameweekTable key={index} rows={rows} start={scoringStart ?? null} now={now} underWay={underWay} sending={sending} onTick={tick} />
              ))}
            </div>
          ) : (
            <Loading>{loadingWords}</Loading>
          )}
          <p>{howTickingWorks}</p>
          {!inSection && <BackToLeagues className="self-start lg:min-h-0" />}
        </div>
      </Panel>
      <div className={PAGE_STACK}>
        {gameweeks && scoringStart !== undefined && <SeasonWidget gameweeks={gameweeks} start={scoringStart} now={now} settingsPath={settingsPath} />}
        {view.waivers && <WaiversPanel waivers={view.waivers} runWaiversNow={view.runWaiversNow} claimsLink={claimsLink} />}
      </div>
    </div>
  );
}

/** The gameweek under way: the last one begun, until the league's waivers say its matches are over. */
function underWayIn(gameweeks: readonly LeagueGameweek[], waivers: LeagueGameweeksView["waivers"], now: number): number | null {
  if (waivers !== undefined) return waivers.underWay;
  return gameweeks.findLast(({ deadline }) => isLocked(deadline, now))?.gameweek ?? null;
}

/** A season in two halves, side by side on the desk. */
function halves<T>(rows: readonly T[]): T[][] {
  const half = Math.ceil(rows.length / 2);
  return [rows.slice(0, half), rows.slice(half)];
}

function GameweekTable({
  rows,
  start,
  now,
  underWay,
  sending,
  onTick,
}: {
  rows: readonly LeagueGameweek[];
  start: number | null;
  now: number;
  underWay: number | null;
  sending: number | null;
  onTick: (gameweek: LeagueGameweek) => void;
}) {
  return (
    <table className="w-full self-start border-collapse">
      <ColumnHeads columns={gameweekColumns} classOf={(column) => CELLS[column]} />
      <tbody>
        {rows.map((row) => {
          const begun = isLocked(row.deadline, now);
          const starts = row.used && row.gameweek === start;
          // The scoring start stays lit and white once it has begun, as the picture draws it.
          const marks = starts ? "bg-row-lit shadow-current-edge" : begun || !row.used ? "text-muted" : "";
          return (
            <tr key={row.gameweek} className={`h-row border-b border-panel-rule ${marks}`}>
              <th scope="row" className={`${CELLS.gameweek} font-semibold`}>{gameweekShort(row.gameweek)}</th>
              <td className={CELLS.deadline}>{row.deadline === null ? <span className="text-muted">{noDeadlineWords}</span> : whenWords(row.deadline)}</td>
              <td className={CELLS.plays}>
                <span className="flex items-center gap-2">
                  {begun ? (
                    <span className="text-muted">{!row.used ? notUsedWords : row.gameweek === underWay ? begunWords : playedWords}</span>
                  ) : (
                    <TickBox checked={row.used} disabled={sending === row.gameweek} onChange={() => onTick(row)} labelHidden inTableRow>
                      {gameweekWords(row.gameweek)}
                    </TickBox>
                  )}
                  {starts && <span className="font-semibold text-derived">{scoringStartsWords}</span>}
                  {!begun && !row.used && <span>{notUsedWords}</span>}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** This season (the picture's widget): how many gameweeks the league plays, those it doesn't, the
 *  scoring start with Edit › to the league's settings, and the next deadline with its countdown,
 *  ticked or not, up to the league's last gameweek. */
function SeasonWidget({
  gameweeks,
  start,
  now,
  settingsPath,
}: {
  gameweeks: readonly LeagueGameweek[];
  start: number | null;
  now: number;
  settingsPath: string;
}) {
  const used = gameweeks.filter((each) => each.used);
  const notUsed = gameweeks.filter((each) => !each.used).map(({ gameweek }) => gameweekShort(gameweek));
  // A skipped gameweek's deadline still locks line-ups and free agency (S13.16), as Home and My
  // team count it; none is next after the league's last.
  const last = used.at(-1)?.gameweek ?? 0;
  const next = gameweeks.find(({ gameweek, deadline }) => gameweek <= last && deadline !== null && !isLocked(deadline, now));
  const facts = [
    [
      seasonWords.plays,
      <>
        <span className="text-figure">{used.length}</span>
        {seasonWords.playsOf(gameweeks.length)}
      </>,
    ],
    [seasonWords.notUsed, notUsed.length === 0 ? seasonWords.none : notUsed.join(", ")],
    [
      seasonWords.scoringStarts,
      <>
        {start === null ? notSetWords : gameweekShort(start)}{" "}
        <Link to={settingsPath} className="ml-2 inline-flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0">
          {seasonWords.edit}
        </Link>
      </>,
    ],
    [seasonWords.nextDeadline, next ? `${gameweekShort(next.gameweek)} ${whenWords(next.deadline!)}` : seasonWords.none],
    [seasonWords.locks, next ? <span className="text-derived">{countdownWords(next.deadline! - now)}</span> : seasonWords.none],
  ] as const;
  return (
    <Panel title={seasonWidgetTitle}>
      <PanelFacts facts={facts} />
    </Panel>
  );
}
