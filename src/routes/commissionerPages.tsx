import type { ReactNode } from "react";
import { createRoute } from "@tanstack/react-router";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { CurrentLeague } from "./CurrentLeague";
import { COMMISSIONER_INVITES_PATH, COMMISSIONER_PATH, COMMISSIONER_SETTINGS_PATH, COMMISSIONER_SQUADS_PATH } from "../frame/menu";
import { commissionerMenuWords } from "../frame/words";
import { GameweeksRoute } from "../gameweeks/GameweeksRoute";
import { InvitesPage } from "../joining/InvitesPage";
import { invitesSearchOf } from "../joining/paths";
import { DeleteLeaguePanel } from "../leagues/LeagueDeletion";
import { SettingsPage } from "../leagueSettings/SettingsPage";
import { SquadsPage } from "../squads/SquadsPage";
import { PAGE_STACK, PageSection } from "../ui/Panel";
import { currentRunnersOnly, frameRoute, titled, type ShellContext } from "./root";

// The Commissioner section's tabs (S12.18), under root.tsx's frameRoute with the other frame pages
// (frame.tsx), for whoever runs the league the app is in.

/** A tab of the Commissioner section (S12.18), for whoever runs the league the app is in: `page`
 *  draws it for that league from the context, under the section's one title plate, which holds its
 *  tabs (docs/design/approved/commissioner-gameweeks); the league's name is in the menu above it. */
function commissionerPage<Path extends string>(path: Path, title: string, page: (league: LeagueSummary, context: ShellContext) => ReactNode) {
  const route = createRoute({
    getParentRoute: () => frameRoute,
    path,
    head: titled(title),
    beforeLoad: currentRunnersOnly,
    component: function CommissionerPage() {
      const context = route.useRouteContext();
      return <CurrentLeague session={context.session} page={(league) => <CommissionerSection>{page(league, context)}</CommissionerSection>} />;
    },
  });
  return route;
}

function CommissionerSection({ children }: { children: ReactNode }) {
  return (
    <PageSection title={commissionerMenuWords.commissioner} className={PAGE_STACK}>
      {children}
    </PageSection>
  );
}

const commissionerGameweeksRoute = commissionerPage(COMMISSIONER_PATH, commissionerMenuWords.gameweeks, (league, { gameweeks }) => (
  <GameweeksRoute league={league} seam={gameweeks} settingsPath={COMMISSIONER_SETTINGS_PATH} inSection claimsLink />
));
// The address can name the team a new invite is first set to (Squads' "Invite a manager").
const commissionerInvitesRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: COMMISSIONER_INVITES_PATH,
  head: titled(commissionerMenuWords.invites),
  validateSearch: invitesSearchOf,
  beforeLoad: currentRunnersOnly,
  component: function CommissionerInvites() {
    const { session, joining } = commissionerInvitesRoute.useRouteContext();
    const { team } = commissionerInvitesRoute.useSearch();
    return (
      <CurrentLeague
        session={session}
        page={(league) => (
          <CommissionerSection>
            <InvitesPage leagueId={league.leagueId} joining={joining} team={team} inSection />
          </CommissionerSection>
        )}
      />
    );
  },
});
const commissionerSquadsRoute = commissionerPage(COMMISSIONER_SQUADS_PATH, commissionerMenuWords.squads, (league, { squads }) => (
  <SquadsPage league={league} seam={squads} inSection />
));
const commissionerSettingsRoute = commissionerPage(COMMISSIONER_SETTINGS_PATH, commissionerMenuWords.settings, (league, { leagueSettings, leagues }) => (
  <SettingsPage league={league} seam={leagueSettings} inCurrentLeague inSection foot={<DeleteLeaguePanel league={league} deleteLeague={leagues.deleteLeague} />} />
));

export const commissionerChildren = [commissionerGameweeksRoute, commissionerInvitesRoute, commissionerSquadsRoute, commissionerSettingsRoute];
