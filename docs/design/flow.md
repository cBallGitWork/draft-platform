# Flow: how the screens link

**Contents:** [The map](#the-map) · [Screens](#screens) · [Gaps](#gaps)

Every route in `src/routes/` (assembled in `src/routes/router.tsx`) and how a person moves between them, plus the screens the spec
names that have no route yet. Read with [plate.md](plate.md), which is the look. The spec is the
product; this map only draws it. `tests/src/flow.test.ts` fails when a route is missing from the
Screens table, isn't its own box in the map or has no arrow touching it, the table lists a path
the router doesn't have, a file it names is gone, or a Status disagrees with its route
(no route, or built). It doesn't check where arrows go.

## The map

Solid arrows are links and buttons, labelled with their words. Dashed arrows are the router's
redirects, labelled with the reason. Dotted boxes are screens the spec names that aren't routed.
The menu and top bar sit on every frame page, and on the league pages for someone in a league.

```mermaid
flowchart TD
  classDef planned stroke-dasharray: 2 4
  NOTFOUND(["Any unknown path"]) -.->|"not found"| ROOT
  ROOT["Landing, redirects only<br/>/<br/>everyone"]
  SIGNIN["Sign in<br/>/sign-in<br/>visitor"]
  ROOT -.->|"signed out"| SIGNIN
  ROOT -.->|"in no league"| LEAGUES
  ROOT -.->|"in a league"| TEAM
  SIGNIN -.->|"signed in, with ?join"| JOIN
  SIGNIN -.->|"signed in"| ROOT
  SIGNIN -- "Email me a link, then the emailed link" --> ROOT

  subgraph LP["League pages: anyone signed in"]
    LEAGUES["Your leagues<br/>/leagues<br/>manager, commissioner, admin"]
    NEW["Create a league<br/>/leagues/new<br/>admin"]
    MAIL["Mail<br/>/mail<br/>manager, commissioner, admin"]
    INV["Invites and join requests<br/>/leagues/$leagueId/invites<br/>commissioner, admin"]
    JOIN["Join a league<br/>/join/$token<br/>manager, commissioner, admin"]
    GW["Gameweeks<br/>/leagues/$leagueId/gameweeks<br/>commissioner, admin"]
    SQ["Squads<br/>/leagues/$leagueId/squads<br/>commissioner, admin"]
    SC["Player scoring, read only<br/>/leagues/$leagueId/scoring<br/>manager, commissioner, admin"]
    SET["League settings<br/>/leagues/$leagueId/settings<br/>commissioner, admin"]
    ADMIN["Admin dashboard, tab Positions<br/>/admin<br/>admin"]
    ASC["Scoring, a tab of the admin dashboard: the rules editor<br/>/admin/scoring<br/>admin"]
    FEEDS["Feeds, a tab of the admin dashboard<br/>/admin/feeds<br/>admin"]
    AFB["Feedback, a tab of the admin dashboard<br/>/admin/feedback<br/>admin"]
    AAV["Availability, a tab of the admin dashboard<br/>/admin/availability<br/>admin"]
    AGD["Guide, a tab of the admin dashboard<br/>/admin/guide<br/>admin"]
    ACL["Clubs, a tab of the admin dashboard<br/>/admin/clubs<br/>admin"]
    AMA["Matches, a tab of the admin dashboard<br/>/admin/matches<br/>admin"]
    ADG["Dubious goals, a tab of the admin dashboard<br/>/admin/dubious-goals<br/>admin"]
    ASE["Settings, a tab of the admin dashboard<br/>/admin/settings<br/>admin"]
    ATE["Test, a tab of the admin dashboard, on staging only<br/>/admin/test<br/>admin"]
    FB["Feedback<br/>/feedback<br/>manager, commissioner, admin"]
    GUIDE["Guide<br/>/guide<br/>manager, commissioner, admin"]
    ACC["Account<br/>/account<br/>manager, commissioner, admin"]
    PN["Patch notes<br/>/patch-notes<br/>manager, commissioner, admin"]
    CARD["Player card<br/>/leagues/$leagueId/players/$playerCode<br/>manager, commissioner"]
    OTEAMSET["Another team's settings<br/>/leagues/$leagueId/teams/$teamId/settings<br/>admin"]
    OTEAM["Another team's squad, read-only<br/>/leagues/$leagueId/teams/$teamId<br/>manager, commissioner"]
  end
  LP -.->|"signed out (an invite link keeps ?join)"| SIGNIN
  NEW & ADMIN & ASC & FEEDS & AFB & AAV & AGD & ACL & AMA & ADG & ASE & ATE -.->|"not the admin"| LEAGUES
  GW & SQ & SET & INV -.->|"doesn't run it, or it's being deleted"| LEAGUES
  SC & CARD & OTEAM -.->|"not in it, or it's being deleted"| LEAGUES
  LEAGUES -- "Create a league" --> NEW
  LEAGUES -- "Admin dashboard" --> ADMIN
  ADMIN -- "Feeds" --> FEEDS
  FEEDS -- "Positions" --> ADMIN
  ADMIN & FEEDS & AFB & AAV -- "Scoring (tab)" --> ASC
  ASC -- "Positions / Feeds / Feedback / Availability" --> ADMIN & FEEDS & AFB & AAV
  ADMIN & FEEDS -- "Feedback (tab)" --> AFB
  AFB -- "Positions / Feeds" --> ADMIN & FEEDS
  ADMIN & FEEDS & AFB -- "Availability (tab)" --> AAV
  AAV -- "Positions / Feeds / Feedback" --> ADMIN & FEEDS & AFB
  ADMIN & FEEDS & AFB & AAV -- "Guide (tab)" --> AGD
  AGD -- "Positions / Scoring / Feeds / Feedback / Availability" --> ADMIN & ASC & FEEDS & AFB & AAV
  ADMIN & ASC & FEEDS & AFB & AAV & AGD -- "Clubs / Matches / Dubious goals / Settings / Test (tabs)" --> ACL & AMA & ADG & ASE & ATE
  ACL & AMA & ADG & ASE & ATE -- "every other tab" --> ADMIN & ASC & FEEDS & AFB & AAV & AGD
  LEAGUES -- "a row's Gameweeks, Invites and join requests, Squads, League settings (built today; the approved picture has no links on its rows, to-grill: Run the league)" --> GW & INV & SQ & SET
  LEAGUES -- "a row's Player scoring (built today; off the rows in the approved picture)" --> SC
  SC -- "Patch notes" --> PN
  NEW -- "Create the league / Back to your leagues" --> LEAGUES
  GW & SQ & SC & SET & INV -- "Back to your leagues" --> LEAGUES
  ADMIN & ASC & FEEDS & AFB & AAV & AGD & ACL & AMA & ASE & ATE -- "Your leagues (top bar)" --> LEAGUES
  JOIN -- "Your leagues" --> LEAGUES
  INV -- "the invite link, sent outside the app" --> JOIN

  subgraph FR["League frame: signed in and in a league"]
    HOME["Home<br/>/home<br/>manager"]
    RECAP["Recap<br/>/home/recap<br/>manager"]
    NEWS["League home, tab News<br/>/home/news<br/>manager"]
    CAL["League home, tab Calendar<br/>/home/calendar<br/>manager"]
    DRAFT["Draft room<br/>/draft<br/>manager, commissioner"]
    TEAM["My team, tab Tactics<br/>/team<br/>manager"]
    TSQ["Squad<br/>/team/squad<br/>manager"]
    TFX["Fixtures<br/>/team/fixtures<br/>manager"]
    TTR["Transactions<br/>/team/transactions<br/>manager"]
    TSET["Settings<br/>/team/settings<br/>manager"]
    MATCHUP["Matchup<br/>/matchup<br/>manager"]
    TABLE["Table and fixtures<br/>/table<br/>manager"]
    SCOUTING["Scouting<br/>/scouting<br/>manager"]
    TRADES["Trades, tab Offers<br/>/trades<br/>manager"]
    NEWOFFER["Trades, tab New offer<br/>/trades/new<br/>manager"]
    PL["Premier League<br/>/premier-league<br/>manager"]
    MATCH["Match<br/>/premier-league/match/$fixtureCode<br/>manager"]
    CLUB["Club<br/>/premier-league/club/$clubCode<br/>manager"]
    CGW["Commissioner, tab Gameweeks<br/>/commissioner<br/>commissioner"]
    CINV["Commissioner, tab Invites<br/>/commissioner/invites<br/>commissioner"]
    CSQ["Commissioner, tab Squads<br/>/commissioner/squads<br/>commissioner"]
    CSET["Commissioner, tab Settings<br/>/commissioner/settings<br/>commissioner"]
  end
  CGW & CINV & CSQ & CSET -.->|"doesn't run the league"| HOME
  CGW & CINV & CSQ & CSET -- "Gameweeks / Invites / Squads / Settings (tabs)" --> CGW & CINV & CSQ & CSET
  CGW -- "This season's Edit ›" --> CSET
  FR -.->|"signed out"| SIGNIN
  FR -.->|"in no league"| LEAGUES
  TEAM -- "Squad / Fixtures / Transactions / Settings" --> TSQ & TFX & TTR & TSET
  TEAM -- "a player's name, then Player card" --> CARD

  MENU(["League frame: top menu and top bar"])
  MENU -- "Home" --> HOME
  MENU -- "Draft room (until the draft is over)" --> DRAFT
  MENU -- "My team" --> TEAM
  MENU -- "Matchup" --> MATCHUP
  MENU -- "Table" --> TABLE
  MENU -- "Scouting" --> SCOUTING
  MENU -- "Trades" --> TRADES
  MENU -- "Premier League" --> PL
  MENU -- "Mail / Continue (unread)" --> MAIL
  MENU -- "Commissioner (whoever runs the league)" --> CGW
  MENU -- "All your leagues (switcher)" --> LEAGUES
  NOLEAGUE(["Frame for someone in no league"])
  NOLEAGUE -- "Your leagues" --> LEAGUES
  NOLEAGUE -- "Mail" --> MAIL
  MENU & NOLEAGUE -- "Feedback" --> FB
  MENU & NOLEAGUE -- "Guide" --> GUIDE
  MENU & NOLEAGUE -- "Account" --> ACC
  MENU & NOLEAGUE -- "Patch notes (the banner, while a patch waits)" --> PN
  MENU & NOLEAGUE -.->|"Sign out, then signed out"| SIGNIN
  ERR(["This page can't be shown: any page that throws"]) -- "Back to your leagues" --> LEAGUES
  ERR -.->|"Sign out, when the league frame itself threw, then signed out"| SIGNIN
  TABLE -- "a fixture's score" --> MATCHUP
  TABLE -- "Scoring (tab), then Scoring changes" --> PN
  HOME -- "a head-to-head's v" --> MATCHUP
  HOME -- "Read the recap" --> RECAP
  RECAP -- "Back to League home" --> HOME
  HOME -- "More, on News" --> NEWS
  NEWS -- "the pinned letter" --> MAIL
  HOME & NEWS -- "Calendar (tab)" --> CAL
  CAL -- "Overview / News (tabs)" --> HOME & NEWS
  TRADES -- "New offer / Counter" --> NEWOFFER
  NEWOFFER -- "Send offer" --> TRADES
  TFX -- "a game's result or v" --> MATCHUP
  MATCHUP -- "◄ ► (another gameweek's)" --> MATCHUP
  SCOUTING & SQ -- "a player's name" --> CARD
  CARD -- "Back (to Scouting, opened from a link)" --> SCOUTING
  CARD -.->|"its code isn't a number"| SCOUTING
  CARD -- "the owner's name" --> OTEAM
  OTEAM -- "a player's name" --> CARD
  OTEAM -- "Team settings, for the admin" --> OTEAMSET

  MATCHUP -- "a player's status" --> MATCH
  PL -- "a fixture's score or v" --> MATCH
  MATCH -.->|"its code isn't a number"| PL
  PL -- "a club's name" --> CLUB
  MATCH & CARD -- "a club's name" --> CLUB
```

## Screens

Status is the route's state only. A built screen has a route and its own page. `none` in the Path
and File columns means no route yet. Whether a screen is spec'd or to grill, and its issue, is in
[SPEC.md](../../SPEC.md)'s Features table (feature 12), the one home for screen status.

| Screen | Path | File | Spec | Status |
|---|---|---|---|---|
| Landing (redirects only) | `/` | src/routes/frame.tsx | spec/12 The frame | built |
| Sign in | `/sign-in` | src/signIn/SignInPage.tsx | spec/02, spec/12 The frame | built |
| Your leagues | `/leagues` | src/leagues/LeaguesPage.tsx | spec/12, spec/13 | built |
| Create a league | `/leagues/new` | src/leagues/NewLeaguePage.tsx | spec/13 Creating a league | built |
| Mail | `/mail` | src/mail/MailPage.tsx | spec/16 | built |
| Invites and join requests | `/leagues/$leagueId/invites` | src/joining/InvitesPage.tsx | spec/13 Joining | built |
| Join a league | `/join/$token` | src/joining/JoinPage.tsx | spec/13 Joining | built |
| Gameweeks | `/leagues/$leagueId/gameweeks` | src/gameweeks/GameweeksPage.tsx | spec/13 Gameweeks | built |
| Squads | `/leagues/$leagueId/squads` | src/squads/SquadsPage.tsx | spec/15 Assigning players | built |
| Player scoring, read only | `/leagues/$leagueId/scoring` | src/scoring/ScoringPage.tsx | spec/14 Who owns it | built |
| League settings | `/leagues/$leagueId/settings` | src/leagueSettings/SettingsPage.tsx | spec/03, spec/09 | built |
| Admin dashboard (Positions) | `/admin` | src/admin/positionsTab/PositionsTab.tsx | spec/15 The admin, spec/06 | built |
| Scoring, a tab of the admin dashboard: the rules editor | `/admin/scoring` | src/scoring/ScoringPage.tsx | spec/14 The rules editor | built |
| Feeds, a tab of the admin dashboard | `/admin/feeds` | src/admin/feedsTab/FeedsTab.tsx | spec/15 The admin | built |
| Feedback, a tab of the admin dashboard | `/admin/feedback` | src/admin/FeedbackTab.tsx | spec/15 The admin | built |
| Availability, a tab of the admin dashboard | `/admin/availability` | src/admin/AvailabilityTab.tsx | spec/06, spec/09 | built |
| Guide, a tab of the admin dashboard | `/admin/guide` | src/admin/guideTab/GuideTab.tsx | spec/23 | built |
| Clubs, a tab of the admin dashboard | `/admin/clubs` | src/admin/clubsTab/ClubsTab.tsx | spec/15 The admin, spec/12 | built |
| Matches, a tab of the admin dashboard | `/admin/matches` | src/admin/matchesTab/MatchesTab.tsx | spec/07 | built |
| Dubious goals, a tab of the admin dashboard | `/admin/dubious-goals` | src/admin/dubiousGoalsTab/DubiousGoalsTab.tsx | spec/24 | built |
| Settings, a tab of the admin dashboard | `/admin/settings` | src/admin/settingsTab/SettingsTab.tsx | spec/06, spec/15 The admin | built |
| Test, a tab of the admin dashboard, on staging only | `/admin/test` | src/admin/testTab/TestTab.tsx | spec/20 | built |
| Feedback | `/feedback` | src/feedback/FeedbackPage.tsx | spec/12 The frame, spec/15 The admin | built |
| Guide | `/guide` | src/guide/GuidePage.tsx | spec/23 | built |
| Account | `/account` | src/account/AccountPage.tsx | spec/25 The page, Display name | built |
| Patch notes | `/patch-notes` | src/patches/PatchNotesPage.tsx | spec/14 Changes and corrections | built |
| Table and fixtures, with Player scoring for every manager on its Scoring tab (`?tab=scoring`) | `/table` | src/table/TablePage.tsx | spec/12, spec/09 | built |
| Scouting | `/scouting` | src/scouting/ScoutingPage.tsx | spec/19 The players list, The shortlist | built |
| League home | `/home` | src/home/HomePage.tsx | spec/12 League home | built |
| Recap, Read the recap's page | `/home/recap` | src/home/Recap.tsx | spec/12 League home | built |
| News, a tab of League home | `/home/news` | src/home/NewsPage.tsx | spec/12 League home | built |
| Calendar, a tab of League home | `/home/calendar` | src/home/CalendarPage.tsx | spec/12 League home | built |
| Draft room | `/draft` | src/draft/DraftPage.tsx | spec/04, spec/12 The frame | built |
| My team (Tactics) | `/team` | src/myTeam/tactics/TacticsPage.tsx | spec/12 The frame, spec/12 My team's tabs, spec/05 | built |
| Squad | `/team/squad` | src/myTeam/SquadPage.tsx | spec/12 My team's tabs | built |
| Fixtures | `/team/fixtures` | src/myTeam/FixturesPage.tsx | spec/12 My team's tabs | built |
| Transactions | `/team/transactions` | src/myTeam/TransactionsPage.tsx | spec/12 My team's tabs | built |
| Settings | `/team/settings` | src/myTeam/SettingsPage.tsx | spec/12 S12.32, S12.33 | built |
| Matchup | `/matchup` | src/matchup/MatchupPage.tsx | spec/10 The matchup, spec/12 | built |
| Trades (Offers) | `/trades` | src/trades/OffersPage.tsx | spec/12 Trades, spec/08 Trades | built |
| New offer, a tab of Trades | `/trades/new` | src/trades/NewOfferPage.tsx | spec/12 Trades, spec/08 Trades | built |
| Premier League | `/premier-league` | src/premierLeague/PremierLeaguePage.tsx | spec/18 | built |
| Match | `/premier-league/match/$fixtureCode` | src/premierLeague/MatchPage.tsx | spec/10 The match page | built |
| Player card | `/leagues/$leagueId/players/$playerCode` | src/playerCard/PlayerCardPage.tsx | spec/12 The player card, spec/05, spec/14, spec/19 | built |
| Another team's settings, for the admin | `/leagues/$leagueId/teams/$teamId/settings` | src/myTeam/SettingsPage.tsx | spec/12 S12.32, spec/15 | built |
| Another team's squad, read-only | `/leagues/$leagueId/teams/$teamId` | src/myTeam/OtherTeamPage.tsx | spec/12 The player card | built |
| Club | `/premier-league/club/$clubCode` | src/premierLeague/ClubPage.tsx | spec/18 Club pages | built |
| Commissioner, tab Gameweeks | `/commissioner` | src/gameweeks/GameweeksPage.tsx | spec/12 S12.18, spec/13 Gameweeks | built |
| Commissioner, tab Invites | `/commissioner/invites` | src/joining/InvitesPage.tsx | spec/12 S12.18, spec/13 Joining | built |
| Commissioner, tab Squads | `/commissioner/squads` | src/squads/SquadsPage.tsx | spec/12 S12.18, spec/15 Assigning players | built |
| Commissioner, tab Settings | `/commissioner/settings` | src/leagueSettings/SettingsPage.tsx | spec/12 S12.18, spec/03, spec/09 | built |

## Gaps

- Your leagues has no link into a league's frame pages: the menu, or `/`, gets there.
- An admin in no league can't open the frame, so `/table` and `/team` send him to Your leagues.
