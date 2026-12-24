import { useId, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { Choice } from "../ui/Choice";
import { Confirm } from "../ui/Confirm";
import { MoreLink } from "../ui/MoreLink";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import type { SquadsSeam, SquadWithWarnings } from "./seam";
import {
  AUTO_TEAM_STATES,
  autoTeamLabel,
  autoTeamStateWords,
  emailLabel,
  inviteManagerWords,
  MANAGER_TITLE,
  managersSwitchWords,
  noManagerWords,
  removeWords,
  untilHandedOnWords,
} from "./words";

/** The picked team's manager: Away mode, and removing them, after a confirm (spec/13, Leaving); the
 *  team stays. With none, the way to `invite` one instead. */
export function ManagerPanel({
  leagueId,
  seam,
  squad,
  invite,
}: {
  leagueId: Id<"leagues">;
  seam: SquadsSeam;
  squad: SquadWithWarnings;
  invite: { to: string; search: Record<string, unknown> };
}) {
  const { busy, problem, run } = useChange();
  const [confirming, setConfirming] = useState(false);
  const { teamId, teamName, managerName, managerEmail } = squad;
  const who = managerName ?? managerEmail;
  return (
    <Panel title={MANAGER_TITLE}>
      <PanelFacts
        facts={[
          [teamName, who ?? <span className="text-event">{noManagerWords}</span>],
          ...(managerEmail === null ? [] : [[emailLabel, managerEmail] as const]),
        ]}
      />
      <Problem problem={problem} />
      <div className={PANEL_BODY}>
        <AwayMode squad={squad} busy={busy} onSwitch={(on) => void run(() => seam.switchAutoTeam(leagueId, teamId, on))} />
        {who === null || managerEmail === null ? (
          <MoreLink {...invite} className="self-start lg:min-h-row">
            {inviteManagerWords}
          </MoreLink>
        ) : confirming ? (
          <Confirm
            question={removeWords.confirm(who, teamName)}
            yes={removeWords.yes}
            no={removeWords.no}
            busy={busy}
            onYes={() => void run(() => seam.removeManager(leagueId, teamId, managerEmail))}
            onNo={() => setConfirming(false)}
          />
        ) : (
          <button type="button" disabled={busy} onClick={() => setConfirming(true)} className="danger-action self-start lg:min-h-row lg:px-3">
            {removeWords.button(who)}
          </button>
        )}
      </div>
    </Panel>
  );
}

/** The team's Away mode, Off or On (spec/09): the commissioner switches it with no end gameweek, as
 *  only its manager names one. A team with no manager is locked On until it is handed on; a
 *  manager's own switch says whose it is, and until when. */
function AwayMode({ squad: { managerEmail, autoTeam }, busy, onSwitch }: { squad: SquadWithWarnings; busy: boolean; onSwitch: (on: boolean) => void }) {
  const name = useId();
  const note = managerEmail === null ? untilHandedOnWords : autoTeam.byManager ? managersSwitchWords(autoTeam.endsAfter) : null;
  return (
    <>
      <Choice
        label={autoTeamLabel}
        name={name}
        options={AUTO_TEAM_STATES}
        words={autoTeamStateWords}
        chosen={autoTeam.on ? "on" : "off"}
        disabled={managerEmail === null || busy}
        onChoose={(state) => onSwitch(state === "on")}
      />
      {note !== null && <span className="text-soft">{note}</span>}
    </>
  );
}
