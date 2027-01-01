# 6. Positions

Feature 6 of [SPEC.md](../SPEC.md). Only Craig's answers: the first `/grill` and `/grill positions`
(20 Oct 2026).

**Contents:** [The labels](#the-labels) · [From real starts](#from-real-starts) ·
[The admin oversees them](#the-admin-oversees-them) · [New signings](#new-signings) ·
[When positions change](#when-positions-change) · [Availability](#availability)

## The labels

- Modern position labels, not FPL's four, which can be wrong. No side: a full back is a full back
  on either flank. The labels: GK, CB, FB (full back), WB (wing back), DM, CM, WM (wide
  midfielder), AM, W (winger), SS, ST. DM and AM, not CDM and CAM: Craig left it to the site's
  voice ("match voice decision", 10 Dec 2026), and its readers chose DM and AM as what UK fans and
  FPL players say; CDM and CAM read as a game's menu. Craig's quotes below keep his words. `S06.13`
- Areas each position can play (`spec/05`): GK in goal; CB in defence; FB in defence, and
  at wing back, the wide lanes of defensive midfield (`S06.23`); WB in defence and
  the wide lanes of defensive midfield and midfield; DM in the middle slots of defensive midfield and midfield
  ("every CDM can play CM", Craig, 1 Nov 2026, after Wieffer and Lavia could only go in defensive
  midfield); CM in the middle slots of midfield, and of defensive and attacking midfield (`S06.19`);
  WM in midfield and the wide lanes of attacking midfield; AM in the middle slots of attacking midfield, and of attack as false 9 only (`spec/05` Roles; "any AM", Craig, 9 Nov 2026,
  on #1196), and in the middle slots of midfield (`S06.23`); W in attacking midfield and the wide lanes of midfield ("yes", Craig, 1 Nov
  2026, #1025, asked whether a W can fill a 4-4-2's wide-midfield slots and a WM the wide
  attacking-midfield ones); SS in the middle slots of attacking midfield and in attack; ST in attack, and in the middle slot
  behind the striker (`S06.18`). Wide slots are `S06.25`'s. `S06.6`
- A player can have more than one position.
- The same in every league. The admin corrects them; there is no per-league override.

## From real starts

- Taken from where players actually lined up in real matches (Sportmonks' lineups: formation
  position and detailed position, in place of the Premier League's team sheets; Craig, 9 Nov 2026,
  on #1196), not from a scraped site. `S06.2`
- A player gets a position after 3 starts there, counted over his last 38 starts, last season's
  and this. Coming on as a substitute gives no position.
- The starts are read once a day, early morning UK time (06:00); a run with matches still to read
  carries on straight away rather than waiting a day (Craig, 5 Nov 2026, #1194). `S06.8`
- Claude builds the table from a formation's places to labels from Sportmonks' lineups (formation
  position, detailed position): in a 4-2-3-1 the two deepest midfielders are DM; in a 4-3-3 the
  three are CM. Craig checks the result on a list of last season's regulars before it is used.
  `S06.3`
- The formation names the spot, whoever fills it, so a player's positions change with the formations
  he starts in: a 4-3-3's front three are two wingers and a forward ("we call a 433 2 wingers and a
  forward ... it can change", Craig, 29 Dec 2026, on #1419), and the two behind the striker in a
  3-4-2-1 are AM ("Yes" to Claude's recommendation, the same day). `S06.17`
- The rules follow Craig's depth chart work (starts only, 3 to get a position, a run elsewhere
  flags a change, his overrides win), not its engine.

## The admin oversees them

- At first, positions worked out from starts are proposals: they count once the admin approves
  them, a whole club or one player at a time. A setting later lets them count straight away, with
  only changes waiting for him.
- With that setting on, a new position worked out from starts is used at once and never waits in
  his list; one flagged or removed still comes to him (Craig, 23 Dec 2026: "Only changes"). `S06.14`
- That setting is on from the start: positions from real starts count at once unless the admin turns
  it off. In the third playtest 301 of 695 players had one waiting, Groß's DM among them, so men were
  left out of slots they play every week (Craig, 1 Jan 2027: "Yes, build it"). `S06.22`
- A position the admin sets stays until he removes it; starts can still add others.
- Support striker (SS): any forward (ST) or attacking midfielder (AM, for now; not W) can play
  there, with its own scoring, rules and tactics (Craig, 22 Oct 2026). Nobody marks him by hand.
  He sits in both attacking midfield and attack, as `S06.6` has it (Craig, 18 Nov 2026: "Yes,
  both"). `S06.9`
- A plain forward plays the middle slot behind the striker, never the wide ones, and counts as both
  a forward and an attacking midfielder towards a squad's minimums (Craig, 30 Dec 2026: "Yes, and
  counts as both"). `S06.18`
- A central midfielder plays the middle slots of defensive midfield and attacking midfield too, never
  the wide ones, so a 4-2-3-1 no longer benches him: "Grob can play DM, cm/DM very similar", then "Or
  AM too" (Craig, 1 Jan 2027, on Groß). CM stays his own position, so he goes there first, in a new
  shape and as an auto-sub. Towards a squad's minimums he fills one, whichever helps (`spec/03`). `S06.19`
- An AM also plays the middle slots of midfield, and a full-back plays wing back. These are natural
  spots, so he keeps his role and the slot's points there. Groß, a DM and CM, plays all three rows
  ("grob can be any of those mid options"), but an AM can't play DM, nor a DM AM: that's two rows
  (`S06.26`), and a tester's 4-1-4-1 put João Pedro, an AM and ST, at DM with his full role bonus (Craig, 1
  Jan 2027: "Yes", to stopping both). `S06.23`
- Outside defence a wide slot is a natural spot only for a man with a wide position: FB, WB, WM or W
  (FB and W as `S06.6` has them). Anyone else there is out of position (`S06.20`): Rice at wing back or
  João Pedro, an AM and ST, on the wing. A man with several positions is natural wherever any of them
  is, so Palmer, an AM and W, is natural on the wing (Craig, 1 Jan 2027: "Sure", to "Shall I make wide
  spots count only for men who play wide?"). `S06.25`
- Elsewhere in midfield and attack, an outfield man may fill in **out of position**, up to a row from
  his own (`S06.26`). Only defenders (CB, FB, WB) play in defence, and only keepers in goal: a
  striker at centre-back would still outscore most defenders, so nobody would draft one (Craig, 1 Jan 2027: "we do need to have
  limits", then "Yes, build it"). `S06.20`
- He fills in at most one row from a row of his own. The rows, back to front: CB and FB; DM and WB; CM
  and WM; AM, W and SS; ST. So a striker fills in at AM or W, never WM, CM, DM or WB; a W or AM up
  front or in midfield; a CM or WM at DM, WB, AM or W, never up front; a DM in midfield or at WB; a CB
  or FB at DM or WB. A man with several positions counts from any of them, and his natural spots don't
  change. Left further away by a line-up saved before, he stays as a man who lost his position does
  (`S06.7`). It began with a tester's 5-4-1 and "evanilson wouldn't be a WM" (Craig, 1 Jan 2027:
  "Sure", to one row away at most; in October, "maybe a 2 area rule, like haaland could go am ... but
  further than that" no). `S06.26`
- Out of position he scores as what he is, with no role bonus or cost, and no team instruction's
  bonus or cost: everything priced by area or position counts as it does in his own position, not the slot's
  (Craig, 1 Jan 2027: "no role bonus if you played haaland wing?"). With a goal at 5, Haaland on the
  wing with two goals and a clean sheet gets 12, as up front without his role. A man with several
  positions scores as whichever of them gets him most in that match (Craig, 25 Oct 2026: "some players will have multi roles"). `S06.21`
- Out of position counts for nothing else: not a squad's minimums, nor the men the draft says he still
  needs, nor his stars. `S06.24`
- The admin can still give or take a player's SS by hand, as with any position (Craig, 1 Dec 2026:
  "Yes, admin override"). `S06.11`
- The slot behind the striker (as in a 4-4-1-1) is labelled by the role played there: a
  support-striker role reads SS, a playmaker or attacking-midfield role reads AM ("no not always,
  different roles", 1 Nov 2026; "The role played there", 18 Nov 2026). `S06.10`
- One admin dashboard in the beta ([15](15-admin-tools.md)): a queue (new signings, flagged and
  removed positions), search to correct any player, the thresholds, and the feeds page as a tab.

## New signings

- A new signing with no starts takes his position from Sportmonks' own label for him, and it
  counts at once, shown as unconfirmed until the admin confirms it. A clear label maps straight
  across (a full back is FB, a second striker SS); a vague one stays vague, giving every position
  it could mean ("Defender" counts as CB and FB). `S06.4`
- So does any player with fewer than 3 starts anywhere, or whose positions from starts the admin
  hasn't approved yet: he plays on his label until they are.
- That includes a position his starts took away: while the new one waits for the admin, his label
  gives it back ("Central Midfielder" gives CM back until CDM is approved), and no "lost CM"
  letter goes out while the label keeps it (Craig, 10 Dec 2026, on #2955). `S06.12`
- A player no feed has placed yet: the admin sets his area, and he counts towards that area's
  minimum (`spec/03`) until a feed places him. With no area set he fills none: "admin set that"
  (Craig, 7 Nov 2026, on #911). `S06.1`
- The dashboard links to his Transfermarkt, FotMob and Understat pages for the admin to read;
  nothing fetches them.

## When positions change

- Positions change when a player's real-life role changes, gradually: the manager is warned first,
  then the position goes. The thresholds are admin-tunable (starting point: flagged after 3
  matches in a row elsewhere, removed after 6, only between gameweeks).
- A position change counts from each league's own deadline, never FPL's: "stop caring about fpl
  deadline, thats not improtant to us, we never use fpl deadline, thats their game" (Craig, 1 Nov
  2026; #895).
- Losing a position never makes a squad illegal. The player stays in his slot for the gameweek
  and the manager is warned.
- Left where he stands, he doesn't stop the manager saving other changes: "Other changes still
  save, for that gameweek only: he can change bench order, roles and other swaps until the next
  deadline; after that the player must be moved" (Craig, 11 Nov 2026, on #1589). `S06.7`
- If it was his only position, he counts as not playing instead ([S05.71](05-tactics.md);
  Craig, 23 Dec 2026). `S06.15`

## Availability

From `/grill the auto team and fixture edits` (5 Nov 2026).

- Every player has an availability of our own: out, doubtful or available. The auto team reads only
  that (`spec/09`): "we will need our own system for that, since that doesnt scale with leagues
  outside of prem".
- In every competition it is filled from Sportmonks' injuries and suspensions, in place of FPL's
  news and chance of playing: "ive heard its not great but lets see" (Craig, 9 Nov 2026, on
  #1196). How good it is gets judged in the Sportmonks trial. `S06.5`
- It comes from the feed, and the admin can set it by hand over the feed (`spec/15`).
  - Marking a man out by hand, the admin picks injured or suspended, and his mark follows (Craig,
    24 Dec 2026: "Yes, let me pick"). `S06.16`
