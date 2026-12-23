import { Panel } from "../ui/Panel";
import type { InvitesPageData } from "./seam";
import { teamsWords } from "./words";

/** The league's teams and who runs each. */
export function TeamsPanel({ page }: { page: InvitesPageData }) {
  return (
    <Panel title={teamsWords.title}>
      <ul aria-label={teamsWords.title}>
        {page.teams.map((team) => (
          <li key={team.teamId} className="border-b border-panel-rule px-3 py-2">
            <span className="block text-lead font-semibold">{team.name}</span>
            <span className="text-muted wrap-anywhere">{team.managerEmail ?? teamsWords.noManager}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
