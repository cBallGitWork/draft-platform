# League settings

**Contents:** [The pictures](#the-pictures) · [Approved](#approved) · [The Football Manager idea](#the-football-manager-idea) ·
[Interaction notes](#interaction-notes) · [Placeholders](#placeholders) · [Canvas](#canvas)

Route: `/commissioner/settings`, checked on `/commissioner/settings?preview=commissioner`; it was
/leagues/$leagueId/settings until that page went (#3209). For #1034 (UI 10, League settings
drawn whole) and #1190 (the scoring start). The Waivers tab's picture is in
[`waivers`](../waivers/README.md) (`1440-settings.png`); these five tabs follow it.

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: the Matchups tab has no title bar of its own, and Swap matchups is at the end of the settings' tabs.

## The pictures

- `1440.png`: Fixtures, with the scoring start set to GW11 and an unsaved change. Its "Odd team out
  plays" row is no longer built: Craig dropped the bye on 15 Nov 2026 (S03.4, S09.4), so the team
  left over always plays the league's average and there is nothing to choose. Build Fixtures
  without it; the look check need not list it.
- `1440-squad.png`: Squad, each area's squad and starting limits in one table, and the formation
  presets.
- `1440-squad-classic.png`: the same tab in a classic league (#2626): each position's fewest and
  most starting (source `Commissioner-Squad-Classic.dc.html`).
- `1440-draft.png`: Draft, before the draft starts.
- `1440-draft-by-hand.png`: the Draft tab in today's frame, in a league whose squads were filled by
  hand (#4904): the No draft row, under Starts, with "We're not drafting" (source
  `Commissioner-Draft-ByHand.dc.html`). In any other league the row isn't there and the rest is the
  same, so this is the newer picture of the whole tab.
- `1440-draft-by-hand-asked.png`: the button pressed, asking once more in its place.
- `1440-draft-by-hand-done.png`: after yes. One line, and no pick time, Auto-pick, undrafted players,
  Save or "The draft" panel, as nothing is left to set.
- `1440-trades.png`: Trades, under a league vote, with a trade deadline.
- `1440-draft-order.png`: Draft order, one team the commissioner picks for.
- `1440-commissioner.png`: the same Fixtures tab where it now lives, inside the Commissioner section
  (`spec/12` S12.18, `spec/01` S01.10): the Commissioner tabs on the plate with Settings open, League
  settings' tabs in a row under them, and Delete league down the right; no bye row (source
  `Commissioner-Settings.dc.html`). The other tabs move the same way, under the same row. Its Delete
  league panel now sits on the League tab only (24 Dec 2026, below).
- `1440-league.png`: the League tab (#1975), last in the row, inside the Commissioner section: most
  teams, who runs the league, Hand the league on and Delete league.
- `1440-league-confirm.png`: Hand it on pressed, its confirm in place of the button.
- `1440-league-unsaved.png`: a co-commissioner typed by email and not saved, Hand it on greyed.
- `1440-league-no-commissioner.png`: a league made with no commissioner, before its draft, handed to
  someone by email (`spec/01` S01.11).
- `1440-league-co-commissioner.png`: what the co-commissioner sees.

## Approved

9 Nov 2026: Craig, "Approve". On the way there, his answers:

- The format locks when the league's first scored gameweek begins (the scoring start, GW11 here),
  not the first gameweek it ticks: "First scored GW".
- The commissioner can change the order of the table's tie-breaks with Up and Down: "Yes, Up/Down".

10 Dec 2026: Craig, "Approve", of League settings inside the Commissioner section, with Delete
league, the commissioner's alone, as a panel down the right: it hides the league from every manager
at once, and he can undo it from Your leagues for 24 hours (#2514).

24 Dec 2026: Craig, "Approve", of the League tab's five pictures, and "League tab only" for Delete
league, which leaves every other tab. The review panel (FM player, fantasy manager, UX, PM) asked
for Hand it on greyed while a change isn't saved, "Run by" in place of "Commissioner: None", the
email box drawn in the narrow panel, and the co-commissioner's view with a way to step down; all
are in.

25 Dec 2026: Craig, "Yes", of the classic league's Squad tab. The review panel had the number boxes
moved in beside the positions.

31 Dec 2026: Craig, "Yes, save and build", of the Draft tab in a league whose squads were filled by
hand. The review panel had the confirm say trade offers with a pick in them are called off, and the
row after yes read "No draft", not "Starts". His answers on the way are `spec/04` S04.66 to S04.68.

## The Football Manager idea

FM's competition rules: one rule to a row, label left and its control right, grouped under titled
panels, with a right-hand column of widgets showing what the rules lead to (here the gameweeks, the
draft and trades in review). The tabs on the title plate come from the Waivers picture. Its
organisation, never its colours.

## Interaction notes

- **Tabs:** Fixtures, Squad, Draft, Waivers, Trades, Draft order, on the title plate.
- **Save:** one Save bar at the end of each tab, muted until something changes; then "Not saved",
  Discard and Save. Draft order has none: each move or draw saves at once, and it says "Saved".
- **Format:** Head-to-head or Total points, locked once the first scored gameweek begins.
- **Scoring starts in:** a gameweek picker offering only ticked gameweeks not begun; fixed once its
  deadline passes (spec/04, After the draft).
- **Games a gameweek, Deadline, Most players, each area's limits, Players from one club:** number
  boxes; the club limit has a tick to turn it off.
- **Each position** (a classic league's Squad tab, in place of each area): two number boxes a
  position, its fewest and most starting (`spec/22` S22.9). No squad minimum, as classic has no squad
  limits by position (S22.10), and no Formation presets widget, as it has no formations (S22.8). The
  right-hand column stays empty.
- **Double gameweeks, Review, Undrafted players go to, pick time's unit:** keys.
- **Tie-breaks:** Up and Down move each one; the first can't go up, the last can't go down.
- **Auto-pick:** a tick for "never", and the missed picks before it.
- **Trade deadline:** a tick to turn it off, and the last gameweek with trades.
- **Draft order:** Up and Down per team, Draw at random, and an "I'll pick" tick on each team with no
  manager. When every team has a manager the "I'll pick" column is hidden, and Up and Down move left
  into its place (`spec/04` S04.49; Craig, 29 Dec 2026). The picture draws a league where no team has
  a manager yet.
- **Gameweeks widget:** read-only, the scoring start marked in cyan and an unused gameweek muted;
  Edit › opens the Gameweeks screen.
- **We're not drafting:** shows once every squad is filled and no draft has started (`spec/04`
  S04.54, S04.61). It asks once more, in orange, and "Keep the draft" puts the button back. Yes can't
  be undone; it also calls off trade offers with a pick in them (S04.63).
- **The draft widget:** its start, rounds, picks and teams, with Draft room › until the draft
  is over, and Draft order › (`spec/01` S01.15; Craig, 30 Dec 2026).
- **Swap matchups ›:** on the Matchups panel's plate, in Commissioner only and in a head-to-head league
  only, opening the Table page, where the swap is (`spec/01` S01.15; Craig, 30 Dec 2026: "Leave them
  there"). The picture doesn't draw it.
- **In review widget:** each trade in review, opening it, and Trades ›.
- **Round 2 widget:** the snake's reversed order.
- **Formation presets widget:** the league's presets by name, read-only.
- **The managers' Rules page** (`spec/03` S03.12), not drawn: these rows in the same places, each
  setting in plain words where its control is, so no key, box, tick, Up, Down, Remove or Save; an off
  setting says "No limit", "None" or "Never" (1 Jan 2027, S03.18). Under Each area's hint is
  "Auto-subs in the Guide ›", and under Bids settle's "Free agents in the Guide ›" (S03.19).
- **League tab:** for whoever runs the league, not on the managers' read-only page, which shows the
  rules alone (`spec/03` S03.12).
- **Draft order on Rules:** the order alone, with no moves, draw, ticks or "Saved" (`spec/03` S03.17;
  Craig, 1 Jan 2027).
- **Most teams:** a number box, with the teams in the league now beside it. A refusal shows by it.
- **Co-commissioner:** Nobody, each manager with his team, then "Someone else, by email", which opens
  the email box. Only the commissioner and the admin can change it; it saves with Most teams, at
  once, not from the next gameweek.
- **Hand the league on, To:** the co-commissioner first, then managers in the order they joined, then
  "Someone else, by email". Nobody is picked to start with, and Hand it on stays greyed until
  someone is. This is also how a commissioner steps down (`spec/01` S01.5), so Account's refusal
  tells him to hand the league on first. The co-commissioner stays unless he is the one it goes to
  (`spec/13` S13.17).
- **Hand it on:** opens the confirm in place; its yes is the danger action. Greyed with "Save or
  discard first" while the tab has unsaved changes.
- **"You keep your team."** shows only to someone who has one. The admin, handing on a league he
  doesn't run, sees neither that nor "You stop running it".
- **Run by:** in a league with no commissioner, in place of the Commissioner and Co-commissioner
  rows. Whoever runs it has no Delete league panel.
- **Step down** (the co-commissioner's): with a confirm; the league then has no co-commissioner
  (`spec/25` S25.10). The confirm is not drawn.
- **Delete league:** on this tab only, for the commissioner and the admin.

## Placeholders

- **Play-off teams** and **Play-off legs** (spec/03): no held rule yet. Built, both rows are hidden
  until play-offs are, with no gap where they were (spec/12 S12.64; Craig, 27 Dec 2026). The
  picture still draws them: that difference is approved.
- **Carry-over** (spec/03: redraft, keeper or dynasty): no held rule yet; keeping waits for its own
  grill (spec/04).

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, boards `SettingsFixtures`, `SettingsSquad`,
`SettingsDraft`, `SettingsTrades` and `SettingsDraftOrder`, and `Commissioner-League` with its
`-Confirm`, `-Unsaved`, `-NoCommissioner` and `-CoCommissioner`, and `Commissioner-Squad-Classic`.
The `Commissioner-Draft-ByHand` boards are in this folder only.
