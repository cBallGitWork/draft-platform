import type { ReactNode } from "react";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { firstRunsAt } from "../../convex/shared/runsAhead";
import { menShortWords } from "../shared/words";
import type { LeagueHome } from "./seam";
import {
  bidsWord,
  countdownWords,
  draftBoxLabel,
  draftStateWords,
  figureWords,
  firstRunShort,
  flaggedStarterWords,
  gapWords,
  lineupBoxLabel,
  lineupNotSetWords,
  lineupSetWords,
  listSeparator,
  locksLabel,
  moreFlaggedWords,
  noDraftStartWords,
  noFigureWords,
  notFinalInLineWords,
  placeWords,
  pointsShortWords,
  seasonBoxLabel,
  seasonOverWords,
  stripBoxes,
  stripLabel,
  weekdayTimeWords,
} from "./words";

/** The deadline strip (Craig, 13 Nov 2026, on #1976), beside the tabs in the title bar, each box its
 *  label and value on one line (Craig, 1 Jan 2027): where
 *  the season stands (`firstBox`), the reader's lineup, when claims close and how many he has
 *  waiting, and his place in the table. It reads only; none of its boxes opens anything. "—" where
 *  he runs no team in the league. */
export function DeadlineStrip({ home, now }: { home: LeagueHome; now: number }) {
  const first = firstBox(home, now);
  if (first === null) return null;
  const [, yourLineup, claims, table] = stripBoxes(first.label);
  const shown = home.yours?.lineup ?? null;
  const lineup = shown !== null && first.gameweek !== null && shown.gameweek !== first.gameweek ? lineupBoxLabel(shown.gameweek) : yourLineup;
  return (
    <ul aria-label={stripLabel} className="flex flex-wrap items-center gap-x-4 self-center py-1 lg:mr-auto lg:ml-4">
      <Box label={first.label}>{first.value}</Box>
      <Box label={lineup}>
        {/* Nobody has a squad to pick from until the draft is over, so never Not set (S12.79). */}
        <Lineup lineup={draftToCome(home.stage) ? null : shown} />
      </Box>
      <Box label={claims}>
        <Claims yours={home.yours} now={now} />
      </Box>
      <Box label={table}>
        <Place home={home} />
      </Box>
    </ul>
  );
}

/** Whether the league's draft is still to come or under way, as the server's `draftToCome` judges
 *  it (convex/home/runLeague.ts): a league that skipped its draft is in its season. */
export const draftToCome = (stage: LeagueHome["stage"]) => stage.kind === "draft" || stage.kind === "drafting";

function Box({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li>
      <span className="text-soft">{label}</span> <span className="font-semibold">{children}</span>
    </li>
  );
}

/** The first box, saying where the season stands (S12.22): the draft and when it starts, then Live, Paused or Ending, as the draft room says it, until it is
 *  over, then the next deadline with its countdown: this gameweek's until it passes, then the next
 *  one's, and before the league's first gameweek has begun, an earlier one's still to come first
 *  (#4504), as My team's header (Craig, 19 Nov 2026, on #2694), in total points too (Craig, 19 Nov
 *  2026, on #2716); "Season over" once the last is final. Null with no gameweek in the season, as
 *  with fewer than two teams in head-to-head: no strip. With the gameweek it counts down to, null on
 *  the draft or the season over, which Your line-up's label is judged against (#4533). */
function firstBox({ stage, deadline, nextDeadline }: LeagueHome, now: number): { label: string; value: ReactNode; gameweek: number | null } | null {
  if (stage.kind === "draft") return { label: draftBoxLabel, value: stage.startsAt === null ? noDraftStartWords : <When at={stage.startsAt} now={now} />, gameweek: null };
  if (stage.kind === "drafting") return { label: draftBoxLabel, value: draftStateWords[stage.state], gameweek: null };
  if (stage.kind === "over") return { label: seasonBoxLabel, value: seasonOverWords, gameweek: null };
  if (stage.gameweek === null) return null;
  if (nextDeadline !== null && (nextDeadline.gameweek < stage.gameweek || (deadline !== null && deadline <= now))) {
    return { label: locksLabel(nextDeadline.gameweek), value: <When at={nextDeadline.deadline} now={now} />, gameweek: nextDeadline.gameweek };
  }
  return { label: locksLabel(stage.gameweek), value: <When at={deadline} now={now} />, gameweek: stage.gameweek };
}

/** A day and time, with how long is left while it is to come; "—" with none. */
function When({ at, now }: { at: number | null; now: number }) {
  if (at === null) return noFigureWords;
  return (
    <>
      {weekdayTimeWords(at)}
      {at > now && <span className="text-derived"> {countdownWords(at - now)}</span>}
    </>
  );
}

/** Not set; how many men short while the eleven is, in Tactics' words, before any doubt (S12.76,
 *  S12.81); its first flagged starter; else Set. */
function Lineup({ lineup }: { lineup: NonNullable<LeagueHome["yours"]>["lineup"] }) {
  if (lineup === null) return noFigureWords;
  if (!lineup.set) return <span className="text-event">{lineupNotSetWords}</span>;
  if (lineup.starting < STARTER_COUNT) return <span className="text-event">{menShortWords(STARTER_COUNT - lineup.starting)}</span>;
  const [first, ...more] = lineup.flagged;
  if (first === undefined) return lineupSetWords;
  return (
    <span className="text-event">
      {flaggedStarterWords(first)}
      {more.length > 0 && moreFlaggedWords(more.length)}
    </span>
  );
}

/** The next run, or the gameweek it waits on where it may fall in that one's lock (`S08.11`), as
 *  Claims says it; and how many claims he has waiting. */
function Claims({ yours, now }: { yours: LeagueHome["yours"]; now: number }) {
  const run = yours === null ? null : firstRunsAt({ runs: yours.waiverRuns, laterRuns: yours.laterWaiverRuns, gameweeks: yours.deadlines, ...yours.runState }, now)(-Infinity);
  if (yours === null || run === null) return noFigureWords;
  return (
    <>
      {firstRunShort(run)}, <span className="font-bold text-figure">{figureWords(yours.claims)}</span> {bidsWord(yours.claims)}
    </>
  );
}

/** His place and points; in head-to-head, how far he is behind the top, or ahead of the second; and
 *  while they count a gameweek still being played, that they aren't final (S10.30). */
function Place({ home: { format, table, tableLive } }: { home: LeagueHome }) {
  const mine = table.find((row) => row.mine);
  if (mine === undefined) return noFigureWords;
  const onTop = mine === table[0];
  const other = onTop ? table[1] : table[0];
  return (
    <>
      {placeWords(mine.position)}, <span className="font-bold text-figure">{figureWords(mine.points)}</span> {pointsShortWords(mine.points)}
      {format === "headToHead" && other !== undefined && `, ${gapWords(Math.abs(mine.points - other.points), onTop)}`}
      {tableLive && (
        <span className="font-normal text-soft">
          {listSeparator}
          {notFinalInLineWords}
        </span>
      )}
    </>
  );
}
