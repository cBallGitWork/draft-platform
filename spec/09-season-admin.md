# 9. Season admin

Feature 9 of [SPEC.md](../SPEC.md). Only Craig's answers.

- The platform generates the head-to-heads as a round robin; the commissioner can edit them,
  only in gameweeks that haven't begun (24 Oct 2026): whose deadline hasn't passed (5 Nov 2026).
  It is drawn over the gameweeks the league uses ([13](13-setting-up-a-league.md#gameweeks)). `S09.1`
- The round robin needn't repeat in one order: it is drawn as evenly as possible. A league can
  choose more than one game per gameweek (21 Oct 2026).
- A change to the league's settings never redraws a gameweek already played: it applies from the
  next gameweek on ("yes games played in past are done", 22 Oct 2026).
- The table is a real football table: 3 points for a win, 1 for a draw, 0 for a loss (21 Oct 2026).
- With an odd number of teams, the team left over each gameweek plays the league's average (21 Oct
  2026). There is no bye (Craig, 15 Nov 2026: "Drop the bye"). `S09.4`
- The commissioner can hand a team to a new manager mid-season.
- Auto team, for a manager who stops playing: it sets the lineup only, never claims waivers or
  answers trades. The commissioner or the manager can switch it on, and the app does at the deadline
  if a lineup is illegal. While it is on, trades with that team are paused; waivers carry on.

## The auto team

From `/grill the auto team and fixture edits` (5 Nov 2026).

- It keeps the team's last lineup. At the deadline it swaps any starter who is out (`spec/06`,
  Availability) for the first bench player who fits, the way an auto-sub comes on (`spec/05`). `S09.3`
- Once a man it swapped out is fit again, he goes back in, so the team returns to how the manager
  left it (Craig, 30 Dec 2026: "Puts Saka back in"). `S09.16`
- When no bench player fits, the slot stays empty and scores nothing, and the rest of the lineup is
  kept (Craig, 12 Nov 2026, on #1437: "Leave the slot empty"). `S09.2`
- It only ever touches the lineup, never dropping or adding players.
- Switched on by the app for an illegal lineup, it fixes that gameweek and switches off again.
  Switched on by a person, it stays on until someone switches it off.
- The manager and the commissioner can both switch it off.
- A team with no manager (he left or was removed, `spec/13`) is on the auto team until it is handed
  on, and handing a team to a new manager switches it off.
- A manager switching it on himself can name a gameweek it ends after, like CM's holiday.
- The table and the matchup mark a team on the auto team ("ok"). `S09.18`
- When a deadline passes while a league's draft is still running, the auto team sets no lineups for
  that gameweek and no deadline letter goes out (`spec/16`), as squads aren't finished (Craig,
  23 Dec 2026, on #3491: "yes" to Claude's recommendation). A manager's switch set to end after
  that gameweek still ends then (Craig, 24 Dec 2026, on #3491: "Ends after Gameweek 12"). `S09.15`
- Set to end after a gameweek, it goes off when that gameweek is over, after its last match, not at
  its deadline (Craig, 30 Dec 2026: "When gameweek 12 is over"). `S09.17`

## Fixture edits

From the same grill.

- An edit swaps opponents within one gameweek: two games are picked and a team swapped between them,
  so every team plays the same number of games ("ok").
- An edit leaves every other gameweek as drawn; nothing is redrawn to even it out.
- With an odd number of teams, the league's average can be swapped like a team.

## Awards

From the awards grill (Craig, 18 Nov 2026).

- Manager of the Month goes to the team with the most points over the gameweeks that start in
  that month; Player of the Season to the player with the most points over the season. Mail
  announces each ("Most points"). `S09.5`
- In a head-to-head league, Manager of the Month's most points are table points (3 for a win, 1
  for a draw) over that month's games; a total-points league uses points scored (Craig, 19 Nov
  2026, on #2712: "Table points in head-to-head (Bob wins); a total-points league still uses
  points scored"). `S09.11`
- Teams level for Manager of the Month are split by the league's table tie-breaks, in its order
  ("Tie-break"). `S09.6`
- Those tie-breaks count only that month's gameweeks (Craig, 18 Nov 2026: "That month's
  games"). `S09.9`
- A gameweek's month is the one its start falls in on UK time (Craig, 18 Nov 2026: "UK
  time"). `S09.10`
- A month in which no gameweek starts has no Manager of the Month, and nothing is sent ("No
  award"). `S09.7`
- Player of the Season counts only the league's own gameweeks, from its first scored gameweek on,
  so a league that drafted mid-season leaves out the ones before (Craig, 19 Nov 2026, on #2678:
  "because its a draft player of the season"). `S09.12`
- Players level on points for Player of the Season are split by points per game over those
  gameweeks (Craig, 19 Nov 2026, on #2678: "best pts per game as tiebreaker"); a game is every
  match he played in, bench appearances included, and an unused substitute's match doesn't count
  (Craig, 26 Nov 2026, on #2678). `S09.13`
- Players still level after points per game share Player of the Season: Mail names each, and
  each is stored as a winner (Craig, 26 Nov 2026, on #2678). `S09.14`
- Each team's page lists the awards it has won ("Manager of the Month, Oct"); a league history
  page is not settled ("On the team's page"). A team's page and My team's header show the three
  newest, with "and 4 more" opening the full list (Craig, 10 Dec 2026, on #2905). `S09.8`
