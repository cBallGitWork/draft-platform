# 10. Live matchday

Feature 10 of [SPEC.md](../SPEC.md). Only Craig's answers: the first `/grill` and `/grill live
commentary` (16 Oct 2026).

**Contents:** [The matchup, as a live match](#the-matchup-as-a-live-match) · [The match page](#the-match-page) ·
[The commentary](#the-commentary)

- Live scores during matches, for every league's head-to-head and table.

## The matchup, as a live match

- The two teams' totals are the score at the top. Each player shows his own status: yet to play,
  playing now with his minute, or finished.
- Before the deadline a rival's lineup is hidden, and only his squad shows, as a real club's would.
  At the deadline both lineups show: the starters, the bench in order, the formation and each
  starter's role. The commissioner and the admin see only what managers see (Craig, 31 Oct 2026:
  "they just get to view what the managers see").
- A side's formation is named by its preset until the manager edits it: "preset until its edited,
  then we name it (as a amanger might make a custom one )" (Craig, 1 Nov 2026; #878).
- Once an auto-sub is made the formation named is the one drawn, for both teams and in a past
  gameweek too: a 5-4-1 whose centre back is replaced by a midfielder reads 4-5-1. A shape that is
  none of the presets reads Custom, as an edited one does. What a team's points are worked out from
  doesn't move (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S10.31`
- In a league with two games a gameweek, each game's link opens its own matchup (Craig, 1 Nov
  2026: "yes"; #913).
- With two or more games a gameweek, the matchup shows one game at a time, with a switch under the
  score ("Game 1 v Dave · Game 2 v Sam"); each game keeps its own score, lineups and commentary. The
  gameweek arrows step gameweek by gameweek and the switch picks the game. Opened without a game's
  link, it shows the first game drawn in the fixtures. One lineup and one score for the gameweek,
  counted as a separate result against each opponent, and each game's commentary is only its two
  sides' players (Craig, 6 Nov 2026: "Build take recs"; #521). `S10.2`
- Each starter on the matchup's lineups shows his slot's position label and his role's run, as on
  the Tactics pitch (`spec/05`; Craig, 31 Oct 2026, `/grill the Tactics pitch`).
- Tapping a player on the matchup or its pitch shows his breakdown for this match, his role's line
  included (`spec/14`): "the opposition manager needs to see why his opponent got the points"
  (Craig, 31 Oct 2026). It leads on to his player card, which keeps his base points (`spec/12`).
- His minute shows stoppage time, "45+2'" and "90+3'", and "Live" before there is one, as every
  live minute on the site does (Craig, 31 Oct 2026: "Yes stoppage time and live"). `S10.21`
- The matchup has commentary: a vidiprinter, newest first, of every line from every match that
  involves either team's players.
- No line for an auto-sub: whether a player played is known only after his match.
- The commentary is kept with the matchup after the gameweek.
- Beside the vidiprinter, a Stats view: both teams' players (`spec/14`, On screen), starters then
  the bench greyed and not counted ("League's scoring stats"; Craig, 18 Nov 2026, #2334). `S10.14`
- The Stats view opens lean: each player's position, name with his club, minutes, how he scored in
  a few words ("2 goals, role +3") and his points. An "Every stat" switch shows the full table
  instead, a column per stat with his role's points ("Lean, grid on switch"; Craig, 10 Dec 2026,
  after a review panel called the full table "a sea of columns"). `S10.17`
- The full table has a column only for a stat someone in the matchup scored that gameweek; the rest
  are in each player's breakdown ("Only scored stats"; Craig, 10 Dec 2026). `S10.18`
- The Stats view lists players in pitch order while any of the matchup's players is still to
  finish, and highest points first once the gameweek is over ("Pitch, then by Pts"; Craig,
  10 Dec 2026). `S10.19`
- Points stay the last column ("Last column"; Craig, 10 Dec 2026). `S10.20`
- The vidiprinter opens first while any of the matchup's players is still to finish; the Stats
  view once the gameweek is over ("Vidiprinter while live", Craig, 18 Nov 2026, #2334). `S10.15`
- Except while the live feed has no lines: the matchup then opens on Stats, and on the feed once it has
  one. A view the manager picked himself stays put (Craig, 1 Jan 2027: "Yes", to opening on Stats). `S10.33`
- Tapping a player's row in the Stats view opens his breakdown, as tapping his tile does ("Yes,
  same as the tile", Craig, 18 Nov 2026, #2334). `S10.16`
- Each team's tactics show as one figure on the matchup, such as "Tactics +27": what its roles and
  instructions have added or taken away, over the men who count. It is already in the team's score
  (Craig, 1 Jan 2027, on the third playtest: "Yes", to building all six). It shares one line under the
  team's name with its manager and who has played (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `S10.28`
- A sub who came on says who for, "On for Scott", where a manager can read it, never by colour alone
  (Craig, 1 Jan 2027, on the third playtest: "Yes", to building all six). `S10.29`
- A man who never got on says "He didn't play" in his breakdown once his match is over, with who came
  on for him: "He didn't play, so Rice came on". One who played and earned nothing still reads "No
  category earned him points", and one whose match hasn't kicked off says neither
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S10.32`
- By the score in his own matchup, a manager reads what he needs until it is final: "7 behind.
  You've 2 to play, they've 4.", and the same way when he is ahead or level. Against the league's
  average only his own side's count shows. With nobody left to kick off it counts the men still on
  instead, "28 ahead. You've 4 still on, they've 9.", and says nobody is left only once they have
  all finished (Craig, 1 Jan 2027, on Fireteam's gameweek 19: "Yes", to building all seven). Each
  count shows once, and the words stay neutral about the other manager (Craig, 1 Jan 2027: "Yes", to
  the "what you need" line; "Less "banter" as you might not know people"). `S10.34`
- Each man's shirt on the matchup, both sides and the bench, carries the match page's marks: a ball for
  each goal, a boot for each assist and a card for each booking, clear of his name, his points and his
  match's status. More than four show as one of each kind with its count (Craig, 1 Jan 2027: "Yes, add the icons to the Matchup shirts"). `S10.35`

## The match page

- One real match: the score and clock, each club's name on its own colour with the
  score between (Craig, 31 Oct 2026; `spec/12`, Club colours), both clubs' lineups and subs, five team stats
  (shots, shots on target, possession, corners, cards), and commentary for every event in it. `S10.6`
- Under the scoreboard, each side's scorers; yellow and red cards are two rows of the team stats;
  the column naming a player's team is headed "Owner" (Craig, 10 Nov 2026, on #1032). `S10.7`
- Two tabs: Overview, and Player stats, each player's stats for the match: "A match needs a ten for
  detailed stats Tab" (Craig, 10 Nov 2026, on #1032). Player stats has a Stats | Points switch,
  Points showing what each stat earned him (Craig, 10 Nov 2026, on #1032). In place of a shot map,
  each player's shots, on target, blocked, woodwork and big chances missed show as numbers in the
  table: Sportmonks sends no shot's time or position, and no xG ("Keep, no xG"; "Shot counts
  instead", Craig, 17 Nov 2026). `S10.8`
- With Points, Player stats has an "Other" column before Pts: his points from everything the table
  has no column for (other stats, his role, his instructions, an override), so each row adds up to
  Pts (Craig, 25 Dec 2026). `S10.23`
- Overview shows the lineups as a list or on a pitch; clicking a player opens his panel; your own
  players are highlighted; a goal, an assist and a card each have a mark after the player's name:
  "We probably need an assist icon somewhere too" (Craig, 10 Nov 2026, on #1032). `S10.9`
- Until a team sheet has placed the players, the match page doesn't show the pitch (Craig,
  17 Nov 2026, on #2529). `S10.13`
- Live points carry a small "not final" tag until the gameweek's points are final (Craig, 10 Nov 2026,
  on #1032). `S10.10`
- League home's scores this gameweek carry the same "Not final" tag until the gameweek's points are
  final, then none (Craig, 29 Dec 2026, on #4290: "Yes"). `S10.25`
- League home's Table carries it too while it counts a gameweek still being played, as the Table page
  does, and the title bar's place and points end ", not final" (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S10.30`
- A Highlights tab with the match's YouTube highlights: "Oh highlights tab too for YouTube
  connection?" (Craig, 10 Nov 2026, on #1032). The video comes from YouTube, from the competition's
  own English-language coverage: "YouTube, each league has English language coverage" (Craig,
  10 Nov 2026, on #1032), so where it comes from is held per competition. `S10.11`
- Every player shows his live points, and only one owned in the league his team: "I need to stress
  that players who don't have a team still have their scores show. Just because they aren't a team
  doesn't mean they don't get points" (Craig, 31 Oct 2026). A player with no team says so in place
  of a team: "Well he would be a free agent or waiver not blank" (Craig, 31 Oct 2026). His points
  are the ones his player card opens on (`spec/12`), and show plainly, not greyed: "people don't
  think grey means no teams" (Craig, 31 Oct 2026). `S10.22`
- A player traded or released after the deadline shows the team that had him at it: "Yes show the
  old team as for the current games he's on that team" (Craig, 31 Oct 2026).
- From the lineups, about an hour before kickoff, to full time; kept afterwards.
- If live stats stop coming mid-match, or a read arrives cut off or repeated, points stay as last
  read, with "Live points delayed" on the scoreboard. A cut-off or repeated read never lowers or
  doubles anyone's points: the next full read wins, and an older read never overwrites a newer
  one, full time included (Craig, 14 Nov 2026, grill batch 3, #2208). `S10.12`
- Opened from a player's status on the matchup, and from the Premier League's fixtures (`spec/18`).

## The commentary

- Our own short lines, CM-terse: "62' GOAL Saka, assist Ødegaard". Championship Manager's and
  Football Manager's commentary is a style reference only; none of it is copied. The lines are
  built from Sportmonks' events timeline (goals, cards, subs, VAR), unless the trial shows its
  Starter plan includes Sportmonks' full commentary lines (Craig, 9 Nov 2026, on #1196). `S10.4`
- A goal, an assist, a card or an own goal shows the points it moves, for every player, owned or
  not, bench included (Craig, 31 Oct 2026: "yes the main ones"; an own goal "same as red card
  etc").
- On the matchup's feed a goal ends with its match and the score it made: "62' GOAL Saka +4, assist
  Ødegaard +3. ARS 2–1 CHE" (Craig, 2 Jan 2027: "Add the score", on Fireteam's pub run, where six of
  eight couldn't tell which match a goal was in). A goal sent with no score yet, while VAR checks it,
  shows none until it has one. `S10.37`
- On the matchup's feed a bench man's points say so, "GOAL Saka +4 (bench)", and his team's column
  stays empty, as the column holds only what moves the team's score (Craig, 2 Jan 2027: "Say he's on
  the bench"; it replaces "show his points" in the column, 1 Dec 2026, #2856). Once he comes on, his
  points show in the column. `S10.38`
- A threshold line when a player's running total reaches a point where he earns more under the league's rules: "~58'
  Rice: 3 key passes, +1". The "~" because it's when the totals showed it, not when it happened.
  For every player, owned or not (31 Oct 2026).
- Every point movement, up or down, gets a line (Craig, 31 Oct 2026: "any negative/positive point
  movement"): a minutes band (for example "~60' Saka: 60 minutes, +1"), except the first, which his kick-off
  or coming-on line already says; a clean sheet added and taken away ("same for when CS is added
  and removed for defedners"), added once he has the minutes for it with nothing conceded, taken
  away by the goal that ends it (31 Oct 2026); goals conceded (for example "71' Saliba: 2 conceded, −1").
- A clean sheet taken away reads "Rayan: clean sheet gone, −1", never a count of none (Craig, 1 Jan
  2027, on Fireteam's gameweek 19: "Yes", to building all seven). `S10.36`
- A movement first shown in a read from full time until the lock, a correction included, gets its
  line too, placed at the end of the match (Craig, 28 Dec 2026, on #4141: "Reads from full time
  until the lock store their steps too, placed at the end of the match"). `S10.24`
- A match first read at full time gets its full-time line alone, never every line at once (Craig, 30
  Dec 2026, on #4187). `S10.26`
- A past matchup shows a man as he was that week: his club's shirt then, and his number then (Craig,
  30 Dec 2026: "yes option a, so maybe we 'lock' data when in past for thigns like that"). `S10.27`
- The first minutes band starts at 1 minute, as FPL's does (Craig, 7 Nov 2026, on #889: keep it). `S10.1`
- A team instruction's move gets a live line like a role's, worded with the instruction's name
  ("~71' Rice: Get stuck in, +1") (Craig, 9 Nov 2026, on #990). `S10.3`
- A kick-off and a full-time line for each match with either team's players in it, on the matchup
  ("FT ARS 2–1 CHE: Saka 11, Palmer 6").
- If the commentary stream falls behind or stops, the matchup and the match page say so
  ("Commentary delayed"); points carry on from Sportmonks' live stats (Craig, 9 Nov 2026, on #1196).
  It is behind once its newest line trails the match clock by over 10 minutes (Craig, 1 Nov 2026:
  "10 mins"; #905). `S10.5`
