# Table and fixtures

Route: `/table`, checked on `/table?preview=manager`.

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: the season, the gameweek and "not final" sit in the title bar, the table has no title bar of its
own, and the games have no League head until a cup shares the gameweek.

## The pictures

- `1440.png`: the League tab after GW9, as Saka Potatoes' manager sees it, in a league of eight.
  The table is on the left, and GW9's Fixtures are on the right. They are grouped under League and
  the Cup's semi-finals, played the same gameweek.
- `1440-live.png`: GW10 live, in a league of nine. The table is marked Provisional, each team's live
  result is an outlined form chip, and Fixtures says Live. The team left over plays League average,
  and Hull Hearts is on the auto team.
- `1440-total-points.png`: a total-points league: Pos, Team, P and Pts (the points scored), with no
  fixtures and no tabs.
- `1440-cup.png`: the Cup tab, a placeholder 8-team bracket: quarter-finals GW8, semi-finals GW9,
  final GW10. The final's scores are outlined until it is played.

- `1440-scoring.png`: the Scoring tab, Player scoring for every manager: the site's set by area,
  the picked rule's values on the right, and the set's patch (`spec/12` S12.19). Its source is
  `Table-Scoring.dc.html`.
- `1440-draft.png`: the Draft tab, the finished draft (`spec/04` S04.55, S04.69 to S04.72). Its source
  is `Table-Draft.dc.html`, on the canvas <https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>. Its
  figures come from a test draft of nine teams and 16 rounds.

## Approved

8 Nov 2026: Craig, "Yes to all". On the way there, Craig answered these:

- Cups are handled now as a placeholder: "Doesn't need to be building cups, just a placeholder like a
  8 team bracket and its matches. We need to handle it". So the screen has League and Cup tabs, and
  Fixtures groups a gameweek's games by competition.
- The Form column stays on the table (the approved form chips, the last five, oldest first).
- Fixture edits wait for the commissioner screens (spec/09, by August per spec/15).
- A team row doesn't open a team panel. Position-change arrows are not wanted. Since 29 Dec 2026 a
  team's name opens that team's own page instead (spec/12 S12.68).
- Until a league has a cup, the Cup tab is an empty bracket of outlined placeholders, with no made-up
  teams or scores. Since 27 Dec 2026 the built site hides the tab instead (see Placeholders; spec/12
  S12.64).

The cup's rules stay open for the cups grill (SPEC.md, Later; `docs/to-grill.md`, Cups and a
plate): seeding, legs, a level tie, and who plays the plate. The picture draws one leg a round and
no seeding rule. Its sample teams and scores are the picture's, never the build's.

18 Nov 2026: Craig, "Approve all four", on the Scoring tab (with Home's Run the league panel and
Commissioner's Invites and Squads tabs). It reads only: the admin changes the set in the rules
editor (`spec/14`, The rules editor: "the admin's editor for the site's set", 25 Oct 2026).

31 Dec 2026: Craig, "Yes, save and build", on the Draft tab, asked for after seven of eight
playtesters wanted a draft report. The idea is Yahoo's NFL draft recap, without its grades: a grade
mostly rewards agreeing with the site's own ranking.

## The Football Manager idea

FM's competition screen: the table is the page, the round's fixtures and results sit in a side
panel with ◄ round ►, your club's row is picked out, and a Form column holds the last five. FM's
competition switcher and FotMob's Knockout tab gave the League and Cup tabs. FPL gives a cup its own
page beside the league. From Draft Fantasy, Fantrax and ESPN: points for and against, with points
for splitting teams level on points. Their organisation, never their colours.

## Interaction notes

- **League, Cup** on the title plate switch the competition. Both open on the same gameweek.
- **The table:** Pos, Team, P W D L, F and A (fantasy points for and against, in tenths), +/-, Pts,
  Form. Your team's row has the cyan edge. Teams level on points are split by the league's
  tie-breaks (its rules, `spec/03`; the first rules' is points for). A team on the auto team has the
  Auto team chip after its name, and hovering it says what the auto team does.
- **Live:** points move in the table during a match. The table plate says Provisional, and the live
  result is the last form chip, drawn as an outline until it locks. The Fixtures plate says Live.
- **Fixtures:** ◄ GW ► steps through the gameweeks the league plays. Each score opens its matchup,
  and is underlined only under the pointer or with focus. A gameweek not yet played shows "v". With
  a cup that gameweek, its games follow under their own head.
- **A team's name,** in the table and in Fixtures: opens that team's page (spec/12 S12.68; Craig, 29
  Dec 2026). League average opens nothing. While the commissioner can swap a gameweek's fixtures,
  its names are the swap's buttons instead (spec/09, Fixture edits; the
  [`auto-team`](../auto-team/README.md) picture `1440-fixture-swap.png`, approved 9 Nov 2026).
- **The Cup's bracket:** each round heads its column with its gameweek. In each tie the winner is
  white and the loser grey, and screen readers hear "won" or "lost". A played tie opens its matchup.
- **The Draft tab** is there once the draft is over, never before, nor in a league that pressed "We're
  not drafting" (it has no draft to show).
- **26/27, 25/26** on the title plate set the points of the whole tab: squads, both lists and board.
- **A team's name** on the Draft tab opens its page; **a player's name**, on the board too, opens his card.
- **The board:** its team names stay in view as it scrolls. A pick the draft made says "auto", and its
  label says it was picked for them. A traded pick says "via" and the team it came from, as the draft
  room's board does (`spec/04` S04.33). With more teams than fit, it scrolls sideways inside its panel.
- **The best figure in each of Keeper, Defence, Midfield and Attack** is white and heavier, and
  screen readers hear "best". Your own squad, picks and column are lit.

## Placeholders

- The Cup tab, until cups are grilled and built: an empty bracket of outlined boxes. Built, the tab
  is hidden until cups are, and its old address opens League (spec/12 S12.64; Craig, 27 Dec 2026).
  The pictures still draw it: that difference is approved.
- Team crests are not drawn (SPEC.md, Later). They go before the team's name once they exist.
