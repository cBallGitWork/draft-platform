# My team: Tactics

**Contents:** [The pictures](#the-pictures) · [Approved](#approved) · [The Football Manager idea](#the-football-manager-idea) ·
[Tap to swap, 10 Dec 2026](#tap-to-swap-10-dec-2026) · [Last GW, 10 Dec 2026](#last-gw-10-dec-2026) · [Two marks, 28 Dec 2026](#two-marks-28-dec-2026) · [Redrawn 2 Dec 2026](#redrawn-2-dec-2026) · [Interaction notes](#interaction-notes) · [Placeholders](#placeholders) ·
[Classic mode](#classic-mode) · [Settings](#settings) · [Canvas](#canvas)

Route: `/team`, the Tactics tab, checked on `/team?preview=manager`.

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: My team's title bar holds the tabs,
the scoring notice, the deadline and the opponent, and says when Away mode is on (`S12.85`); its switch is on
Settings. The toolbar is gone: the pitch's own bar has the list of formations, Undo, Best XI and Show movement, and
Attacking and Defending are picked in Instructions (`S05.93`). The squad list has no title. Each man on the pitch
shows his next match, not his role (`S05.63`), and his role menu opens from the squad list alone. A refused move,
who came in and who dropped out, and what happens if he does nothing sit at the top of the right-hand column, and
under the pitch on a phone. Classic mode keeps its strip of positions and limits. On a desk
narrower than 1376px the right-hand column stacks with the squad list beside the pitch, notes over it and panels
under it, so the role menus are never covered (S05.45).

## The pictures

- `1440.png`: the Tactics tab at rest, nobody tapped (source `TacticsA9a.dc.html`).
- `1440-selected.png`: Caicedo tapped, his panel open on top of the right column, his row and his
  pitch cell marked, Rice and Tonali lit with a dashed edge as the players he can swap with, the
  Last GW block under Last 5 in role (`TacticsA9a-Selected.dc.html`).
- `1440-formations.png`: the formation window opened from All formations, on Classics, with AC Milan
  picked and previewed (Formation card A8).
- `1440-formations-presets.png`: the same window on Your presets, with 4-3-3 press picked and
  previewed, and the Save preset… tile (Formation card A8, presets).
- `1440-role-menu.png` and `390-role-menu.png`: the role menu dropped from Rice's Role ▾, drawn over
  the built page (Craig, 28 Dec 2026: "Yes, build and ship").
- `1440-role-card.png`: the role card, opened by More about roles for Caicedo, Metronome in use, Engine
  previewed, GW4 tapped (Role card B1, source `RoleCardB1.dc.html`).

On 1 Nov 2026 Craig floated that the slot behind the striker could read SS, the support striker,
as in the 4-4-1-1: "maybe am becomes a ss (like a the 4-4-1-1)". Settled 18 Nov 2026: the
label follows the role played there (`spec/06` S06.10). The formation pictures were taken again from the latest Formation card
A8 the same day and look as before: neither previews a 4-4-1-1, and the Arsenal Invincibles tile's
thumbnail has no labels.

The pictures still say "Role fit": it now reads "Suits" on every screen (Craig, 10 Dec 2026, on #3154).

Not drawn: until the league's draft is done the tab has no pitch, list, formations or instructions,
only "You'll pick your team once the draft's done" and a link to the draft room (`spec/05` S05.106;
Craig, 1 Jan 2027). See it on `/team?preview=manager&draft=before`.

## Approved

1 Nov 2026, Craig:

- Tactics: "9a better, happy with that for now". Earlier, of A8: "yes a8 looking better".
- The formation window: "ok presets much better, will do for now".
- The role card, 9 Nov 2026: "go ahead". On the way: preview then a button; the slot's fixed
  order; a tapped match shows what earned the role's points; his season per 90 for the role's
  stats, ranked ("6th"); where he moves on a small pitch; a word beside the stars; "Punishes" for
  the bad side; no notes on the obvious.

## Tap to swap, 10 Dec 2026

Craig, "Approve", of tapping a player to pick him up (#2446, the fresh-eyes testers' "info dump"
and their fumbled swaps): the tap lights who he can swap with, as `spec/05` says, and the panel's
Move button goes. On a line saying what a formation change does: "Dot treat user like idiot they
know what would be needed", so none. The 2 Dec redraw had already cut the rest of the dump.

## Last GW, 10 Dec 2026

Craig, "Approve", of the Last GW block in Caicedo's panel (#3180, for #2445; `spec/12` S12.44):
a grey "Last GW" bar with the gameweek, the match ("CHE 2–0 WOL FT", which opens its match page)
and his total, then a line per category with its rule under it in muted ink, as the matchup's
breakdown has them, his role's line last, and the scoring set's version. The lines are a sample.

## Two marks, 28 Dec 2026

The pictures draw one mark a man: the yellow card, one booking from a ban, is Caicedo's (`spec/05`
S05.60). A man with two marks wears both, the other mark first and the yellow card after it, as
S05.60 orders them (the red cross, then the yellow card). On the pitch the second sits below the
first at the shirt's corner; in the table's rows it sits beside the first. No picture draws a man
with two; this is Claude's call on a small look detail under Craig's standing answers (#4024), not
a new approval.

## Redrawn 2 Dec 2026

Both modes, to Craig's cuts (2 Dec 2026), then "Yes, save it" the same day:

- The player panel drops Last and Season and shows only the two fixtures after the Next column's (GW10, GW11).
- Lineup check goes: a doubt or ban is the chip after the name only, its words on hover and in the panel.
- After a name, a position he could lose is orange words, "ST?", and one he stands out of position
  at is an orange chip; a man with several tags carries them on a second line (`S06.27`; Craig, 1 Jan
  2027).
- The GW opponent box goes: its table place and form join the header's "v Kroos Control". With more than
  one opponent in a gameweek (`spec/03`), "v, 1 of 2 ▾" picks the other (Craig: "we can use a dropdown").
- Classic's Positions legend goes. With nobody picked the right-hand slot is empty: it is where the panel
  opens. Filling it with the opponent's eleven was weighed and dropped, as a rival's lineup is hidden
  before the deadline (`spec/10`).
- Penalty saved +5 is listed for goalkeepers only (no picture shows a goalkeeper's list).
- Role points in the panel are words, never figures ("Rewards tackles won, costs shots"), until the
  backtest sets the thresholds (`spec/05` Roles: whole points, never decimals; Craig, 2 Dec 2026).

Claude's fixes from the review panel and the voice review: GW8 and Season sit beside Next; Move sits by
the name at the top of the panel; a refused swap is the alert strip in the toolbar row, so nothing below
moves; the lit and unlit players read "can swap with Mbeumo" / "can't come off" to screen readers;
"4 bookings, Ban at 5, before GW19" (S05.60); "Injured"; "Can play"; the panel title names no side; the
pitch grows to end level with the table, and a formation's empty row closes up (plate.md, The pitch).

1 Jan 2027, Craig, "Yes, build all six": while a man's Next, gameweek and
Season load, each cell shows a muted "…", its size unchanged (`spec/12` S12.112).

## The Football Manager idea

FM27's Tactics Overview: the pitch and the selection table side by side, so a manager sees his shape
and his whole squad at once, with the team's meters across the header (the deadline, the next
opponent, last gameweek, form, the table). Its organisation, never its colours.

## Interaction notes

- A match's points no longer end with "Scored under the site's scoring" while there is no version to name (Craig, 30 Dec
  2026; spec/14 `S14.45`). The picture was drawn before that.
- A player, on the pitch or in a row: opens his panel on top of the right column (his roles for
  the slot, the team tactic's line for him, Last GW and Player card) and picks him up at once:
  everyone he can swap with gets a dashed edge, on the pitch and in the table (`spec/05`, Moving
  players). Tap a lit player to swap them, or drag him onto one. No Move button and no hint line
  (Craig, 10 Dec 2026). The cross puts him down and closes the panel.
- Up and Down, on a bench player's panel: move him one place along the bench.
- A role in a starter's panel: one press plays him in it, and the panel stays open (Craig, 27 Dec 2026:
  "I'd do it all"; `spec/05` S05.45). More about roles still opens the role card.
- The Role ▾, on the pitch or in a row: drops the role menu (`1440-role-menu.png`,
  `390-role-menu.png`; `spec/05` S05.45): the slot's roles with his stars, the one he plays lit. One
  press plays him in it and closes the menu; More about roles opens the role card. A press anywhere
  else, Escape, or the role again closes it.
- The Formation keys (4-4-2, 4-3-3 …): reshape the pitch to that formation.
- All formations: opens the formation window (below).
- The Team tactic ▾: opens the team tactics the formation unlocks.
- A preset key (4-2-3-1 balanced …): applies its formation and each slot's role.
- Save preset…: saves the formation and each slot's role in use now, never the players.
- Undo: back through every move since the tab was opened (`spec/05`).
- Quick Pick: fills the current shape with the best eleven by stars (`spec/05`).
- The Runs tick: shows or hides every starter's run (`spec/05`, Runs).
- The opponent's name, in the header: opens the matchup. "v, 1 of 2 ▾", with more than one
  opponent: picks which one the header shows.

### The formation window

- Left, the groups: Your presets, then Formations (Back 3, Back 4, Back 5), Classics, Modern.
- Middle, the group's tiles; tapping one picks it.
- Right, the picked one's preview: its pitch with each slot's role, and its lines.
- Use this applies the pick; Cancel and the cross close the window with nothing changed.
- A preset or a classic applies its formation and all eleven roles. A plain formation keeps each
  starter's role where his new slot offers it, as the Formation keys do; a starter whose new slot
  doesn't offer his role starts on his best-star role there (`spec/05`, Roles).
- The players stay: each moves to a slot of the new shape in his own area, and anyone left without
  a slot goes to the front of the bench (`spec/05`, The pitch).

### The role card

- A role's row: previews it on the right; the cyan bar and "In use" mark the role he has now.
- Play him as …: saves the role (#848); Cancel and the cross close with nothing changed.
- A match row: opens that match's role line under it (spec/05, `S05.2` wording).
- Star words: 5 Outstanding, 4 Very good, 3 Good, 2 Fair, 1 Poor; a half star rounds down.
- Still to draw from the spec: "No matches yet", "?" and "—" stars, read-only after the deadline.
- His stat ranks are against everyone who can play the area with 3 or more matches, per 90 over the
  season (Craig, 25 Dec 2026; spec/05 `S05.87`).

## Placeholders

Each shows in its place and size until its data comes.

| Placeholder | Waits for | Where it's tracked |
|---|---|---|
| Team tactic: the ▾, the pitch bar's name, the right column's "4-2-3-1 unlocks" box, the pink marks on the Anchors, the panel's team tactic line | Team tactics aren't specced: they are the second release's team instructions (SPEC.md, Second release) | to-grill: Team tactic per formation |
| The formation window's Unlocks and Costs lines | the same | to-grill: Team tactic per formation |
| A classic's text and its Gains and Loses lines (marked sample) | settled: Claude drafts each from its real history, Craig's edits win (`spec/05` S05.61) | `spec/05` S05.61 |
| Preset names (marked sample names) | a manager's own saved presets | `spec/05`, The pitch |
| "Last 5 in role" | what it counts; scouts decide whose stars a manager sees (#375); Suits and the panel's stars are built (#11) | #375 |
| The Next column and fixture chips' colours | where fixture difficulty comes from | to-grill: Where fixture difficulty comes from |
| The status chips after a name, their words on hover and in the panel | settled: the chips and the booking chip (`spec/05` S05.57-S05.60), squad news (`spec/12` S12.8) | `spec/05`, What the pitch shows |
| The formation window's group counts (Back 3 5, Back 4 12, Back 5 4, Classics 6) | the league's presets and the classics listed; the picture's counts are sample | `spec/05`, The pitch |
| The formation window's Modern row ("to come") | the modern sides to list, drafted by Claude as S05.61 has it | `spec/05` S05.61 |

"Last 5 in role" is hidden in the built panel until it is built, with no gap where it was (spec/12
S12.64; Craig, 27 Dec 2026). The picture still draws its boxes: that difference is approved.

What the team instructions score shows once, in the Instructions panel: the open player's panel has
no line for what each instruction scores him (`spec/05` S05.93; Craig, 29 Dec 2026, on #4291). His
yes covers this change to the picture.

The issues that build the rest of the screen: #845 (the pitch's chips), #847 (the squad list),
#848 (the role card), #849 (Quick Pick and the next opponent), #857 (position labels).

## Classic mode

A classic league's Tactics tab (`spec/22`; #2626), the same route. No formations, presets, roles or
team instructions: any eleven that keep each position (GK, DEF, CM, AM, FWD; the spec's line) inside its
limits stand (S22.8, S22.9). On screen it is his position, never a line or a group (Craig, 2 Dec 2026:
"In a fantasy game, that's his position"); his real one (W, CB) is dropped here, kept only on the player card (S22.22).

- `1440-classic.png`: at rest (source `TacticsClassic.dc.html`).
- `1440-classic-selected.png`: Caicedo tapped, his panel scoring him as CM (`TacticsClassic-Selected.dc.html`).
- `1440-classic-move.png`: Mbeumo picked up off the bench, the players he can swap with lit, a
  refused swap with Haaland, and Diomande with no position yet (`TacticsClassic-Move.dc.html`).

Approved 2 Dec 2026, Craig: "Approved", with these answers the same day: the counts stay in the
strip under the tabs, and the Positions panel keeps only what each position plays; a player with
no position stays on the bench until he has one (S22.21); a swap's dashed boxes show on the pitch only. Earlier
the same session: no heading over the position chips and no "11 starting, 9 on the bench" ("we aren't
stupid football is 11 a side").

On 25 Dec 2026 Craig had the build follow the normal tab: "Use as much code from regular as possible",
"Regular my team page looks different, like the player rows". So the table's rows, the pitch's blocks
and the panel are the normal tab's, its Last GW block with them, where these pictures differ.

The FM idea is the one above: pitch and selection side by side, the header's meters across the top.

- A player, on the pitch or in a row: opens his panel, scoring him by his position's row (S22.19), with
  Player card, and picks him up at once, as in normal mode (Tap to swap, 10 Dec 2026): each player he
  can swap with without breaking a position's limits gets a dashed box on the pitch; the rest stay
  unlit. No Move button.
- A refused swap: says which limit in the alert strip in the toolbar row ("FWD needs at least 1").
- The cross: puts him down with nothing changed and closes his panel. Undo: back through the moves,
  as above. (Move and Cancel move left the panels on 10 Dec 2026, with tap to swap.)
- The strip under the tabs: each position's count on the pitch against its limits, the league's rule
  (S22.9), never constants.
- A player with no position yet: an empty outlined chip and his points as dashes; he can't be moved
  onto the pitch (S22.21).

The review panel's other notes left for the reskin: the team tactic named in four places, the form
chips' fills (plate.md, Form), the "Lineup saved" line, and the normal pitch's two-line role plates.

## Settings

The Settings tab, after Transactions: the team's name and its colours (spec/12 S12.25, S12.32,
S12.33; spec/13). Approved by Craig, 10 Dec 2026: "Approve", after two review rounds (FM player,
fantasy manager, UX, PM) and his calls in the same session.

- `1440-settings.png`: a new team's random colours, not saved yet (`Team-Settings.dc.html`).
- `1440-settings-light.png`: a light main colour (yellow) and a taken name (`Team-Settings-Light.dc.html`).
- `1440-settings-admin.png`: the admin on a team, Second on None so Third waits (`Team-Settings-Admin.dc.html`).

Craig's calls: a fifth tab, Settings; the header in the team's colours over its stripe (#2805); on a
light main colour (white, yellow, sky blue, pink) the header's words and figures turn dark ink,
and every colour stays pickable; the Preview shows the header and the matchup against the real
next opponent; Third is greyed until a Second is picked; the admin uses the same tab with one line,
"Editing as the admin".

Interaction notes:

- **One panel, one Save** for the name and the three colours. Save is live while the colours are
  still the random ones (saving them counts as choosing, S12.33), or once something changed;
  otherwise it is the muted action. Discard shows only once something changed.
- **Name:** checked on Save. A taken name shows "That name's taken. Pick another." on the field's
  edge, and Save waits. Up to 30 characters; capitals don't make a name different (spec/13).
- **Swatches:** 16, each with a rim; the chosen one ringed and ticked, its name beside the row.
  Second and Third offer None. A Third already set clears when Second goes back to None.
- **"Random, not saved yet"** sits by Save until the first save; the Needs you letter "Pick your
  team's colours" (S12.33) opens this tab.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>
