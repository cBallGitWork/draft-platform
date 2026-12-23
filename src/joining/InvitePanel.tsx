import { useChange } from "../shared/useChange";
import { dateWords } from "../shared/when/words";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import { standingOf, type Invite } from "./inviteStanding";
import type { JoiningSeam } from "./seam";
import { emailInvitesWords, inviteColumns, newTeamWords } from "./words";

/** The picked emailed invite: resent or cancelled until the person signs in (spec/13, Joining).
 *  `onGone` once it is cancelled. */
export function InvitePanel({ invite, now, joining, onGone }: { invite: Invite; now: number; joining: JoiningSeam; onGone: () => void }) {
  const { busy, problem, run } = useChange();
  const { more, needsYou, ended } = standingOf(invite, now);
  async function cancel() {
    if (await run(() => joining.cancelInvite(invite.inviteId))) onGone();
  }
  return (
    <Panel title={<span className="wrap-anywhere">{invite.email}</span>}>
      <PanelFacts
        facts={[
          [inviteColumns.team.short, invite.teamName ?? newTeamWords],
          [inviteColumns.sent.short, dateWords(invite.sentAt)],
          [inviteColumns.expires.short, dateWords(invite.expiresAt)],
        ]}
      />
      <Problem problem={problem} />
      <div className={PANEL_BODY}>
        {more !== null && <p className={needsYou ? "text-event" : "text-soft"}>{more}</p>}
        {!ended && (
          <span className="flex flex-wrap gap-2">
            {invite.delivery !== "waiting" && (
              <button type="button" disabled={busy} onClick={() => void run(() => joining.resendInvite(invite.inviteId))} className="action lg:min-h-8">
                {emailInvitesWords.resend}
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => void cancel()} className="secondary-action lg:min-h-8 lg:px-3">
              {emailInvitesWords.cancel}
            </button>
          </span>
        )}
      </div>
    </Panel>
  );
}
