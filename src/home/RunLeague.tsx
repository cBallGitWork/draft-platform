import { Link } from "@tanstack/react-router";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { COMMISSIONER_INVITES_PATH, COMMISSIONER_SETTINGS_PATH, TRADES_PATH } from "../frame/menu";
import { SETTINGS_DRAFT_HASH } from "../leagueSettings/paths";
import { AskToRun } from "../ui/AskToRun";
import { Loading, Panel, PanelNote } from "../ui/Panel";
import type { HomeSeam, LeagueHome, RunLeagueJobs } from "./seam";
import {
  draftOrderWords,
  joinRequestsFigure,
  joinRequestsWords,
  lineupNotSetWords,
  noLineupWords,
  noManagerJob,
  nothingNeedsYouWords,
  RUN_LEAGUE_TITLE,
  runLeagueJobsLabel,
  runLeagueLoadingWords,
  tradesToReviewWords,
} from "./words";

type Job = { label: string; figure: string; to?: string; hash?: string };

/** What needs him now, in the approved picture's order, each with the page it is done on. Only
 *  a team's own manager sets its line-up, so that line opens nothing, as the picture draws it. */
function jobsOf(jobs: RunLeagueJobs): Job[] {
  const { joinRequests, noLineup, draftOrderNotSet, tradesToReview, noManager } = jobs;
  return [
    ...(joinRequests > 0 ? [{ label: joinRequestsWords, figure: joinRequestsFigure(jobs), to: COMMISSIONER_INVITES_PATH }] : []),
    ...(noLineup > 0 ? [{ label: noLineupWords, figure: `${noLineup}` }] : []),
    ...(draftOrderNotSet ? [{ label: draftOrderWords, figure: lineupNotSetWords, to: COMMISSIONER_SETTINGS_PATH, hash: SETTINGS_DRAFT_HASH }] : []),
    ...(tradesToReview > 0 ? [{ label: tradesToReviewWords, figure: `${tradesToReview}`, to: TRADES_PATH }] : []),
    ...(noManager.length > 0 ? [{ ...noManagerJob(noManager), to: COMMISSIONER_INVITES_PATH }] : []),
  ];
}

/** Run the league, on top of the right-hand column (docs/design/approved/home/1440-commissioner.png;
 *  S12.17): for whoever runs the league, what needs him now, each line but the line-ups' opening
 *  where it is done, the panel with no link of its own; and in a league with no commissioner, for every manager in it, the
 *  same jobs as plain lines and the ask to be commissioner (spec/01 S01.2). */
export function RunLeague({ league, seam, now, askToRun }: { league: LeagueSummary; seam: HomeSeam; now: number; askToRun: LeagueHome["askToRun"] }) {
  const ask = seam.useAskToRun();
  if (!league.powers.runs && askToRun === null) return null;
  return (
    <Panel title={RUN_LEAGUE_TITLE}>
      <Jobs league={league} seam={seam} now={now} />
      {askToRun !== null && (
        <div className="flex flex-col gap-2 px-3 py-2">
          <AskToRun leagueId={league.leagueId} {...askToRun} ask={ask} />
        </div>
      )}
    </Panel>
  );
}

/** One line of the panel, as Before the draft's too (S12.80). */
export const LINE = "flex min-h-tap items-center justify-between gap-3 px-3 lg:min-h-8";
const Figure = ({ children }: { children: string }) => <span className="font-bold text-event">{children}</span>;

function Jobs({ league, seam, now }: { league: LeagueSummary; seam: HomeSeam; now: number }) {
  const held = seam.useRunLeagueJobs(league.leagueId, now);
  if (held === undefined) return <Loading className="px-3 py-2">{runLeagueLoadingWords}</Loading>;
  // A manager who doesn't run it reads the jobs, never a way into the pages he can't open (S01.2).
  const jobs = jobsOf(held).map((job) => (league.powers.runs ? job : { label: job.label, figure: job.figure }));
  if (jobs.length === 0) return <PanelNote>{nothingNeedsYouWords}</PanelNote>;
  return (
    <ul aria-label={runLeagueJobsLabel}>
      {jobs.map(({ label, figure, to, hash }) => (
        <li key={label} className="border-b border-panel-rule">
          {to === undefined ? (
            <span className={LINE}>
              {label} <Figure>{figure}</Figure>
            </span>
          ) : (
            <Link to={to} hash={hash} className={`${LINE} hover:bg-stepper`}>
              {label} <Figure>{figure}</Figure>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
