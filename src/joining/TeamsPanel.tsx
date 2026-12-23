import { Panel } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import type { InvitesPageData } from "./seam";
import { teamsWords } from "./words";

/** How many teams the league has of the most it takes, and which have no manager. */
export function TeamsPanel({ page: { teams, maxTeams } }: { page: InvitesPageData }) {
  const free = teams.filter(({ managerEmail }) => managerEmail === null);
  return (
    <Panel title={teamsWords.title}>
      <PanelFacts
        facts={[
          [
            teamsWords.title,
            <span className="text-soft">
              <span className="font-bold text-figure">{teams.length}</span>
              {teamsWords.ofMost(maxTeams)}
            </span>,
          ],
          ...(free.length === 0 ? [] : [[teamsWords.noManager, free.map(({ name }) => name).join(", ")] as const]),
        ]}
      />
    </Panel>
  );
}
