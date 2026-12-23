# Where positions come from

How each player's positions are worked out ([spec/06](../spec/06-positions.md)), and what the
data decided along the way. They come from Sportmonks' lineups (#1427); the formation table was
built from the Premier League's team sheets before that, read from Craig's Mac on 20 Oct 2026: both seasons'
fixture lists, all 900 team sheets of the 450 matches played, and both seasons' squads.

**Contents:** [The seam](#the-seam) · [The team sheets](#the-team-sheets) ·
[The formation table](#the-formation-table) · [The labels](#the-labels) ·
[When positions change](#when-positions-change) · [Held, and read](#held-and-read) · [The sync](#the-sync)

## The seam

`positionsOf` in `convex/positions/positions.ts`: his starts, Sportmonks' label for him, the admin's say,
the approve mode, the change thresholds and the gameweek boundary in; each position with its
source (starts, label, admin), whether it is confirmed and whether it is flagged out, with his
proposals (what his starts give that the admin has not approved) and the positions a run elsewhere
removed.

- His newest 38 starts count, last season's and this; 3 at a place give its position. A
  substitute's appearance is never a start.
- At first (`proposals`) a position from starts counts once the admin approves it. In
  `countAtOnce` it counts at once, unconfirmed, and waits in his queue until approved.
- With no start-position counting he plays on his label, unconfirmed until the admin approves him
  (which confirms that label while it stays the same).
- A position the admin sets stays until he removes it, support striker included. One he removes
  stays off, whatever starts or the label say, until he sets it again.

## The team sheets

The Premier League's, which built the table; Sportmonks' lineups are read through the same one.

- The formation table is keyed on the sheet's label and drawn as the sheet draws it, so
  `formation_place` is not read: a start's line and place say where he played.
- Every 2025/26 sheet labelled 4-5-1 (six) draws a 4-3-2-1, its two the wide men of the five.
  The label is kept, and has its own row.
- Manchester City's sheet at Coventry (fixture 128950, 5 Sep 2026) draws Enzo Fernández, listed on
  the bench, and not Nico O'Reilly, listed as starting. That match is refused: never filed, read
  again every run and named in the run's `matchesRefused` until the feed corrects it.

## The formation table

`FORMATION_PLACES` in `convex/positions/positionTables.ts`, 19 formations, every one seen; the rule they
follow is the comment above it. Where the rule left a choice, the labels of the men who started
there decided:

- A 3-4-2-1's two behind the striker are W: more wingers than anything else, 115 of 240 men
  (Pino 27 starts there, Sarr 22, Mbeumo 16), with 50 attacking midfielders and 38 strikers.
- A 4-5-1's two are W: of the six sheets' twelve men, six wingers and four forwards (Bowen twice,
  Bakwa, Hutchinson); one sheet put a full back and an attacking midfielder there (Bogle,
  Aaronson).
- A 4-3-2-1's two are CAM: 12 of its 18 men were attacking midfielders (Cherki 7), the rest wingers.
- A 4-2-2-2's two are CAM, which the labels do not settle: of 14 men on 7 sheets, 4 wingers, 5
  midfielders, 2 attacking midfielders, 2 full backs and a striker. CAM or W is Craig's call.
- The middle of a 3-5-2's and a 3-5-1-1's five is CDM: centre-backs and holding midfielders.
- A 4-1-4-1's and a 5-4-1's wide men are WM by the rule, though most were wingers (Doku,
  Semenyo): a winger who also plays a 4-3-3 or a 4-2-3-1 gets W from those.

A formation not in the table is reported (`unknownFormations`), never guessed. A start it can't
place counts at the detailed position Sportmonks sends for him in that match, where it sends one
that names a single position (`startPosition`), and otherwise gives nothing.

## The labels

Sportmonks' label for a man is his detailed position ("Left Back"), or else his broad one
("Defender"), as this season's squads give it. `labelPositions` maps each; a clear one is one
position, and the broad ones give every position they could mean (`S06.4`).

The Premier League's, read until its sync goes: a label is sides then a role ("Left/Right Full Back"). The sides are dropped,
except for an attacking midfielder: CAM in the centre, W out wide, both with no side named. Clear
roles map straight across; the three vague ones give every position they could mean: Defender
CB FB (spec/06), Midfielder CDM CM WM CAM, Forward W SS ST. All 54 labels seen are pinned in
`tests/convex/positions/positionTables.test.ts`; an unseen one gives nothing and is reported (`unknownLabels`).

This season's squads leave some men out (Romero, Vicario and Spence at Spurs), so a man's label
is his squad's, else the newest sheet's that names him.

## When positions change

`startsElsewhere` in `convex/positions/positionChanges.ts` (spec/06, When positions change): for each
position his starts give him, how many of his newest starts in a row were at a place that gives
another. At the admin's `flagAfter` (3 until he tunes it) it is flagged; at `removeAfter` (6) it no
longer counts, nor is it proposed.

- Only positions from starts, approved ones included. One the admin set stays until he removes
  it, and a label's positions are not from starts. With every position from his starts removed he
  plays on his label, as a man with too few starts does.
- A start that gives no position (a sheet that drew none, a formation the table doesn't know)
  neither adds to a run nor ends it. One start back at a position ends its run, and a removed one
  counts again while his window still holds 3 starts there.
- Only between gameweeks: the starts judged are those before the last of the league's own
  deadlines the newest positions sync ran after (`judgedBefore` in `positionSettings.ts`), never
  FPL's (#895), so a sync within a gameweek moves nothing; the sync's time stands in for the
  clock, which a query can't read. Before any sync, or the league's first deadline, every start
  is judged. Gaining a position is not held back this way.
- So a player's positions can differ between leagues until each has passed its deadline. Nothing
  more is saved: each read works the cut-off out from the league's deadlines (`positionsNow(ctx,
  leagueId)`), costing one read of its rules and passed deadlines a query, whatever its team count.
  What no one league owns (the admin's queue, each player's stars) uses `EVERY_LEAGUE`: the latest
  deadline any league has passed, reading every league's (5-6 for ~80 teams).
- Nothing is refused for it: losing a position never makes a squad illegal (spec/06).
- The manager is warned (#23, Craig's answers of 5 Nov 2026): `positionWarnings.ts` files a Mail
  letter to whoever owns him in each league when a position is flagged and again when it is lost,
  each naming the position and the gameweek it counts from (the next a lineup can be saved for).
  It runs after every good positions sync and every admin change to positions or how they count;
  `positionWarnings` keeps which steps each team was told, so each is told once, and forgets one
  that no longer stands. The admin removing a position by hand sends the same letter to each owner
  who held it. A classic league's manager is told only of his players' lines (`S22.22`). Nobody is
  moved: he stays where he stands until his manager moves him.

## Held, and read

`playerPositions`, one row per player keyed on his `code`, apart from `players` so the
six-hourly football sync never touches it: his newest 38 starts and his label, from the feeds,
and the admin's approvals and corrections, written only by his functions. `positionsOf` runs on
every read (`positions/playerPositions:ofPlayer`), so neither a change of approve mode nor a corrected
table needs a recount. The approve mode and the thresholds are platform settings, one
`platformSettings` row each, absent until he sets it (#200; the old one-row `positionSettings` is
read as a fallback until `positions/positionSettingsMove` has run); `sportmonksLineupsRead` each match filed.

The admin's functions, his alone by his email on the server (#124): `queue` (new signings, the
men whose starts wait for him, and positions flagged or removed), `ofPlayer`, `find`,
`approvePlayer`, `approveClub`, `setPosition` (SS is set this way) and `removePosition`, in
`convex/positions/playerPositions.ts`; `setApproveMode` and `setChangeThresholds` (whole numbers,
flagging after 1 or more, removing after more than that and at most 38; refused with why
otherwise) in `convex/positions/positionSettings.ts`. The dashboard's screen is built.

## The sync

`npx convex run football/sportmonks/sportmonksPositionsSync:run '{"trigger":"manual"}'`, then
`football/sportmonks/sportmonksPositionsSync:latest`. For each competition that is on and marked
`positionsRead` in `sportmonksCompetitions`, it reads the league's last season and this one's
fixtures, the lineups of up to 250 played matches not yet read, oldest first, 50 a call, and this
season's squads for the labels. A run with matches left carries on at once, by hand or by the cron,
while it still files some, so the first load needs one command. A match filed is a row in
`sportmonksLineupsRead` and is never read again, so a run that finds nothing new writes to no
player's row.

Each competition's run is a row in `sportmonksPositionsSyncs`. A failed read fails that run alone,
keeping the matches filed before it and every position held. A match whose lineups can't be read as
sent is refused alone, named in the run's `matchesRefused`, and read again next run. A cron runs it
daily at 06:00 UK time (`S06.8`, `convex/crons.ts`) where the timed jobs are on, since positions
change only between gameweeks and a matchday's lineups are final by the next morning.

Craig's check before it is used (`S06.3`): `sportmonksPositionsSync:regulars '{"season":2025}'`
lists each man with 19 or more starts that season, his club, and the positions his newest starts
give him. The count is kept by season (`startsBySeason`), so last season's list stays whole as this
season's starts push the old ones out of his 38.

The Premier League's own sync (`positions/positionsSync:run`) has no cron and goes with #3459. It
writes rows on FPL's codes: never run it on a deployment whose players are on Sportmonks' ids.
