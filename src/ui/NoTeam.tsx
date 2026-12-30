import type { ReactNode } from "react";
import { noTeamWords } from "../shared/words";
import { PageSection, PanelNote } from "./Panel";

/** A page for a viewer who runs no team in the league: its title, and saying so, with what he can
 *  do about it, if anything, under that. `className` is the caller's own width. */
export function NoTeam({ title, className, children }: { title: string; className?: string; children?: ReactNode }) {
  return (
    <PageSection title={title} className={className === undefined ? "bg-panel" : `${className} bg-panel`}>
      <PanelNote>{noTeamWords}</PanelNote>
      {children}
    </PageSection>
  );
}
