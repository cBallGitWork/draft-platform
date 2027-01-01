import type { ReactNode } from "react";
import { FIRST_RUN_TIME } from "../../convex/rules/firstRules";
import { WAIVER_ORDERS, WEEKDAYS, type WaiverRules } from "../../convex/rules/leagueRulesShape";
import { LINK_ENTRIES } from "../guide/paths";
import { waiverOrderWords } from "../myTeam/claims/words";
import { Choice } from "../ui/Choice";
import { Panel } from "../ui/Panel";
import { SETTING_VALUE, useReadOnly } from "../ui/readOnly";
import { SETTING_ROWS, SettingRow } from "../ui/SettingRow";
import { GuideLink } from "./GuideLink";
import {
  addRunWords,
  freeAgentsGuideWords,
  removeRunLabel,
  removeRunWords,
  runDayLabel,
  runsHint,
  runsLabel,
  runTimeLabel,
  runTimeWords,
  waiverOrderHint,
  waiverOrderLabel,
  waiversTitle,
  weekdayNames,
} from "./words";

// How waivers run (spec/03, spec/08; #1200, the waivers picture's Waivers tab): Reverse table order
// or Rotating, each explained, and the runs as day and time rows, with Remove and Add a run: at
// least one run, and no time twice. Saved with the rest of the settings; a change of order type
// counts from the next deadline, from the order as it stands then (S03.11; Craig, 6 Nov 2026).

const WAIVER_ORDER_CHOICE = "waiver-order";
type Run = WaiverRules["runs"][number];

/** The times a run is offered at, each half hour: Claude's choice, as fine as a weekly run needs. */
const HALF_HOURS = Array.from({ length: 48 }, (_, half) => ({ hour: Math.floor(half / 2), minute: (half % 2) * 30 }));
const timeKey = ({ hour, minute }: { hour: number; minute: number }) => `${hour}:${minute}`;

/** A new run: the first day of the week with no run yet, at the time the league's first runs are. */
function newRun(runs: readonly Run[]): Run {
  const day = WEEKDAYS.find((each) => !runs.some((run) => run.day === each)) ?? WEEKDAYS[0];
  return { day, ...FIRST_RUN_TIME };
}

export function WaiversPanel({ waivers, edit, bar }: { waivers: WaiverRules; edit: (waivers: WaiverRules) => void; bar: ReactNode }) {
  const readOnly = useReadOnly();
  const setRun = (index: number, run: Run) => edit({ ...waivers, runs: waivers.runs.map((each, at) => (at === index ? run : each)) });
  return (
    <Panel title={waiversTitle}>
      <div className={SETTING_ROWS}>
        <SettingRow label={waiverOrderLabel} hint={waiverOrderHint}>
          <Choice label={waiverOrderLabel} labelShown={false} name={WAIVER_ORDER_CHOICE} options={WAIVER_ORDERS} words={waiverOrderWords} chosen={waivers.order} onChoose={(order) => edit({ ...waivers, order })} />
        </SettingRow>
        <SettingRow
          label={runsLabel}
          hint={
            <>
              <p>{runsHint}</p>
              <GuideLink entry={LINK_ENTRIES.freeAgents}>{freeAgentsGuideWords}</GuideLink>
            </>
          }
        >
          {readOnly && <RunTimes runs={waivers.runs} />}
          {!readOnly && waivers.runs.map((run, index) => {
            const number = index + 1;
            // A time not on the half hour, saved before, stays offered so the row shows it.
            const times = HALF_HOURS.some((time) => timeKey(time) === timeKey(run)) ? HALF_HOURS : [...HALF_HOURS, { hour: run.hour, minute: run.minute }];
            return (
              <div key={index} className="flex flex-wrap items-center gap-2">
                <select aria-label={runDayLabel(number)} className="text-box" value={run.day} onChange={(event) => setRun(index, { ...run, day: event.target.value as Run["day"] })}>
                  {WEEKDAYS.map((day) => (
                    <option key={day} value={day}>
                      {weekdayNames[day]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={runTimeLabel(number)}
                  className="text-box"
                  value={timeKey(run)}
                  onChange={(event) => {
                    const [hour, minute] = event.target.value.split(":").map(Number);
                    setRun(index, { ...run, hour, minute });
                  }}
                >
                  {times.map((time) => (
                    <option key={timeKey(time)} value={timeKey(time)}>
                      {runTimeWords(time.hour, time.minute)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="secondary-action"
                  aria-label={removeRunLabel(number)}
                  disabled={waivers.runs.length === 1}
                  onClick={() => edit({ ...waivers, runs: waivers.runs.filter((_, at) => at !== index) })}
                >
                  {removeRunWords}
                </button>
              </div>
            );
          })}
          {!readOnly && (
            <button type="button" className="secondary-action" onClick={() => edit({ ...waivers, runs: [...waivers.runs, newRun(waivers.runs)] })}>
              {addRunWords}
            </button>
          )}
        </SettingRow>
      </div>
      {bar}
    </Panel>
  );
}

/** The runs on the league's Rules, a line each: "Wednesday 6pm" (S03.18). */
function RunTimes({ runs }: { runs: readonly Run[] }) {
  return (
    <ul>
      {runs.map((run) => (
        <li key={`${run.day} ${timeKey(run)}`} className={`${SETTING_VALUE} w-full`}>
          {weekdayNames[run.day]} {runTimeWords(run.hour, run.minute)}
        </li>
      ))}
    </ul>
  );
}

/** Whether two of the runs are at the same time, which the rules refuse. */
export const runTwice = (runs: readonly Run[]) => new Set(runs.map((run) => `${run.day} ${timeKey(run)}`)).size !== runs.length;
