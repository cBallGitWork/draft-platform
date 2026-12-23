import { useId, useState, type FormEvent } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { dateWords } from "../shared/when/words";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { PANEL_BODY, Panel, PanelNote, Problem } from "../ui/Panel";
import { PickButton, PickRow } from "../ui/PickRow";
import { standingOf, type Invite } from "./inviteStanding";
import type { InvitesPageData, JoiningSeam } from "./seam";
import { TeamSelect, useTeamChoice } from "./TeamChoice";
import { emailInvitesWords, emailWord, inviteColumns, newTeamWords, noInvitesWords } from "./words";

const WIDTHS: Partial<Record<keyof typeof inviteColumns, string>> = { team: "lg:w-39", sent: "lg:w-34", expires: "lg:w-34", standing: "lg:w-40" };
/** The day it was sent is the desk's only: a phone's row has no room, and its panel says it. */
const cellOf = (column: keyof typeof inviteColumns) => `${cellClassOf(true, column === "sent")} ${WIDTHS[column] ?? ""}`;

/** spec/13, Joining: each emailed invite, whose row opens it, over inviting another person by email
 *  to a team with no manager or a new one. */
export function EmailInvites({
  page,
  joining,
  team,
  now,
  picked,
  onPick,
}: {
  page: InvitesPageData;
  joining: JoiningSeam;
  team?: Id<"teams">;
  now: number;
  picked: string | undefined;
  onPick: (inviteId: string) => void;
}) {
  return (
    <Panel title={emailInvitesWords.title} aside={<span className="text-soft">{page.invites.length}</span>}>
      {page.invites.length === 0 ? (
        <PanelNote edge="b">{noInvitesWords}</PanelNote>
      ) : (
        <div className="p-2">
          <table aria-label={emailInvitesWords.title} className="w-full border-collapse">
            <ColumnHeads columns={inviteColumns} classOf={cellOf} unseen={["standing"]} />
            <tbody>
              {page.invites.map((invite) => (
                <InviteRow key={invite.inviteId} invite={invite} now={now} picked={invite.inviteId === picked} onPick={() => onPick(invite.inviteId)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <SendInvite page={page} joining={joining} team={team} />
    </Panel>
  );
}

function InviteRow({ invite, now, picked, onPick }: { invite: Invite; now: number; picked: boolean; onPick: () => void }) {
  const { short, needsYou, over } = standingOf(invite, now);
  const quiet = over ? "text-muted" : "text-soft";
  const ink = over ? "text-muted" : "";
  return (
    <PickRow picked={picked}>
      <th scope="row" className={`${cellOf("email")} ${ink} wrap-anywhere`}>
        <PickButton picked={picked} onPick={onPick}>
          {invite.email}
        </PickButton>
      </th>
      <td className={`${cellOf("team")} ${ink}`}>{invite.teamName ?? newTeamWords}</td>
      <td className={`${cellOf("sent")} ${quiet}`}>{dateWords(invite.sentAt)}</td>
      <td className={`${cellOf("expires")} ${ink}`}>{dateWords(invite.expiresAt)}</td>
      <td className={`${cellOf("standing")} ${needsYou ? "text-event" : quiet}`}>{short}</td>
    </PickRow>
  );
}

function SendInvite({ page, joining, team }: { page: InvitesPageData; joining: JoiningSeam; team?: Id<"teams"> }) {
  const [email, setEmail] = useState("");
  const choice = useTeamChoice(page, team);
  const { busy, problem, run } = useChange();
  const { teamId } = choice;
  const emailId = useId();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (teamId === undefined) return;
    if (await run(() => joining.invite(page.leagueId, email, teamId))) setEmail("");
  }
  return (
    <>
      <Problem problem={problem} />
      <form onSubmit={(event) => void send(event)} className={`${PANEL_BODY} lg:flex-row lg:items-end lg:gap-3`}>
        <span className="flex flex-col gap-1">
          <label htmlFor={emailId} className="text-soft">
            {emailWord}
          </label>
          <input
            id={emailId}
            type="email"
            required
            value={email}
            placeholder={emailInvitesWords.box}
            onChange={(event) => setEmail(event.target.value)}
            className="text-box lg:min-h-8 lg:w-80"
          />
        </span>
        <TeamSelect label={inviteColumns.team.short} choice={choice} className="lg:w-60" />
        <button type="submit" disabled={busy || teamId === undefined} className="action self-start lg:min-h-8 lg:self-auto">
          {emailInvitesWords.send}
        </button>
      </form>
    </>
  );
}
