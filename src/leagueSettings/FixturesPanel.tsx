import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import { DOUBLE_GAMEWEEK_RULES } from "../../convex/scoring/values";
import type { TieBreak } from "../../convex/table/standings";
import { TABLE_PATH } from "../frame/menu";
import { NumberBox } from "../rules/NumberBox";
import { swapped } from "../shared/swapped";
import { Choice } from "../ui/Choice";
import { MOVE_ACTION, Panel } from "../ui/Panel";
import { ScoringStartRow } from "./ScoringStartRow";
import type { LeagueSettingsSeam } from "./seam";
import { SETTING_LINE, SETTING_ROWS, SettingRow } from "../ui/SettingRow";
import {
  deadlineLabel,
  deadlineUnit,
  doubleGameweekLabel,
  doubleGameweekWords,
  fixturesTitle,
  formatHint,
  formatLabel,
  formatWords,
  gamesLabel,
  gamesUnit,
  moveDownLabel,
  moveDownWords,
  moveUpLabel,
  moveUpWords,
  swapMatchupsWords,
  tableTitle,
  tieBreaksLabel,
  tieBreakWords,
} from "./words";

const TIE_BREAKS_LABEL_ID = "settings-tie-breaks-label";
const FORMATS = ["headToHead", "totalPoints"] as const satisfies readonly LeagueSettings["format"][];

type Edit = { draft: LeagueSettings; edit: (settings: LeagueSettings) => void };

/** The Matchups tab (docs/design/approved/settings/1440.png): the format, locked once the season
 *  has begun, which the server refuses with why (spec/03, S03.1); the scoring start, saved at once;
 *  the round robin's games a gameweek (spec/09; the odd team out always plays the league's
 *  average, S03.4, so it is no setting); double gameweeks; the deadline (S03.3); and the table's
 *  tie-breaks (S03.2), with the Save `bar` its last row. The picture's play-off rows are hidden
 *  until play-offs are built (S12.64). With `swapLink`, its plate has the way to the Table page,
 *  whose matchups the commissioner swaps there (spec/01 `S01.15`). */
export function FixturesPanels({
  league,
  seam,
  draft,
  edit,
  bar,
  swapLink,
}: Edit & { league: LeagueSummary; seam: LeagueSettingsSeam; bar: ReactNode; swapLink: boolean }) {
  const aside = swapLink && (
    <Link to={TABLE_PATH} className="inline-flex min-h-tap items-center lg:min-h-0">
      {swapMatchupsWords}
    </Link>
  );
  return (
    <>
      <Panel title={fixturesTitle} aside={aside}>
        <div className={SETTING_ROWS}>
          <SettingRow label={formatLabel} hint={formatHint}>
            <Choice label={formatLabel} labelShown={false} name="format" options={FORMATS} words={formatWords} chosen={draft.format} onChoose={(format) => edit({ ...draft, format })} />
          </SettingRow>
          <ScoringStartRow leagueId={league.leagueId} seam={seam} />
          <SettingRow label={gamesLabel}>
            <NumberWithUnit label={gamesLabel} unit={gamesUnit} value={draft.gamesPerGameweek} onChange={(gamesPerGameweek) => edit({ ...draft, gamesPerGameweek })} />
          </SettingRow>
          <SettingRow label={doubleGameweekLabel}>
            <Choice
              label={doubleGameweekLabel}
              labelShown={false}
              name="double-gameweek"
              options={DOUBLE_GAMEWEEK_RULES}
              words={doubleGameweekWords}
              chosen={draft.doubleGameweek}
              onChoose={(doubleGameweek) => edit({ ...draft, doubleGameweek })}
            />
          </SettingRow>
          <SettingRow label={deadlineLabel}>
            <NumberWithUnit
              label={deadlineLabel}
              unit={deadlineUnit}
              value={draft.deadline.minutesBeforeFirstKickoff}
              onChange={(minutesBeforeFirstKickoff) => edit({ ...draft, deadline: { minutesBeforeFirstKickoff } })}
            />
          </SettingRow>
        </div>
      </Panel>
      <Panel title={tableTitle}>
        <div className={SETTING_ROWS}>
          <SettingRow label={tieBreaksLabel} labelId={TIE_BREAKS_LABEL_ID}>
            <TieBreaks tieBreaks={draft.tieBreaks} reorder={(tieBreaks) => edit({ ...draft, tieBreaks })} />
          </SettingRow>
        </div>
        {bar}
      </Panel>
    </>
  );
}

/** A number's box with its unit after it ("90 minutes before the gameweek's first kickoff"). */
function NumberWithUnit({ unit, ...box }: { label: string; unit: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className={SETTING_LINE}>
      <NumberBox {...box} />
      <span className="text-soft">{unit}</span>
    </div>
  );
}

/** The league's tie-breaks in order, each moved up or down a place with the rest of the settings'
 *  edits, saved by the bar. The first's Up and the last's Down are off. */
function TieBreaks({ tieBreaks, reorder }: { tieBreaks: readonly TieBreak[]; reorder: (tieBreaks: TieBreak[]) => void }) {
  const move = (from: number, to: number) => reorder(swapped(tieBreaks, from, to));
  return (
    <ol aria-labelledby={TIE_BREAKS_LABEL_ID} className="flex flex-col gap-1">
      {tieBreaks.map((tieBreak, place) => (
        <li key={tieBreak} className="flex items-center gap-3">
          <span className="w-4 text-soft tabular-nums">{place + 1}</span>
          <span className="w-32">{tieBreakWords[tieBreak]}</span>
          <button type="button" aria-label={moveUpLabel(tieBreakWords[tieBreak])} disabled={place === 0} onClick={() => move(place, place - 1)} className={MOVE_ACTION}>
            {moveUpWords}
          </button>
          <button type="button" aria-label={moveDownLabel(tieBreakWords[tieBreak])} disabled={place === tieBreaks.length - 1} onClick={() => move(place, place + 1)} className={MOVE_ACTION}>
            {moveDownWords}
          </button>
        </li>
      ))}
    </ol>
  );
}
