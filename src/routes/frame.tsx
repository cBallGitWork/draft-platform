import type { ComponentType, ReactNode } from "react";
import { createRoute, redirect } from "@tanstack/react-router";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { CurrentLeague } from "./CurrentLeague";
import { DraftPage } from "../draft/DraftPage";
import { commissionerMenuWords } from "../frame/words";
import { GameweeksRoute } from "../gameweeks/GameweeksRoute";
import { InvitesPage } from "../joining/InvitesPage";
import { invitesSearchOf } from "../joining/paths";
import { DeleteLeaguePanel } from "../leagues/LeagueDeletion";
import { SettingsPage } from "../leagueSettings/SettingsPage";
import { SquadsPage } from "../squads/SquadsPage";
import {
  COMMISSIONER_INVITES_PATH,
  COMMISSIONER_PATH,
  COMMISSIONER_SETTINGS_PATH,
  COMMISSIONER_SQUADS_PATH,
  DRAFT_PATH,
  HOME_CALENDAR_PATH, HOME_NEWS_PATH, HOME_PATH, MATCHUP_PATH, MY_TEAM_FIXTURES_PATH, MY_TEAM_PATH, MY_TEAM_SETTINGS_PATH, MY_TEAM_SQUAD_PATH, MY_TEAM_TRANSACTIONS_PATH, PREMIER_LEAGUE_PATH, SCOUTING_PATH, TABLE_PATH, TRADES_NEW_PATH, TRADES_PATH } from "../frame/menu";
import { CalendarPage } from "../home/CalendarPage";
import { HomePage } from "../home/HomePage";
import { NewsPage } from "../home/NewsPage";
import { recapSearchOf, RECAP_PATH } from "../home/paths";
import { RecapPage } from "../home/Recap";
import { MatchupPage } from "../matchup/MatchupPage";
import { matchupSearchOf } from "../matchup/paths";
import { FixturesPage } from "../myTeam/FixturesPage";
import { SquadPage } from "../myTeam/SquadPage";
import { tacticsSearchOf } from "../myTeam/tactics/paths";
import { TacticsPage } from "../myTeam/tactics/TacticsPage";
import { TransactionsPage } from "../myTeam/TransactionsPage";
import { TeamSettingsPage } from "../myTeam/SettingsPage";
import { MatchPage } from "../premierLeague/MatchPage";
import { footballSearchOf, MATCH_ROUTE, matchSearchOf } from "../premierLeague/paths";
import { PremierLeaguePage } from "../premierLeague/PremierLeaguePage";
import { ScoutingPage } from "../scouting/ScoutingPage";
import { ScoringPanels } from "../scoring/ScoringPanels";
import { tableSearchOf } from "../table/paths";
import { TablePage } from "../table/TablePage";
import { NewOfferPage } from "../trades/NewOfferPage";
import { OffersPage } from "../trades/OffersPage";
import { newOfferSearchOf, offersSearchOf } from "../trades/paths";
import { NEWS_TITLE, RECAP_TAB_TITLE } from "../home/words";
import { MATCH_TITLE, PREMIER_LEAGUE_TITLE } from "../premierLeague/words";
import { menuWords } from "../shared/words";
import { PAGE_STACK, PageSection } from "../ui/Panel";
import { CODE_DIGITS, LANDING_PATH, currentRunnersOnly, frameRoute, titled, type ShellContext } from "./root";

// The pages under root.tsx's frameRoute, for anyone in a league, in its frame: every menu page but
// Mail, whose route is with the league pages (leaguePages.tsx). Each league page is the current
// league's (CurrentLeague.tsx), so a switch to another league starts it afresh.

// A signed-in manager lands on My team (spec/12).
const landingRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: LANDING_PATH,
  beforeLoad: () => {
    throw redirect({ to: MY_TEAM_PATH });
  },
});

/** The seams of the current league's pages that take only the league and their seam. */
type LeaguePageSeams = Pick<ShellContext, "home" | "scouting" | "myTeam" | "draft" | "trades">;

/** A page of the current league's at `path`, for anyone in it, named `title` in the browser tab:
 *  `Page` is given the league the app is in and its seam from the context. */
function leaguePage<Seam extends keyof LeaguePageSeams, Path extends string>(
  path: Path,
  title: string,
  seam: Seam,
  Page: ComponentType<{ league: LeagueSummary; seam: LeaguePageSeams[Seam] }>,
) {
  const route = createRoute({
    getParentRoute: () => frameRoute,
    path,
    head: titled(title),
    component: function LeaguePage() {
      const context = route.useRouteContext();
      return <CurrentLeague session={context.session} page={(league) => <Page league={league} seam={context[seam]} />} />;
    },
  });
  return route;
}

// The league's table and fixtures (#33), and the Scoring tab its address can open (S12.19).
const tableRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: TABLE_PATH,
  head: titled(menuWords.table),
  validateSearch: tableSearchOf,
  component: function Table() {
    const { session, table, scoring, patches } = tableRoute.useRouteContext();
    const { tab } = tableRoute.useSearch();
    return <CurrentLeague session={session} page={(league) => <TablePage league={league} seam={table} scoring={<ScoringPanels reads={{ scoring, patches }} />} asked={tab} />} />;
  },
});
const homeRoute = leaguePage(HOME_PATH, menuWords.home, "home", HomePage); // League home (#387)
const homeNewsRoute = leaguePage(HOME_NEWS_PATH, NEWS_TITLE, "home", NewsPage); // League home's News tab (#1356)
const homeCalendarRoute = leaguePage(HOME_CALENDAR_PATH, menuWords.calendar, "home", CalendarPage); // League home's Calendar tab (#2683)
const scoutingRoute = leaguePage(SCOUTING_PATH, menuWords.scouting, "scouting", ScoutingPage); // Scouting's players list (#373)
// The draft room (#1098): its menu tab leaves once the draft is over, and its address still opens it.
const draftRoute = leaguePage(DRAFT_PATH, menuWords.draft, "draft", DraftPage);

// My team's Tactics tab (#14), where a manager lands: his own team's lineup on the pitch, with the
// player the address names selected (#1008).
const myTeamTacticsRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: MY_TEAM_PATH,
  head: titled(menuWords.tactics),
  validateSearch: tacticsSearchOf,
  component: function Tactics() {
    const { session, myTeam } = myTeamTacticsRoute.useRouteContext();
    const { player } = myTeamTacticsRoute.useSearch();
    return <CurrentLeague session={session} page={(league) => <TacticsPage league={league} seam={myTeam} selected={player} />} />;
  },
});
const myTeamSquadRoute = leaguePage(MY_TEAM_SQUAD_PATH, menuWords.squad, "myTeam", SquadPage); // #364
const myTeamFixturesRoute = leaguePage(MY_TEAM_FIXTURES_PATH, menuWords.fixtures, "myTeam", FixturesPage); // #365
const myTeamTransactionsRoute = leaguePage(MY_TEAM_TRANSACTIONS_PATH, menuWords.transactions, "myTeam", TransactionsPage); // #366
const myTeamSettingsRoute = leaguePage(MY_TEAM_SETTINGS_PATH, menuWords.settings, "myTeam", TeamSettingsPage); // #3419

// The matchup (#34), for anyone in the league: a team's head-to-head in a gameweek, the manager's
// own in the latest begun unless the address names another.
const matchupRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: MATCHUP_PATH,
  head: titled(menuWords.matchup),
  validateSearch: matchupSearchOf,
  component: function MatchupScreen() {
    const { session, matchup } = matchupRoute.useRouteContext();
    const { team, gameweek, game } = matchupRoute.useSearch();
    return <CurrentLeague session={session} page={(league) => <MatchupPage league={league} seam={matchup} asked={{ teamId: team, gameweek, game }} />} />;
  },
});

// League home's weekly recap, whole (#387), opened by Read the recap. With no gameweek named it is
// the league's latest, so the recap's own address, shared or bookmarked, opens it (#1967).
const recapRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: RECAP_PATH,
  head: titled(RECAP_TAB_TITLE),
  validateSearch: recapSearchOf,
  component: function RecapScreen() {
    const { session, home } = recapRoute.useRouteContext();
    const { gameweek } = recapRoute.useSearch();
    return <CurrentLeague session={session} page={(league) => <RecapPage league={league} seam={home} gameweek={gameweek} />} />;
  },
});

// The Premier League section (#49), for anyone in a league: the real competition, the same for all.
const premierLeagueRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: PREMIER_LEAGUE_PATH,
  head: titled(PREMIER_LEAGUE_TITLE),
  validateSearch: footballSearchOf,
  component: function PremierLeague() {
    const { gameweek } = premierLeagueRoute.useSearch();
    return <PremierLeaguePage seam={premierLeagueRoute.useRouteContext({ select: (context) => context.premierLeague })} asked={gameweek} />;
  },
});

// A real match's page (#45; spec/10, The match page), for anyone in a league, opened from the
// Premier League's fixtures and a player's status on the matchup. A code that isn't a number names no match, so it goes to them.
const matchRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: MATCH_ROUTE,
  head: titled(MATCH_TITLE),
  validateSearch: matchSearchOf,
  beforeLoad: ({ params }) => {
    if (!CODE_DIGITS.test(params.fixtureCode)) throw redirect({ to: PREMIER_LEAGUE_PATH });
  },
  component: function Match() {
    const { session, premierLeague } = matchRoute.useRouteContext();
    const { fixtureCode } = matchRoute.useParams();
    const { player } = matchRoute.useSearch();
    const code = Number(fixtureCode);
    return (
      <CurrentLeague
        session={session}
        page={(league) => <MatchPage league={league} seam={premierLeague} fixtureCode={code} picked={player} isAdmin={session.signedIn && session.isAdmin} />}
        // Keyed by the match as well as the league, so going to another match starts afresh too.
        keyOf={(league) => `${league.leagueId}/${code}`}
      />
    );
  },
});

// Trades (#383; docs/design/approved/trades): the Offers tab, with the offer or trade in review the
// address names selected, as a Mail letter's link opens it; and New offer, which a counter opens
// filled with the offer it answers, and a player card's Offer a trade with him asked for (#1027).
const tradesRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: TRADES_PATH,
  head: titled(menuWords.trades),
  validateSearch: offersSearchOf,
  component: function Offers() {
    const { session, trades } = tradesRoute.useRouteContext();
    const { offer } = tradesRoute.useSearch();
    return <CurrentLeague session={session} page={(league) => <OffersPage league={league} seam={trades} asked={offer} />} />;
  },
});
const newOfferRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: TRADES_NEW_PATH,
  head: titled(menuWords.newOffer),
  validateSearch: newOfferSearchOf,
  component: function NewOffer() {
    const { session, trades } = newOfferRoute.useRouteContext();
    const { counter, team, player } = newOfferRoute.useSearch();
    return (
      <CurrentLeague session={session} page={(league) => <NewOfferPage league={league} seam={trades} counter={counter} asked={{ team, player }} />} />
    );
  },
});

/** A tab of the Commissioner section (S12.18), for whoever runs the league the app is in: `page`
 *  draws it for that league from the context, under the section's one title plate, which holds its
 *  tabs and names the league (docs/design/approved/commissioner-gameweeks). */
function commissionerPage<Path extends string>(path: Path, title: string, page: (league: LeagueSummary, context: ShellContext) => ReactNode) {
  const route = createRoute({
    getParentRoute: () => frameRoute,
    path,
    head: titled(title),
    beforeLoad: currentRunnersOnly,
    component: function CommissionerPage() {
      const context = route.useRouteContext();
      return <CurrentLeague session={context.session} page={(league) => <CommissionerSection league={league}>{page(league, context)}</CommissionerSection>} />;
    },
  });
  return route;
}

function CommissionerSection({ league, children }: { league: LeagueSummary; children: ReactNode }) {
  return (
    <PageSection title={commissionerMenuWords.commissioner} aside={<span className="self-center text-soft">{league.name}</span>} className={PAGE_STACK}>
      {children}
    </PageSection>
  );
}

const commissionerGameweeksRoute = commissionerPage(COMMISSIONER_PATH, commissionerMenuWords.gameweeks, (league, { gameweeks }) => (
  <GameweeksRoute league={league} seam={gameweeks} settingsPath={COMMISSIONER_SETTINGS_PATH} inSection />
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
          <CommissionerSection league={league}>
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

export const frameChildren = [
  landingRoute,
  homeRoute,
  homeNewsRoute,
  homeCalendarRoute,
  recapRoute,
  tableRoute,
  scoutingRoute,
  draftRoute,
  myTeamTacticsRoute,
  myTeamSquadRoute,
  myTeamFixturesRoute,
  myTeamTransactionsRoute,
  myTeamSettingsRoute,
  matchupRoute,
  premierLeagueRoute,
  matchRoute,
  tradesRoute,
  newOfferRoute,
  commissionerGameweeksRoute,
  commissionerInvitesRoute,
  commissionerSquadsRoute,
  commissionerSettingsRoute,
];
