import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { playerCardPath } from "../../playerCard/paths";
import { useMinute } from "../../shared/useMinute";
import { Loading, Panel } from "../../ui/Panel";
import type { MyScouts, ScoutsSeam } from "./seam";
import {
  backFromWords,
  earlierReportWords,
  freeScoutWords,
  loadingScoutsWords,
  minutesLeftWords,
  outOnWords,
  playerLeftWords,
  readNamedLabel,
  readWords,
  reportsListLabel,
  reportInOnWords,
  reportInSoonWords,
  scoutNumberWords,
  SCOUTS_TITLE,
  scoutsOutWords,
} from "./words";

/** One of the team's reports, as `mine` reads it. */
export type TeamReport = MyScouts["reports"][number];
/** A scout back: with his report, or from a player who left the Premier League. */
type Back = { sentAt: number } & ({ report: TeamReport } | { left: MyScouts["left"][number] });

const ROW = "flex min-h-tap items-center gap-2 border-t border-panel-rule px-3 lg:min-h-row";

/** The team's scouts on Scouting (spec/19, Scouts; Craig, 6 Nov 2026, on #375; the approved
 *  Scouting picture): a row for each scout, out on a player with the time left, back with a report
 *  in or from a player who left the Premier League, or free, then the team's other reports, newest
 *  first. **Read ›** opens one (`read`). Nothing
 *  for someone who runs no team. */
export function ScoutsPanel({
  leagueId,
  seam,
  read,
  linked,
  linkedOpened,
}: {
  leagueId: Id<"leagues">;
  seam: ScoutsSeam;
  read: (report: TeamReport) => void;
  /** When the report a letter's link names was written (#4137): opened once the reports load. */
  linked?: number;
  linkedOpened?: () => void;
}) {
  const mine = seam.useMyScouts(leagueId);
  useEffect(() => {
    if (linked === undefined || mine === undefined) return;
    linkedOpened?.();
    const report = mine?.reports.find(({ writtenAt }) => writtenAt === linked);
    if (report !== undefined) read(report);
  }, [linked, mine, linkedOpened, read]);
  // Read each minute, so a scout's time left counts down (#1567).
  const now = useMinute();
  if (mine === null) return null;
  if (mine === undefined) {
    return (
      <Panel title={SCOUTS_TITLE}>
        <Loading className="px-3 py-2">{loadingScoutsWords}</Loading>
      </Panel>
    );
  }
  // A scout is free once he is back (Craig, 6 Nov 2026), so the free ones show the newest back: a
  // report in, or a player who left the Premier League while he was out (BG-220).
  const free = Math.max(0, mine.scouts - mine.out.length);
  const back: Back[] = [...mine.reports.map((report) => ({ report, sentAt: report.sentAt })), ...mine.left.map((left) => ({ left, sentAt: left.sentAt }))]
    .toSorted((one, other) => other.sentAt - one.sentAt)
    .slice(0, free);
  const earlier = mine.reports.filter((report) => !back.some((each) => "report" in each && each.report === report));
  return (
    <Panel title={SCOUTS_TITLE} aside={<span className="text-soft">{scoutsOutWords(mine.out.length, mine.scouts)}</span>}>
      <ol aria-label={SCOUTS_TITLE}>
        {Array.from({ length: mine.scouts }, (_, index) => {
          const out = mine.out[index];
          const returned = out === undefined ? back[index - mine.out.length] : undefined;
          return (
            <li key={index} className={ROW}>
              <span className="w-14 shrink-0 text-soft">{scoutNumberWords(index + 1)}</span>
              {out !== undefined ? (
                <>
                  <AboutHim leagueId={leagueId} playerCode={out.playerCode} name={out.name} words={outOnWords(out.name)} />
                  <span className="ml-auto text-right font-semibold text-derived">{reportInSoonWords(minutesLeftWords(out.dueAt - now))}</span>
                </>
              ) : returned !== undefined && "report" in returned ? (
                <>
                  <AboutHim leagueId={leagueId} playerCode={returned.report.playerCode} name={returned.report.name} words={reportInOnWords(returned.report.name)} />
                  <ReadButton report={returned.report} read={read} />
                </>
              ) : returned !== undefined ? (
                <>
                  <AboutHim leagueId={leagueId} playerCode={returned.left.playerCode} name={returned.left.name} words={backFromWords(returned.left.name)} />
                  <span className="ml-auto text-right text-soft">{playerLeftWords}</span>
                </>
              ) : (
                <span className="text-soft">{freeScoutWords}</span>
              )}
            </li>
          );
        })}
      </ol>
      {earlier.length > 0 && (
        <ul aria-label={reportsListLabel}>
          {earlier.map((report) => (
            <li key={`${report.playerCode}-${report.writtenAt}`} className={ROW}>
              <AboutHim leagueId={leagueId} playerCode={report.playerCode} name={report.name} words={earlierReportWords(report.name, report.writtenAt)} />
              <ReadButton report={report} read={read} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** A line about a player (`words`, which say his `name` once), his name in it opening his card. On a
 *  phone a short name still takes a full tap, its room reaching over the words either side. */
function AboutHim({ leagueId, playerCode, name, words }: { leagueId: Id<"leagues">; playerCode: number; name: string; words: string }) {
  const at = words.indexOf(name);
  return (
    <span>
      {words.slice(0, at)}
      <Link to={playerCardPath(leagueId, playerCode)} className="-mx-3 inline-flex min-h-tap items-center px-3 font-semibold lg:mx-0 lg:min-h-0 lg:px-0">
        {name}
      </Link>
      {words.slice(at + name.length)}
    </span>
  );
}

function ReadButton({ report, read }: { report: TeamReport; read: (report: TeamReport) => void }) {
  return (
    <button type="button" onClick={() => read(report)} aria-label={readNamedLabel(report.name, report.writtenAt)} className="ml-auto min-h-tap min-w-tap shrink-0 text-right hover:underline lg:min-h-row">
      {readWords}
    </button>
  );
}
