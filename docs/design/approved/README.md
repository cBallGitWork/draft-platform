# Approved pictures

**Contents:** [A screen's folder](#a-screens-folder) · [Screens](#screens)

Each screen Craig has approved has a folder here, and its picture binds that screen's layout
(`.claude/rules/ui.md`, Approved pictures; `CLAUDE.md`, Decided, points there). The look's values stay in
[plate.md](../plate.md) and `src/styles.css`; where a picture and plate.md disagree, ask Craig.

Where a picture is older than an answer of Craig's on names, words or what is shown, the answer wins and
the picture is redrawn to match. A real difference in layout still goes to him with a screenshot (Craig,
30 Dec 2026: "Your later answers").

Structure first: every page is designed and built for what it holds and where things sit, then
Craig goes back over the look (Craig, 1 Nov 2026: "once we design all the apges as in the
code/structure im happy to then go back and look at designs again").

Claude draws each screen on the "Draft Manager screens" canvas
(<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>), which also holds the site flow, through the
`/design` skill (`.claude/skills/design/SKILL.md`): a brief, a review panel of four, then Craig's
yes. Craig comments there until he says it's right.

Desktop first (Craig, 1 Nov 2026: "focus on desktop for now, mobile can wait"): a picture is the
desk's, 1440 wide. The phone's is drawn when Craig asks for it. A built screen still must not break
at 390: the smoke run loads each built screen there and fails on sideways scroll or a small tap.

## A screen's folder

Named after its route: `team` for `/team`, `team-squad` for `/team/squad`.

- `1440.png`: the approved picture at the desk's width.
- `390.png`: the phone's, only once Craig has asked for the phone.
- `<Name>.dc.html`: the approved board's source from the canvas, saved from 1 Nov 2026 on, so the
  picture can be redrawn if the canvas changes.
- `README.md`:
  - `Route:` the route it shows in backticks, with the preview it's checked on
    (`/team?preview=manager`); `Routes:` and each one, for a folder showing several;
    `Route: none yet` for a screen not built yet. `.claude/hooks/screen_routes.py` reads each
    backticked path without a `?` in that paragraph as a route, and refuses a folder naming none;
  - the date and Craig's words approving it;
  - the Football Manager idea it borrows: its organisation, never its colours;
  - interaction notes, one line per control: what can be tapped and what happens;
  - each placeholder, the data it waits for, and that data's issue;
  - the canvas link.

## Screens

- [`team`](team/README.md): My team's Tactics tab (1 Nov 2026), and its Settings tab, name and colours (10 Dec 2026).
- The formation window, opened from the Tactics tab's All formations; its pictures are in `team`
  (1 Nov 2026).
- The role card, opened by More about roles in a starter's role menu on the Tactics tab; its picture is in `team`
  (9 Nov 2026).
- Classic mode's Tactics tab, a classic league's `/team`; its pictures are in `team` (2 Dec 2026).
- [`team-squad`](team-squad/README.md): My team's Squad tab (1 Nov 2026).
- [`team-fixtures`](team-fixtures/README.md): My team's Fixtures tab, Fixtures and Results with
  any cups (10 Nov 2026).
- [`team-transactions`](team-transactions/README.md): My team's Transactions tab, trades in
  History, its Show keys and the claim panel's In and Out (10 Nov 2026).
- [`home`](home/README.md): League home's Overview, with the season's other states as the plan for
  later (1 Nov 2026); the commissioner's Run the league and its Calendar tab (18 Nov 2026).
- [`sign-in`](sign-in/README.md): Sign in (1 Nov 2026).
- [`account`](account/README.md): Account, a manager's name, email, emails and delete (10 Dec 2026).
- [`leagues`](leagues/README.md): Your leagues, and the page for someone in none (1 Nov 2026).
- [`leagues-new`](leagues-new/README.md): Create a league, the admin's, in three tabs (25 Dec 2026).
- [`join`](join/README.md): Join, a league's invite link (1 Nov 2026).
- [`draft-room`](draft-room/README.md): The draft room before the start (4 Nov 2026); live,
  scrolled, put on auto-pick, and a slow draft (29 Dec 2026).
- [`player-card`](player-card/README.md): The player card, for now: it has yet to scale to other
  leagues (7 Nov 2026).
- [`matchup`](matchup/README.md): The matchup, live, its Stats view (lean, and with Every stat; Craig, 10 Dec 2026), and the commissioner's view with two games a
  gameweek (8 Nov 2026).
- [`scouting`](scouting/README.md): Scouting's players, compare, a scout's report and the stat race (8 Nov 2026).
- [`table`](table/README.md): Table and fixtures, live, a total-points league, a placeholder cup and the finished draft
  (8 Nov 2026), and the Scoring tab (18 Nov 2026).
- [`premier-league`](premier-league/README.md): Football's fixtures and table, live, with a tab per
  competition (10 Nov 2026).
- [`premier-league-match`](premier-league-match/README.md): The match page, live: Overview as a list
  or a pitch, Player stats with shot counts in place of its shot map, and Highlights (10 Nov 2026).
- [`club`](club/README.md): A club's page, its Squad and Fixtures tabs (16 Nov 2026).
- [`waivers`](waivers/README.md): Waivers: pending claims on My team's Transactions, the commissioner's
  every team, and League settings' Waivers tab (8 Nov 2026).
- [`trades`](trades/README.md): Trades: offers to and from you, one you sent in a vote league, and a new
  offer (8 Nov 2026).
- [`auto-team`](auto-team/README.md): the auto team's switch on My team and Squads, the commissioner's
  fixture swap, and the admin's Availability tab (9 Nov 2026).
- [`settings`](settings/README.md): League settings' Fixtures (with the scoring start), Squad, Draft,
  Trades and Draft order tabs; its Waivers tab is in `waivers` (9 Nov 2026). Its League tab: most
  teams, the co-commissioner and handing the league on (24 Dec 2026).
- [`mail`](mail/README.md): Mail, a trade offer open (9 Nov 2026).
- [`commissioner-gameweeks`](commissioner-gameweeks/README.md): Commissioner › Gameweeks, mid-season
  (17 Nov 2026), with its Waivers panel and Run waivers now, open, confirm and locked (10 Dec 2026).
- [`commissioner-invites`](commissioner-invites/README.md): Commissioner › Invites, join requests,
  emailed invites and the invite link (18 Nov 2026).
- [`commissioner-squads`](commissioner-squads/README.md): Commissioner › Squads, a team's squad and
  the picked player's moves (18 Nov 2026).
- [`guide`](guide/README.md): the Guide, Roles open and a search (18 Nov 2026).
- [`admin-feeds`](admin-feeds/README.md): the admin dashboard's Feeds tab, a failing feed picked, scoring
  behind, corrections after the lock and leagues skipped (30 Nov 2026).
- [`admin-dubious-goals`](admin-dubious-goals/README.md): the admin dashboard's Dubious goals tab, a
  goal open with its commentary, the rules' pick and the players to pick from (29 Nov 2026).
- [`admin`](admin/README.md): the admin dashboard's Positions (with each kind of row open), Clubs,
  Matches and Settings tabs (30 Nov 2026), staging's Test tab (24 Dec 2026), and Draft ranking,
  Booking limits and League points (25 Dec 2026).
- [`admin-matches`](admin-matches/README.md): the admin dashboard's Matches tab with a match's goals and
  players, setting a man's stats by hand and giving a goal to another man (24 Dec 2026).
- [`admin-scoring`](admin-scoring/README.md): the admin dashboard's Scoring tab, Live with a fix,
  the Draft patch with Announce and the rule balance lab, and making a stat of your own (30 Nov 2026).
