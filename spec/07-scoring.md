# 7. Scoring

Feature 7 of [SPEC.md](../SPEC.md). Only Craig's answers; the last section from `/grill match
stats` (20 Oct 2026). The Examples section works his answers through, row by row, and he
approved its rows (6 Nov 2026, #454).

- Only stats from Sportmonks, the football data's feed (SPEC, *What it is*; Craig, 9 Nov 2026),
  in place of FPL's and the Premier League's public APIs. What can be scored and how:
  [14. Scoring categories](14-scoring-categories.md). `S07.7`
- Sportmonks replaces FPL's and the Premier League's public APIs: "stop with fpl and prem, thats
  not scalable". It is the one feed, with the same stats and scoring in every competition: "which
  is good but we want a universal experience" (Craig, 9 Nov 2026, on #1196). `S07.8`
- Points move live during matches, provisional until final.
- Stat corrections: points stay open for a fixed window after a match, then lock. The window
  is a platform setting, not a league rule.
- A gameweek is a date window: gameweek N is Sportmonks' round N as first scheduled, running from
  its deadline to the next gameweek's deadline. Each match counts in the gameweek it kicks off in,
  the same rule in every competition, so a rearranged match makes a double or a blank week;
  Sportmonks' rounds aren't followed for that. The admin can move a match (Craig, 9 Nov 2026, on
  #1196). `S07.9`
- That window opens on the gameweek's Friday, or its Tuesday for a midweek one, even when its first
  match is later ([S05.72](05-tactics.md); Craig, 23 Dec 2026, on #3612). `S07.15`
- A player in a double gameweek scores per the league's rule (see [3. League rules](03-league-rules.md)).
- A team always has a lineup, carried over week to week, as in FPL or Fantrax: there is no "no
  lineup" state (Craig, 29 Oct 2026).
- Once a gameweek is final, every screen shows its saved total, the one the table uses, even if a
  later data fix would work it out differently (Craig, 29 Oct 2026).
- A gameweek that reopens under [S05.54](05-tactics.md) (a postponed match rearranged into it) has
  its saved total replaced once it is final again, on its own scoring version (`S14.41`), the
  league table worked out again from it, and every screen's final total changes to the new one
  (Craig, 16 Nov 2026, on #2390: "Yes to your recs"). `S07.14`

## Match stats

- A match stops being provisional at full time once both feeds have sent every player who played.
  The platform sets its own rule here, not FPL's flags. Replaced by `S07.10`, as one feed sends
  every stat. `S07.1 withdrawn`
- The correction window (the admin's setting, `spec/15`) is 1 hour after full time; then its
  points lock. If a player's record still hasn't arrived by then, the match stays provisional and
  locks an hour after it does; one that never arrives is `S07.16`'s. A correction after the lock doesn't change points, but shows on
  the feeds page ([15](15-admin-tools.md)). A match with a dubious goal locks later (`S24.22`). `S07.2`
- A correction that takes a stat away (an assist removed) sets it back to 0. `S07.3`
- Every player in either team sheet is stored; an unused substitute is marked as not having played. `S07.4`
- Where both feeds have a stat, FPL's counts for goals, assists, minutes, cards, saves, clean
  sheets, goals conceded and penalties; the Premier League's for every other stat. That split is
  for now: Craig is investigating the best ways to get them. Replaced by `S07.7`, every stat from
  Sportmonks. `S07.5 withdrawn`
- FPL's bonus points and BPS aren't stored. `S07.6`
- One feed, Sportmonks, sends every stat, so a match stops being provisional once it has sent every
  player who played (Craig, 9 Nov 2026, on #1196). `S07.10`
- The winning goal is the one that put the club in front for good: in a 3-1 win going 1-0, 2-0,
  2-1, 3-1, it is the 1-0. Nobody gets it for a draw, a loss or an own goal, and the admin can
  change it by hand (Craig, 12 Nov 2026, on #1415: "Ahead for good"). `S07.11`
- Only men who played get a win, draw or loss: a man on the bench all match gets none, the same
  as every other stat of his (Craig, 12 Nov 2026, on #1415: "Only men who played"). `S07.12`
- A player the feed sends twice in one match (two rows for him) is one player: the later row
  wins. A player who played but has no row in a read keeps his last read until a later read fills
  it. Still missing at full time, the admin is shown him and can set his stats by hand, as the
  admin can always override a feed value (Craig, 14 Nov 2026, grill batch 1, #2192). `S07.13`
- For a man who played and is still missing at full time, the site works out what the match's goals,
  assists, cards and substitutions show, and that counts. The match then locks 3 hours after full
  time, on the dubious goals lock's setting (`S24.22`). If Sportmonks' own figures come first they
  replace the worked-out ones, and the match locks as `S07.2` says.
  The admin can change them until then and never has to: "Work it out, then lock" (Craig, 24 Dec 2026,
  on #2194). `S07.16`
- So does a match with a goal Sportmonks never sends: it locks 3 hours after full time on each man's
  own stats as sent, with no winning goal (Craig, 30 Dec 2026, on #4552 and #4556). `S07.22`
- A figure the admin sets by hand counts in every league and stands until he clears it; a later read
  never replaces it, and shows beside his, taken in one click (Craig, 16 Nov and 10 Dec 2026, on
  #2194). `S07.17`
- A starter whose minutes the admin sets to 0 hasn't played, so an auto-sub covers him, in every
  league (Craig, 30 Dec 2026, on #4623). `S07.23`
- The admin can give a goal to another man who had been on by then, or make it an own goal by the other
  side, and give it back (Craig, 24 Dec 2026, on #2335, approving its picture). `S07.18`
- Once a match locks, its stats and goals can't be changed by hand; a player's points then change by
  the override (`S14.2`): "No, points only" (Craig, 24 Dec 2026, on #2335). `S07.19`
- Beside a stat the admin set, Matches keeps Sportmonks' figure as it stood at the lock. A later
  change shows on the feeds page (`S07.2`) (Craig, 30 Dec 2026, on #4270). `S07.24`
- The winning goal is never given in a draw, or for an own goal, by hand either: "No, never in a draw"
  (Craig, 24 Dec 2026, on #2335). `S07.20`
- A goal the admin moved stops counting once Sportmonks gives it to his man too: he gives Saka's goal to
  Havertz, then Sportmonks credits Havertz, and Havertz has one goal, not two. Sportmonks giving it to a
  third man leaves the admin's move standing (Craig, 25 Dec 2026, on #3968: "yes build it"). `S07.21`

### Examples

Craig's answers above, worked through by Claude and approved by Craig (6 Nov 2026). The table
names the answer it shows, and a test runs every row (`tests/convex/stats/matchStats.examples.test.ts`):
change a number here and the test fails until the code agrees. The lock times take the window from `S07.2` itself.

**When a match locks** (`S07.2`):

| full time | last record arrives | locks |
|---|---|---|
| 17:00 | 17:00 | 18:00 |
| 17:00 | 17:40 | 18:00 |
| 17:00 | 18:30 | 19:30 |
