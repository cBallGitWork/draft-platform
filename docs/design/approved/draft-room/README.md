# The draft room

Route: `/draft`, checked on `/draft?preview=manager`. The draft room is in the menu, as "Draft",
from the moment the league is set up (`spec/04`, Starting it).

**Contents:** [The pictures](#the-pictures) · [Approved](#approved) ·
[The Football Manager idea](#the-football-manager-idea) · [Interaction notes](#interaction-notes) ·
[Placeholders](#placeholders) · [Canvas](#canvas)

## The pictures

Five are drawn from one board, `DraftRoom.dc.html`, whose `state` switch picks the state; the
`-Scrolled`, `-AutoPick`, `-Slow` and `-EmailsOff` files are copies with a different default.

- `1440.png`: the draft live, you on the clock at round 4, pick 3, with 0:48 left and B. Fernandes
  selected.
- `1440-scrolled.png`: the same, scrolled down the players list in a window 900 high.
- `1440-auto-pick.png`: the same, just after a second missed pick has put you on auto-pick.
- `1440-slow.png`: a slow draft: the same as live, on an 8-hour clock.
- `1440-emails-off.png`: a slow draft with the auto-pick and emails-off notices both showing, and in
  the Commissioner panel a team chosen to put on auto-pick and one already on it.
- `1440-before.png`, from its own board `DraftRoom-Before.dc.html` (4 Nov 2026): before the start: the
  draft order (set by the commissioner), where you pick, the countdown to the start, and the
  commissioner's start controls. No Draft button; the queue works. Its colours, menu, position codes
  and words are the site's of that day: the others show today's.

## Approved

4 Nov 2026: Craig's "Approved", to "Approve the three draft room boards?", after draft 3 and the
Overview stats change.

16 Nov 2026: the order tile reads "Set by the commissioner", not "Random, drawn Mon 3 Aug" (#2073):
Craig's "yes approve set by comish".

29 Dec 2026: Craig's "Yes, build it", to "Shall I have the draft room built like the new picture?",
shown `1440.png`, `1440-scrolled.png` and `1440-auto-pick.png`. `1440-slow.png` was redrawn from the
same board to match. It came from that day's page playtests: all three managers drafting lost the clock
and the Draft button as they scrolled, and none noticed they had been put on auto-pick. Until #4669 builds it, the room is
still as the 4 Nov pictures had it, so a build before that one leaves those differences alone.

30 Dec 2026: Craig's "Yes, build them", to "Shall I save these two drawings as approved and have them
built?", shown the Commissioner panel's team box and `1440-emails-off.png`. `1440.png`,
`1440-auto-pick.png` and `1440-slow.png` were redrawn with the team box. Until #4786 builds it, the
panel still has a button for every team, so a build before that one leaves that difference alone.

The same day, asked about the position colours ("so randomn") and "31 on the site's ranking", Craig said yes to the
four families of position colours and to "31st" (each in a change of its own the same day: the colours'
values in plate.md, Position chips, and the words in `src/draft/`). The five pictures of the live draft show both.

## The Football Manager idea

FM's Squad and Recruitment pages: one full-width table with a view picker, and a right-hand column
of titled widgets, the selected player's panel on top. With it, the draft board of Sleeper and
FPL Draft: a column a team, a row a round. Their organisation, never their colours.

## Interaction notes

- The top bar's button says "Make your pick" while you are on the clock (`S12.67`; Craig, 29 Dec
  2026).
- Scrolling, on the desk (`S04.47`): the title bar, all of it, stays at the top of the window, and the
  auto-pick and emails-off notices with it. Under it stay the players list's own bar and its column heads. What stays
  sits just under the title bar whatever its height, so nothing slides behind it, no row shows in the
  gaps between, and a row reached with the Tab key is never hidden under it.
- The right-hand column stays beside the list. The selected player's panel, its Draft button
  included, keeps still at its top; Your queue, Do not draft, Auto-pick and Commissioner scroll
  under it when the window is too short for them all.
- You still need, the title bar's last fact, while the draft is live (`S04.48`): each area you are
  short in, back to front, named by its players: "2 goalkeepers, 3 defenders, 1 midfielder, 2
  forwards". It goes once you are short in none, and isn't there with no team or in a league with no
  minimums. The bar keeps to one line at 1440: when it is tight, Next is the fact that shortens. In a
  narrower window the facts wrap, as they do now.
- Your squad, in the selected player's panel, ends with what he'd count as while you are short there:
  "counts as a forward", or "counts as a defender or midfielder" for one who could fill either. With
  neither short, it says nothing more.
- Board: six rounds show, the pick on the clock outlined in cyan; All rounds shows the lot.
  A traded pick sits in the column of the team it came from, where that team's turn comes, named
  for the team that owns it now "via" that team (`S04.33`).
- Position tabs (All, GK to ST) filter the players list; Find searches by player or club.
- Stats: Overview ▾: opens Scouting's stat box (`spec/19`) to pick the list's stats. It opens on
  the short Overview.
- A column head sorts the list by it; the list opens sorted by the site's ranking.
- A row: opens his panel on top of the right column. A row greyed with "Club full" can't be drafted
  and stays in its place.
- Draft <name>, the big button in his panel, only while you are on the clock: makes the pick. For
  10 seconds after, the button becomes Undo with the seconds left (not drawn).
- Add to queue, Do not draft, in his panel: add him to either list. Player card opens his card.
- Your queue: drag a row to reorder it; the cross takes him off. Add from your Scouting shortlist
  opens Scouting's shortlist.
- Do not draft: the cross takes him off.
- Turn auto-pick on: puts you on auto-pick. While you are on it the Auto-pick panel goes, and a notice
  under the title bar says so, before the start too (`S04.29`). Take control back, straight after its
  words, takes you off it and brings the panel back.
- The notice's words, its first sentence in orange:
  - Put on it by missed picks, your own full clock still to come: "You're on auto-pick after 2 missed
    picks. This one is still yours. Miss it and the rest are made for you at once, from your queue
    first, then the site's ranking." Off the clock, "Your next pick is still yours."
  - Put on it by the commissioner (`S04.45`): "The commissioner has put you on auto-pick.", then the
    same.
  - Once your picks are made at once: "You're on auto-pick. It made your last pick, 5.08." Before it
    has made one: "You're on auto-pick. Your picks are made at once, from your queue first, then the
    site's ranking."
- Commissioner (only the commissioner sees it): Pause the draft, Undo last pick and Pick for <team>
  while live; Start the draft now, Change the start and I'll pick for <team> before it. Pick time
  can be changed only while paused, or before the start.
- Put on auto-pick, beside a team box under the Last pick line, while live (`S04.45`): puts the team
  chosen in the box on auto-pick. The box offers each team with a manager that isn't on auto-pick and
  isn't the commissioner's own, in the draft's order. It opens on "Choose a team" and goes back to it
  after a press; the button is greyed until a team is chosen. Both go when there is no team to offer.
- On auto-pick: <teams>, the line under them, names each team with a manager that is on auto-pick,
  but the commissioner's own, in the draft's order. With none, it isn't there.
- The emails-off notice (`S11.3`): a strip as tall as the auto-pick notice, below it when both show,
  a 1px `--color-ground` line between them. Nothing on it to press.

## Placeholders

None. The rank column shows the admin's ranking when one is uploaded, else last season's points
(`spec/04`, The queue and the ranking).

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, boards "Draft room, on the clock", "before
the start" and "slow draft", hold draft 3 of 4 Nov 2026. The 29 Dec 2026 boards aren't on it: Craig
was sent the pictures, and their sources are the files here.
