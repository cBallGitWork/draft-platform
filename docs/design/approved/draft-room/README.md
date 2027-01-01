# The draft room

Route: `/draft`, checked on `/draft?preview=manager`. The draft room is in the menu, as "Draft",
from the moment the league is set up (`spec/04`, Starting it).

**Contents:** [The pictures](#the-pictures) · [Approved](#approved) ·
[The Football Manager idea](#the-football-manager-idea) · [Interaction notes](#interaction-notes) ·
[Placeholders](#placeholders) · [Canvas](#canvas)

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: while the draft is live the title bar leaves out the round and
pick, the seconds a pick and the team after next, and holds All rounds and the scoring notice (`S04.89`). The board and
the players list have no title of their own (`S04.90`).

## The pictures

Six are drawn from one board, `DraftRoom.dc.html`, whose `state` switch picks the state; the
`-Scrolled`, `-AutoPick`, `-Slow`, `-EmailsOff` and `-MidSeason` files are copies with a different default.

- `1440.png`: the draft live, you on the clock at round 4, pick 3, with 0:48 left and B. Fernandes
  selected.
- `1440-scrolled.png`: the same, scrolled down the players list in a window 900 high.
- `1440-auto-pick.png`: the same, just after a second missed pick has put you on auto-pick.
- `1440-slow.png`: a slow draft: the same as live, on an 8-hour clock.
- `1440-emails-off.png`: a slow draft with the auto-pick and emails-off notices both showing, and in
  the Commissioner panel a team chosen to put on auto-pick and one already on it.
- `1440-mid-season.png`: a draft held 11 gameweeks into a season, with a scoring change waiting: the
  strip over the title bar, and both seasons' points in the list and the selected player's panel.
- `1440-before.png`, from its own board `DraftRoom-Before.dc.html` (4 Nov 2026): before the start: the
  draft order (set by the commissioner), where you pick, the countdown to the start, and the
  commissioner's start controls. No Draft button; the queue works. Its colours, menu, position codes
  and words are the site's of that day, and its board has no managers' names: the others show today's.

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

31 Dec 2026: Craig's "Yes, save and build", to "Shall I save these as approved and have the two new bits
built?", shown `1440.png` and `1440-mid-season.png`. The board's names read "E.Haaland" (`S04.57`), each
manager's name sits under his team's (`S25.12`), and the mid-season picture is new (`S04.58`). He was shown
João Pedro as "J.Pedro" and asked for a rule for "brazilian names or when theres a similar name"; by his
answers the same day João Pedro is drawn whole (`S04.64`, `S04.65`). The other pictures of the live draft were
redrawn to match. Until #4972 builds them, the site has the list's two seasons the other way round and the
panel shows last season's points alone, so a build before that one leaves both differences alone.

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
  forwards". Once you are short in none it names the positions you lack for eleven, if your squad can't
  field one in any of the league's formations (`S04.76`), never before then (Craig, 1 Jan 2027: "You
  draft a squad not a formation"). Otherwise it goes, and it isn't there with no team. The bar keeps to one line at 1440: when it is tight, the team names on the clock and next are cut short, whole on hover, and everything else stays whole (`S04.88`; Craig, 1 Jan 2027). In a
  narrower window the facts wrap, as they do now.
- Your squad, in the selected player's panel, ends with what he'd count as while you are short there:
  "counts as a forward", or "counts as a defender or midfielder" for one who could fill either. With
  neither short, it says nothing more.
- Under the Draft button, for an injured, suspended or doubtful player: his mark and why, "Out: Knee
  Injury - Expected back 22 Nov" (`S04.85`; Craig, 1 Jan 2027). He can still be drafted. Not drawn.
- A player who'd leave the squad short says what to draft, "You still need 1 goalkeeper", on his row
  and his Draft button (`S04.86`; Craig, 1 Jan 2027). Not drawn.
- Board: six rounds show, the pick on the clock outlined in cyan; All rounds shows the lot.
  A traded pick sits in the column of the team it came from, where that team's turn comes, named
  for the team that owns it now "via" that team (`S04.33`).
- A pick's name on the board is his first initial and surname, with his full name when he is pointed at
  (`S04.57`). A player known by one name or by both, such as João Pedro, keeps it whole (`S04.64`), as do
  two who would read the same (`S04.65`).
- The strip over the title bar, "Scoring changes from ...", is on every page while a change waits. Its link
  opens the scoring changes, its cross hides it, and it scrolls away with the page.
- Mid-season, last season's points sit beside Rank and this season's beside MP, G, A and CS, which are
  this season's too. The panel gives each season's points with its games.
- Position tabs (All, GK to ST) filter the players list; Find searches by player or club.
- Stats: Overview ▾: opens Scouting's stat box (`spec/19`) to pick the list's stats. It opens on
  the short Overview.
- A column head sorts the list by it; the list opens sorted by the site's ranking.
- A row: opens his panel on top of the right column. A row greyed with "Club full" can't be drafted
  and stays in its place.
- Draft <name>, the big button in his panel, only while you are on the clock: makes the pick. For
  10 seconds after, the button becomes Undo with the seconds left (not drawn). With the next pick his too, the next
  man's Draft waits beside it, counting down (`S04.87`; Craig, 1 Jan 2027).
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
