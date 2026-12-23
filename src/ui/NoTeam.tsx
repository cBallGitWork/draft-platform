import { noTeamWords } from "../shared/words";
import { PageSection, PanelNote } from "./Panel";

/** A page for a viewer who runs no team in the league: its title, and saying so. `className` is the
 *  caller's own width. */
export function NoTeam({ title, className }: { title: string; className?: string }) {
  return (
    <PageSection title={title} className={className === undefined ? "bg-panel" : `${className} bg-panel`}>
      <PanelNote>{noTeamWords}</PanelNote>
    </PageSection>
  );
}
