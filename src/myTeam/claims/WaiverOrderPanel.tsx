import type { WaiverOrderType } from "../../../convex/rules/leagueRulesShape";
import { Notice, Panel, PANEL_FACT_ROW } from "../../ui/Panel";
import type { PendingClaim, WaiversView } from "./seam";
import {
  freeAgentsWords,
  pointsShort,
  runNoteWords,
  runWords,
  RUNS_TITLE,
  tablePlaceWords,
  WAIVER_ORDER_TITLE,
  waiverOrderNote,
  waiverOrderWords,
  waiversDelayedWords,
  windowWords,
} from "./words";

// The waiver order and the runs (#1200; the waivers pictures' right-hand column), on My team's
// Transactions tab and League settings' Waivers tab: every team in the order with its table place
// and points (Craig, 6 Nov 2026: "Everyone sees the whole order"), the caller's own marked; then
// the next runs, in the viewer's own zone, and when free agency opens.

/** A row of either panel: the picture's 28px on the desk, growing where its words wrap, as Free
 *  agents' note does in a gameweek's lock, so they never run over the row above (#4525). */
const ROW = `${PANEL_FACT_ROW} lg:min-h-row lg:items-center lg:py-0`;

/** The order, its plate naming its type; `type`, where given, is a change League settings hasn't
 *  saved yet, whose note it previews: the order itself is today's either way. */
export function WaiverOrderPanel({ waivers, type = waivers.type }: { waivers: WaiversView; type?: WaiverOrderType }) {
  return (
    <Panel title={WAIVER_ORDER_TITLE} aside={<span className="text-soft">{waiverOrderWords[type]}</span>}>
      <ol>
        {waivers.teams.map((team, place) => (
          <li key={team.teamId} aria-current={team.yours || undefined} className={`${ROW} aria-current:bg-row-lit aria-current:shadow-current-edge`}>
            <span className="w-6 text-muted">{place + 1}</span>
            <span className="grow font-semibold text-lead">{team.name}</span>
            <span className="text-soft">
              {tablePlaceWords(team.tablePlace)}
              <span className="text-figure">{pointsShort(team.points)}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="border-t border-panel-rule px-3 py-2 text-muted">{waiverOrderNote(type, waivers.resetsAfter, waivers.locked ? waivers.tableAfter : undefined, waivers.tableAfter === null)}</p>
    </Panel>
  );
}

/** The next runs, soonest first, the first marked Next, and when free agency opens, under "Waivers
 *  delayed" while a run still fails after its retries (S08.23); before the
 *  league's draft is over every run is skipped (S08.1), so none is marked Next. A run that may fall
 *  in a gameweek's lock says so in place of Next (#1488). On My team's Transactions tab each run
 *  counts the manager's `claims` in it (#1031). */
export function RunsPanel({ waivers, claims = [] }: { waivers: WaiversView; claims?: readonly Pick<PendingClaim, "run">[] }) {
  const [first] = waivers.runs;
  const waitsOn = waivers.locked ? waivers.resetsAfter : waivers.windowOpen ? null : (first?.skippedIf ?? null);
  const window = windowWords({
    drafted: waivers.drafted,
    open: waivers.windowOpen,
    locked: waivers.locked,
    firstRun: first?.at ?? null,
    waitsOn,
    gameweek: waivers.windowShuts?.gameweek ?? null,
  });
  return (
    <Panel title={RUNS_TITLE}>
      {waivers.delayed && <Notice>{waiversDelayedWords}</Notice>}
      <ul>
        {waivers.runs.map(({ at, skippedIf }, index) => {
          const note = runNoteWords({
            claims: claims.filter(({ run }) => run?.at === at).length,
            next: waivers.drafted && skippedIf === null && index === 0,
            skippedIf: waivers.drafted ? skippedIf : null,
          });
          return (
            <li key={at} className={ROW}>
              <span className="grow">{runWords(at)}</span>
              {note !== null && <span className="text-soft">{note}</span>}
            </li>
          );
        })}
        <li className={ROW}>
          <span className="grow whitespace-nowrap">{freeAgentsWords}</span>
          <span className="text-soft">{window}</span>
        </li>
      </ul>
    </Panel>
  );
}
