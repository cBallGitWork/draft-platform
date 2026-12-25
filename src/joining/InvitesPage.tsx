import { useRef, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { BackToLeagues, LeagueHeading } from "../leagues/LeagueLinks";
import { useNowEachMinute } from "../shared/useMinute";
import { Loading, Notice, PAGE_STACK, PageSection } from "../ui/Panel";
import { EmailInvites } from "./EmailInvites";
import { InviteLinkPanel } from "./InviteLinkPanel";
import { InvitePanel } from "./InvitePanel";
import { RequestPanel } from "./RequestPanel";
import { RequestsPanel } from "./RequestsPanel";
import type { InvitesPageData, JoiningSeam } from "./seam";
import { TeamsPanel } from "./TeamsPanel";
import { INVITES_TITLE, invitesCutWords, loadingWords, notYoursWords, requestsCutWords, waitingStrip } from "./words";

/** An invite past the day's emails, not yet taken up. */
const waitsForTomorrow = (invite: InvitesPageData["invites"][number]) =>
  invite.delivery === "waiting" && invite.joinedTeamName === null && invite.couldNotJoin === null;

/** A league's invites and join requests (spec/13 Joining, spec/15 Joining a league), for its
 *  runners, laid out as docs/design/approved/commissioner-invites: the requests and the emailed
 *  invites, and beside them the picked one, the invite link and the teams. `team` is the one a new
 *  invite is first set to. `inSection` under the Commissioner section's title plate, which names
 *  the page and its league, so its own is left off. */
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
          {page && <LeagueHeading name={page.leagueName} />}
          {notices}
        </PageSection>
      )}
      {page && <Invites page={page} joining={joining} team={team} />}
    </div>
  );
}

function Invites({ page, joining, team }: { page: InvitesPageData; joining: JoiningSeam; team?: Id<"teams"> }) {
  // The first request opens with the page. Once it is answered nothing is open until another is
  // picked, so a second press on Approve never lets in whoever was next.
  const [picked, pick] = useState<string | undefined>(page.requests[0]?.requestId);
  const lists = useRef<HTMLDivElement>(null);
  // An invite that lapses while the page is open shows as expired.
  const now = useNowEachMinute();
  const request = page.requests.find(({ requestId }) => requestId === picked);
  const invite = page.invites.find(({ inviteId }) => inviteId === picked);
  /** One answered or cancelled takes its panel with it, so the focus goes back to the lists. */
  function gone() {
    pick(undefined);
    lists.current?.focus();
  }
  return (
    <div className="grid items-start gap-2 lg:grid-cols-commissioner-invites">
      <div ref={lists} tabIndex={-1} className="flex min-w-0 flex-col gap-2">
        <RequestsPanel requests={page.requests} picked={picked} onPick={pick} />
        <EmailInvites page={page} joining={joining} team={team} now={now} picked={picked} onPick={pick} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {request !== undefined && <RequestPanel key={request.requestId} request={request} page={page} joining={joining} onGone={gone} />}
        {invite !== undefined && <InvitePanel key={invite.inviteId} invite={invite} now={now} joining={joining} onGone={gone} />}
        <InviteLinkPanel page={page} joining={joining} />
        <TeamsPanel page={page} />
      </div>
    </div>
  );
}
