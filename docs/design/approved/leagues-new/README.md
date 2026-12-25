# Create a league

Route: `/leagues/new`, the admin's, checked on `/leagues/new?preview=admin`.

## The pictures

- `1440-league.png`: the League tab, the one it opens on, before the commissioner's email is in
  (source `CreateLeague-League.dc.html`).
- `1440-game.png`: the Game tab with Classic picked (`CreateLeague-Game.dc.html`).
- `1440-commissioner.png`: the Commissioner tab with everything filled in, Create the league ready
  (`CreateLeague-Commissioner.dc.html`).

They replace the one-page form of 1 Nov 2026 (`1440.png`, now in git's history).

## Approved

25 Dec 2026, Craig: "Maybe create league has tabs to spread out the info", then "Yes" to the three
tabs, and "Yes until draft starts" to when a league's competitions can still change (`spec/04`
S04.41). For classic mode (#2626) and choosing competitions (#1429).

The review panel (FM player, fantasy manager, UX, PM) turned "No formations, roles or team
instructions, and its own scoring", which read as no scoring, round to "Its own scoring" first.

## The Football Manager idea

FM's Start New Game setup: the few choices a new save needs, each with its limit under it, and the
rest set later. Its organisation, never its colours. The tabs and rows are League settings'
([`settings`](../settings/README.md)).

## Interaction notes

- **Tabs:** League, Game, Commissioner, on the title plate. What is typed stays as they switch.
- **League name:** up to 30 characters (`spec/13`, Creating a league).
- **Maximum teams:** 2 to 20, 8 to start with (`spec/13`).
- **Game mode:** two keys, Normal and Classic, Normal picked to start with. The line under them says
  what the picked one is: Normal's is "Managers set a formation, a role for each player and team
  instructions." It never changes once the league is made (`spec/22` S22.2).
- **Competitions:** a tick each, Premier League ticked to start with (`spec/04` S04.10).
- **Commissioner's email:** who runs it; one with no account gets a sign-in link (`spec/13`).
- **No commissioner:** ticked, the email becomes the Set-up manager's email (`spec/01` S01.1).
- **Create the league:** at the foot of every tab. Greyed until the name, the maximum teams and the
  email are right, with what it still needs beside it ("Needs a commissioner's email", or a set-up
  manager's with No commissioner ticked). It makes the league and emails its commissioner.
- **Back to your leagues:** back to Your leagues, nothing made.
- **The Admin panel:** Admin dashboard opens the admin dashboard; Your leagues opens Your leagues.

## Placeholders

- **Competitions**, until #1429 builds them: Premier League ticked and fixed, Scottish Premiership
  greyed, neither to be tapped, and no "Can be changed until the draft starts." under them.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, boards `CreateLeague-League`,
`CreateLeague-Game` and `CreateLeague-Commissioner`.
