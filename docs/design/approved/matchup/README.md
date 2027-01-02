# The matchup

Route: `/matchup`, checked on `/matchup?preview=manager`.

**Contents:** [The pictures](#the-pictures) · [Approved](#approved) · [The Football Manager idea](#the-football-manager-idea) · [Interaction notes](#interaction-notes) · [What each tile says](#what-each-tile-says) · [Placeholders](#placeholders) · [Builds it unblocks](#builds-it-unblocks) · [Canvas](#canvas)

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: manager, who has played and Tactics share one line under each name, the side panels drop
"Line-up", and the scoring notice sits under the gameweek.

## The pictures

- `1440.png`: a live Saturday in GW9 as Saka Potatoes' manager sees it, with the opponent's Wood
  tapped so his breakdown shows at the top of the centre column.
- `1440-stats.png`: the same live Saturday with the centre column on Stats and nobody tapped: the
  lean view it opens on, each player's minutes, how he scored in words and his points, starters then
  the bench greyed (source `Matchup-Stats.dc.html`).
- `1440-stats-every.png`: the same, with Every stat ticked: the full table, a column per stat, each
  code's full name on hover (source `Matchup-Stats-Every.dc.html`; #2334).
- `1440-states.png`: the same matchup as the commissioner sees it, in a league with two games a
  gameweek: Override total under each team, the game switch under the score, Kroos Control on the
  auto team, the vidiprinter's "Commentary delayed", and nobody tapped, so the vidiprinter takes the
  whole centre column.

## Approved

8 Nov 2026: Craig, "Yes match up page it's fine for now". Before it, in the same session:

- He wanted ideas from Fantrax, Draft Fantasy, Sleeper and other sports' fantasy sites.
- He took Claude's recommendations on four calls: a count of who's left under each name, no strip of
  the league's other games, pitches rather than rows paired slot against slot, and every run shown
  with a switch.
- "Our shirt too small" and "Bench looks terrible": the bench became a row of tiles.
- "lots of text and rows": each label was cut to two rows.
- "Look at how FPL and draft and sleeper have the player tiles on pitch, much easier to read": the
  tiles became FPL's, a card with a big shirt, a white name plate and one strip.

18 Nov 2026: Craig, of the Stats view, "Approve it". On the way: "Vidiprinter while live" (which
view opens first), "League's scoring stats" (where the columns come from) and "Yes, same as the
tile" (a row opens his breakdown).

10 Dec 2026: Craig, of the lean Stats view, "Approve". He asked for fresh looks ("Looks like a sea of
columns and stats. Should all the stats be the first default view"); the four reviewers (FM player,
fantasy manager, UX, PM) went over the 18 Nov picture, three of them for a lean default, and he chose
"Lean, grid on switch", "Only scored stats", "Pitch, then by Pts" and "Last column" (`spec/10`,
S10.17 to S10.20). FPL and Sleeper lead with points and keep the detail behind the player; ESPN and
Yahoo open on the full grid.

## The Football Manager idea

FM26's Match Day overview: the two formations flank a centre column, which holds what's happening.
CM 99/00's live player ratings put both sides' players face to face. From FPL's points pitch and
Sleeper: the player tile, a card with a big shirt, a white name plate and one strip, and the points
as a figure on the tile. From Fantrax, Sleeper and MyFantasyLeague: how many have played, are live
and are still to play. Their organisation, never their colours.

## Interaction notes

- A match's points no longer end with "Scored under the site's scoring" while there is no version to name (Craig, 30 Dec
  2026; spec/14 `S14.45`). The picture was drawn before that.
- Under each team's standing, "Tactics +27": what its roles and instructions earned over the men and
  matches that count, already in its score, as its hover says; none in a classic league, for the
  league's average, or before any of its men has played (Craig, 1 Jan 2027, on the third playtest:
  "Yes"; `spec/10` S10.28). The picture was drawn before it.
- A sub who came on says "On for Scott" under his name plate, in his Stats row and at the top of his
  breakdown, beside the orange edge; the man he replaced says "Rice came on" in the same places
  (Craig, 1 Jan 2027, on the third playtest: "Yes"; `spec/10` S10.29). The picture was drawn before it.
- The formation beside a team's name is the one drawn once auto-subs are made (`spec/10` S10.31), and a
  man who never got on says so at the top of his breakdown, "He didn't play, so Rice came on" (S10.32)
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them").
- While the live feed has no lines the centre column opens on Stats, and on the feed once it has one
  (Craig, 1 Jan 2027: "Yes"; `spec/10` S10.33). On a phone a matchup that opened on Stats stays there, as the
  swap would move the page under him.
- Beside "Not final", in the manager's own matchup, "7 behind. You've 2 to play, they've 4." On a phone it
  has its own row under the names. While it shows, the line under each name drops its "to play" count
  (Craig, 1 Jan 2027: "Yes"; `spec/10` S10.34). With nobody left to kick off it counts the men still on,
  "28 ahead. You've 4 still on, they've 9.", and the "live" count goes from under the names instead. The
  picture was drawn before it.
- At the foot of each shirt, bench included, the match page's ball, boot and cards, one for each goal,
  assist and booking: two in the left corner, two in the right. More than four are one of each kind with its count
  (Craig, 1 Jan 2027: "Yes, add the icons to the Matchup shirts"; `spec/10` S10.35). The picture was drawn before it.
- ◄ GW9 ►: the gameweek before or after. The game switch under the score picks the game, in a league
  with more than one a gameweek; opened without one, the first game drawn (`spec/10`, S10.2).
- A team's name, at the top or in the Stats view: opens that team's page (`spec/12`, S12.68; Craig,
  29 Dec 2026). League average opens nothing.
- A player's tile, on the pitch or the bench: selects him, and his breakdown for this match shows at
  the top of the centre column, his role's line included (`spec/10`; `spec/14`, On screen). A white
  box marks him on the pitch, and a cyan bar marks his lines in the vidiprinter. The cross closes it,
  and the vidiprinter takes the whole column again.
- In the breakdown: the match (`NFO 1–0 BRE 67'`) opens its match page (`spec/10`, The match page);
  Player card opens his card.
- Runs: shows or hides every starter's run on that pitch, as on the Tactics pitch (`spec/05` Runs).
- Override total: the commissioner's, co-commissioner's and admin's only, under each team's name. It
  sets the team's total for the gameweek, with a reason that goes to the league in Mail, and becomes
  "Remove override" once set (`spec/14`, S14.3 to S14.6). Managers never see it.
- The vidiprinter scrolls inside its panel, newest first.
- 2 Jan 2027, neither drawn: a goal's line ends with its match and score, "ARS 2–1 CHE" (`S10.37`), and a
  bench man's points read "+4 (bench)" with his team's column empty (`S10.38`).
- Vidiprinter | Stats, the centre column's tabs: the vidiprinter opens first while anyone is still
  to finish, Stats once the gameweek is over (`spec/10`, S10.15).
- The Stats view: per team, its name and total, then Pos, Player with his club, Min (a live
  player's minute in cyan), Points from and Pts; then "Bench, not counted", greyed. Points from
  lists in words what earned or cost him points, his role's points last ("Goal, assist, conceded 1,
  role +1"); minutes alone leave it empty, since Min shows them. A player yet to play shows his day
  and "–". Players run in pitch order while anyone is still to finish, highest points first once
  the gameweek is over (S10.19). It scrolls inside its panel. A row opens his breakdown at the top
  of the centre column, as his tile does (S10.16).
- Every stat, the switch in the tab bar: shows the full table instead (`1440-stats-every.png`):
  Min, a column for each stat someone in the matchup scored this gameweek (S10.18; the picture's
  are a sample), Role + and Pts. Each code's full name shows on hover and to screen readers
  (`spec/14`, S14.30).

## What each tile says

- On the shirt: his minute ("67'", "45+2'", "Live" before there's one), "FT", or the day he plays
  ("Sun"), with the kickoff time for screen readers; his points in the figure badge, "–" before he
  plays.
- The white name plate: his name. An orange edge down its left side: he came on as an auto-sub.
- The strip, in his area's colour: his slot's position label and his role in full ("ST Poacher").
- The bench: the same tile, greyed, in bench order. An orange "Off" on a starter who had no minutes
  and was replaced.

## Placeholders

None: everything on it is data the site holds or a spec'd build.

| Not drawn | Waits for | Where it's tracked |
|---|---|---|
| Team crests, and each side on its team's colours | crests (later) | SPEC.md, Later |
| A team's total explained (who started, who came off for whom) | later | SPEC.md, Later |

## Builds it unblocks

- #850: each starter's position label and run on the matchup's pitches.
- #903: the team override's control on the matchup.
- #878: each side's formation, named by its preset until edited.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, under "Matchup". The boards `Matchup.dc.html`
and `Matchup-States.dc.html` are saved here beside their pictures. The marker comparison
("Matchup · the pitch's markers compared") is on the canvas only.
