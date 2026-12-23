import type { Id } from "../../convex/_generated/dataModel";
import { Loading, Notice, PAGE_STACK, PageSection, PANEL_COLUMNS } from "../ui/Panel";
import { BackToLeagues } from "../leagues/LeagueLinks";
import { EmailInvites } from "./EmailInvites";
import { InviteLinkPanel } from "./InviteLinkPanel";
import { RequestsPanel } from "./RequestsPanel";
import { TeamsPanel } from "./TeamsPanel";
import type { InvitesPageData, JoiningSeam } from "./seam";
import { INVITES_TITLE, invitesCutWords, loadingWords, notYoursWords, requestsCutWords, waitingStrip } from "./words";

/** An invite past the day's emails, not yet taken up. */
const waitsForTomorrow = (invite: InvitesPageData["invites"][number]) =>
  invite.delivery === "waiting" && invite.joinedTeamName === null && invite.couldNotJoin === null;

/** A league's invites and join requests (spec/13 Joining, spec/15 Joining a league), for its
 *  runners: invite by email, the invite link, the requests it made, and the teams.
 *  `team` is the one a new invite is first set to. `inSection` under the Commissioner section's title plate, which names the page and its league, so its own is left off. */
export function InvitesPage({ leagueId, joining, team, inSection = false }: { leagueId: string; joining: JoiningSeam; team?: Id<"teams">; inSection?: boolean }) {
  const page = joining.useInvitesPage(leagueId);
  const waiting = page?.invites.filter(waitsForTomorrow).length ?? 0;
  const notices = (
    <>
      {page === undefined && <Loading className="px-3 py-2">{loadingWords}</Loading>}
      {page === null && (
        <p className="flex flex-wrap items-center gap-4 px-3 py-2 text-muted">
          {notYoursWords}
          <BackToLeagues />
        </p>
      )}
      {waiting > 0 && <Notice>{waitingStrip(waiting)}</Notice>}
      {page?.invitesCut && <Notice>{invitesCutWords}</Notice>}
      {page?.requestsCut && <Notice>{requestsCutWords}</Notice>}
    </>
  );

  return (
    <div className={PAGE_STACK}>
      {inSection ? (
        notices
      ) : (
        <PageSection title={INVITES_TITLE} className="bg-panel">
          {page && <p className="px-3 py-2 text-lead font-semibold">{page.leagueName}</p>}
          {notices}
        </PageSection>
      )}
      {page && (
        <div className={PANEL_COLUMNS}>
          <EmailInvites page={page} joining={joining} team={team} />
          <div className="flex flex-col gap-2">
            <InviteLinkPanel page={page} joining={joining} />
            <RequestsPanel page={page} joining={joining} />
            <TeamsPanel page={page} />
          </div>
        </div>
      )}
    </div>
  );
}
