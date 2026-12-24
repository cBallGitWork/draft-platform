# Admin dashboard: Matches

Route: `/admin`, its Matches tab. Only the site admin sees it. It adds a match's goals and players to the
tab drawn in `../admin/1440-matches.png`, whose fixtures, move and log stay (#2194, #2335).

## The pictures

- `1440.png`: Fulham 1–1 Burnley. Sportmonks sent nothing for Lyle Foster, so the site has worked out
  what it can and the admin may type over it (source `Admin-MatchStats.dc.html`).
- `1440-newer.png`: Sportmonks has since sent him 79 minutes and no yellow card; the admin had typed 78
  and 1 (source `Admin-MatchStats-Newer.dc.html`).
- `1440-goal.png`: Saka's goal on 67', about to go to Havertz (source `Admin-MatchGoal.dc.html`).
- `1440-goal-given.png`: the same goal once saved (source `Admin-MatchGoal-Given.dc.html`).

## Approved

24 Dec 2026: Craig, "Approve them". With it, his answers:
- To when a match locks once he has typed in missing stats: "il need an auto process". Then "Work it out,
  then lock": at full time the site gives the player what the goals, assists, cards and subs show, and the
  match locks 3 hours after, like a dubious goal. Sportmonks' own figures replace it if they come first.
  The admin can change it and never has to. `1440.png` gained its Worked out column and lock time from
  this answer, after "Approve them".
- "No, points only": once a match locks, the tab only shows it. A player's points then change in a league
  with the override in spec/14.
- "No, never in a draw": the winning goal tick shows only when a side has won, and never on an own goal.

The four reviewers' fixes, before he saw it: empty boxes, not figures he hasn't typed; goals, own goals and
the winning goal set on the goal alone, so two places can't disagree; a mark on the tab, the fixture, the
club and the player when Sportmonks differs from his figure; an own goal by the other side; only men who had
been on by the goal; a goal he gave away drawn, with the way back.

## The Football Manager idea

FM's match report: the matches, then the match's scorers and players, then the picked man on the right.

## Interaction notes

- **Matches tab count:** the players with no stats, and those where Sportmonks differs from his figure,
  in matches not yet locked (orange).
- **A fixture:** opens the match beside it. One not played yet has no goals or players to show.
- **Move to gameweek, Matches you moved:** as in `../admin/README.md`.
- **A club's name:** shows its men who played.
- **A player:** opens his stats on the right. Cyan figures are worked out; lilac ones are the admin's.
- **Yours:** a figure typed here counts in every league and stands until cleared, whatever Sportmonks
  sends (`S07.13`). An empty box follows Sportmonks, or the worked-out figure. Emptying it clears it.
- **Take 79:** takes Sportmonks' figure in one click, and clears his.
- **Another stat:** adds a row for any other stat.
- **Save his stats, Save:** muted until something has changed.
- **A goal:** opens who scored it. Sportmonks' scorer is named beside him.
- **Own goal:** picks the man from the other side.
- **Winning goal:** ticking it takes it off the goal that had it (`S07.11`).
- **Give it back to Saka:** returns the goal to Sportmonks' scorer.

## Placeholders

- None. Matches, players and figures are samples.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, boards `Admin-MatchStats`, `Admin-MatchStats-Newer`,
`Admin-MatchGoal` and `Admin-MatchGoal-Given`.
