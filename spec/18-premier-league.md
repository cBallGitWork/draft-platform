# 18. Premier League

Feature 18 of [SPEC.md](../SPEC.md). Only Craig's answers, from `/grill the real league`
(16 Oct 2026).

The real competitions, as their own section of the menu: "Football" (Craig, 10 Nov 2026, on
#1032). A league playing more than one competition reaches each from that one section, with a tab
for each competition it plays on the page (Premier League | Scottish Premiership); the page's
title is the tabs only (Craig, 10 Nov 2026, on #1032). A draft league's own table and head-to-head
fixtures are a different screen (`spec/12`, "table and fixtures").

Until a league plays a second competition there is no tab bar: the fixtures' own title names the
one it plays, "Premier League fixtures" (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `S18.14`

## Fixtures and results

- One gameweek at a time, with the ◄ GW ► stepper, opening on the current gameweek.
- Live scores; each fixture opens its match page (`spec/10`).
- No fixture-difficulty colours here, and no count of owned players on a fixture.

## The table

- P W D L GF GA GD Pts, from Sportmonks' standings for each competition, not worked out by us
  (Craig, 9 Nov 2026, on #1196). `S18.2`
- Each club's mark before its name (`spec/12`, Club colours; 31 Oct 2026).
- Live during matches, provisional until they are final. While a gameweek is live, each club shows
  how many places it has moved since it began (Craig, 10 Nov 2026, on #1032: "Live table"). `S18.4`
- Lines mark the European places and relegation: "League table needs relegation/Europe lines"
  (Craig, 10 Nov 2026, on #1032). How many places each line marks is held per competition. `S18.5`
- A club's points deduction: the admin overrides its total points (Craig, 1 Nov 2026: "you hard
  override the total points"; #898).
- A total he sets stays until he changes it, whatever the club's results, and one press goes back to
  Sportmonks' own number (Craig, 25 Dec 2026, approving its picture: "Yes, build them"; #3991). `S18.12`
- Clubs level on points are split by the real competition's own tie-break order, held per
  competition as data, not built in: "but remember to scale for other leagues" (Craig, 1 Nov
  2026). The Premier League's is its rule C.17: points, goal difference, goals scored, then
  head-to-head between the tied clubs, then a play-off; if one of their matches is never played,
  head-to-head is skipped and they stay level (Craig, 1 Nov 2026: "Follow the real PL rule";
  #899). Another competition (SPEC.md, Later: Other leagues) brings its own order.
  Dropped 9 Nov 2026 (#1196): the table now comes from Sportmonks' standings. `S18.1 withdrawn`

## Club pages

- A page for each real club in a competition the league plays, the same in every competition
  (Craig, 12 Nov 2026: "nah we can make a club page, no reason not to, its important"). It holds
  the squad, who owns whom in the draft league, and doubts. `S18.11`
- Club pages (the squad, who owns whom in the draft league, doubts) come after the mini beta. No
  set-piece takers: "we didthced set piece taker (unless its a role)" (Craig, 9 Nov 2026, on
  #1196). Brought forward 12 Nov 2026 (`S18.11`); set-piece takers stay out (SPEC.md, Out of
  scope). `S18.3 withdrawn`
- A club's name opens its page wherever it shows, as a link; its mark doesn't: "click the name
  anywhere, not the crest, like a hyperlink" (Craig, 12 Nov 2026). It sits under Football. `S18.6`
- The header: the club's mark and name, its table place, its last five results, and its next match
  as an opponent card (their table place, their form, how many days away). The club's top three scorers in the
  league's points are beside the squad, and its stadium, capacity and manager are in the header
  (Craig, 12 Nov 2026; their places from the picture he approved). No ownership line: "you already have that info in table", the Squad tab's team
  column (Craig, 12 Nov 2026). The top three are the club's three with the most season points;
  a tie goes to points per game (Craig, 12 Nov 2026). `S18.7`
- A Squad tab, players grouped GK, DEF, MID, AM, FWD (Craig, 12 Nov 2026: "GK DEF MID AM FWD"):
  DEF is CB, FB, WB; MID is DM, CM, WM; AM is AM, W; FWD is SS, ST; a player goes by his first
  position. Each with his positions, his team in the league
  or Free agent or Waivers, his season points, his points in each of his last five gameweeks, his
  starts and minutes, and a doubt chip, a greyed placeholder until the status chips are settled
  (`docs/to-grill.md`) (Craig, 12 Nov 2026). A row opens the player card, where claims and pick-ups
  live; the club page has no buttons of its own (Craig, 12 Nov 2026). The last five gameweeks are
  the last five finished Premier League gameweeks, the same for every row, as Scouting's are: a
  double gameweek adds its matches up, a gameweek he didn't play shows "—", and before the
  season's first match they are last season's final five, with last season's starts and minutes.
  The squad is the club's current players: one sold mid-season shows at his new club with his
  whole season's points, and one who left the Premier League isn't listed (Craig, 12 Nov 2026).
  `S18.8`
- A Fixtures tab: the club's matches this season in the competitions the league plays, each with
  its gameweek, home or away, and its result or kick-off, opening its match page. No difficulty
  colours, as on the Football page (Craig, 12 Nov 2026). `S18.9`
- Points, form and the top scorers are in the league's own rules, the same numbers as the player
  card and Scouting (Craig, 12 Nov 2026). `S18.10`
- The Premier League's pages show the season being played, in a finished league too (Craig, 30 Dec
  2026, on #4394). `S18.13`
