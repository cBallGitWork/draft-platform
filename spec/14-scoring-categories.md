# 14. Scoring categories

Feature 14 of [SPEC.md](../SPEC.md). Only Craig's answers, from `/grill scoring categories`
(16 Oct 2026), `/grill scoring options` (21 Oct 2026) and `/grill scoring the site owns`
(25 Oct 2026).

**Contents:** [Who owns it](#who-owns-it) · [The catalogue](#the-catalogue) · [How a rule scores](#how-a-rule-scores) ·
[Own stats](#own-stats) · [Changes and corrections](#changes-and-corrections) · [The rule balance lab](#the-rule-balance-lab) · [The first scoring set](#the-first-scoring-set) ·
[The rules editor](#the-rules-editor) · [On screen](#on-screen)

## Who owns it

- The site owns the scoring set: the categories and their values, points limits, minutes, whole
  points only and roles' adjustments (`spec/05`). "At first its better for us to be games master"
  (Craig, 25 Oct 2026): the admin and the site's staff run it, and leagues don't edit it. Each
  league keeps the rest of its rules in League settings (`spec/03`).
- Every manager can read the scoring on Player scoring; only the admin changes it.
- The site's first set is the first scoring set below, and every league plays on it.

## The catalogue

- Every stat the football data's feed gives per player per match, each with a plain name
  and a short code. The site's set can score any of them; roles (`spec/05`) draw on the same list.
  The names and codes are written with the first scoring set (`/grill match stats`, 20 Oct 2026).
  For now they are placeholders copied from the feeds' own names, for Craig to refine later (21 Oct
  2026). Reworded, as Sportmonks is now the one feed (Craig, 9 Nov 2026, on #1196).
  `S14.15 withdrawn`
- Every stat in Sportmonks' own list of per-player match stats, the football data's feed (Craig,
  9 Nov 2026, on #1196), each with a plain name and a short code. The site's set can score any of
  them; roles (`spec/05`) draw on the same list. The names and codes are written with the first
  scoring set (`/grill match stats`, 20 Oct 2026). For now they are placeholders copied from the
  feed's own names, for Craig to refine later (21 Oct 2026). Reworded as `S14.43`. `S14.17 withdrawn`
- Every stat in Sportmonks' own list of per-player match stats, the football data's feed (Craig,
  9 Nov 2026, on #1196), and each one we work out from a match, has a plain name and a short code:
  the 72 Craig approved, "Ontarget scoring att" now "Shots on target" (SoT) (25 Dec 2026, on #265).
  The site's set can score any of them; roles (`spec/05`) draw on the same list. Every list a stat
  is picked from offers these and no other. `S14.43`
- No FPL bonus points.

## How a rule scores

- A player is scored by the **slot he starts in** for that team (`spec/05`), never by his own
  positions: a centre-back played at full-back scores as a full-back. The one exception is a man out
  of position, who scores as his own (`spec/06` `S06.21`; Craig, 1 Jan 2027). `S14.49`
- Each rule chooses how finely it is priced: the same for all, by area, or by position. A slot's
  position comes from its area and lane, left and right alike:

  | Area | Wide lanes | Centre lanes |
  |---|---|---|
  | goalkeeper | | GK |
  | defence | FB | CB |
  | defensive midfield | WB | DM |
  | midfield | WM | CM |
  | attacking midfield | W | AM |
  | attack | ST | ST |

- A sending-off for a second yellow costs what a straight red does, never the first yellow on top:
  -3 in all under the first scoring set, not -4 (Craig, 15 Nov 2026, on the regression pack's open
  questions). `S14.27`

  SS will have its own price, so a support striker can score differently (Craig, 22 Oct 2026);
  how a slot becomes SS is to grill (`spec/06`).
- Three kinds of rule:
  - per action (+3 per assist);
  - per number of actions (+1 per 3 saves);
  - bands by threshold (2 for 60+ minutes, +2 for 10+ defensive actions). Each band rule either
    stacks or earns only its highest band.
- A rule can also carry, each optional:
  - points limits: a maximum and a minimum on the points one player earns from it in one match (FPL's
    defensive contribution earns at most 2);
  - the minutes he must play before he earns anything from it (a clean sheet only at 60+).

  Each is one number for the rule, or set by area or position like its values. A points limit
  holds only the rule's own points: a role's adjustment is added on top.
- Points can be fractions (0.5 per tackle), kept in tenths so totals never drift. The site's set can
  choose whole points only (25 Oct 2026): a fractional value is then refused with the reason, and an
  own stat counts whole actions, rounded down (tackles + 0.5 × clearances = 3.5 counts 3). Whole
  points only starts off.
- A stat the feed hasn't sent yet for a finished match shows "—", and the match stays
  provisional until it arrives. Nothing is guessed. "—" means a player's whole record for the
  match hasn't arrived; once it has, a stat it leaves out is 0 (`/grill match stats`, 20 Oct 2026).

## Own stats

- The admin can make an own stat, as part of the site's set ("lets us invent a category too for
  when we need it"), by adding catalogue stats, each with a weight, which can be
  negative: tackles + 0.5 × clearances; shots − shots on target. Stats are only added, never
  multiplied or divided by each other, and are only catalogue stats, never another own
  stat.
- It then works like any category: any of the three kinds of rule, roles can use it, and it has
  its own name and short code in the category tables. An own stat whose name or short code
  matches a catalogue stat's, ignoring case and spaces, is refused when saved (22 Oct 2026).

## Changes and corrections

- The site's set changes by **patch**, "like a league of legends patch" (Craig, 24 Oct 2026). A
  patch is a new version of the set, named for the season and its number, `26_27.1`, the number
  starting again at 1 each season. Only the admin makes one.
- The admin saves a patch as a draft, then announces it with the deadline it takes effect from, at
  least 7 days after it is announced ("week notice for updates"). Patches can land mid-season.
- A version takes effect at the gameweek's deadline, where the league's gameweek begins (`spec/05`),
  not at its first kickoff: "the deadline but you can't score until first match anyways?" (Craig,
  7 Nov 2026, on #902). `S14.1`
- That deadline is one for the whole site: the default deadline, 15 minutes before the gameweek's
  first kickoff, whatever deadline a league sets, so every league scores a gameweek under the same
  version: "one site deadline" (Craig, 10 Nov 2026, on #902). `S14.18`
- Gameweeks already played keep the version in force in them, and a re-score never applies a later
  patch: past gameweeks are "locked in as a relic" (25 Oct 2026).
- When the first kickoff of a waiting patch's gameweek moves later, the patch's start moves with
  it ("yes"), and a gameweek with no kickoff time yet plays the rules already in force ("old but
  gameweeks always have a time") (Craig, 1 Nov 2026, on #901). `S14.14`
- When that first kickoff is brought forward, the patch's start moves earlier with it, so the
  brought-forward match is the first scored under the patch: "earlier" (Craig, 9 Nov 2026, on
  #1304). `S14.26`
- A mistake in a value can be fixed at once, without the week's notice, announced as a fix; it
  still never touches a gameweek already played.
- A gameweek already played is a final one (`spec/07`). A fix made while a gameweek is under way
  re-scores that whole gameweek under the fix, its matches already played included, and live
  points change the moment it is saved (Craig, 10 Dec 2026, grill: "Finished", "Whole gameweek",
  "Yes, at once"). `S14.39`
- A fix's Mail letter names the gameweek it starts from, and says when that takes in matches
  already played: "from GW 14, including matches already played" (Craig, 10 Dec 2026: "Yes, say
  it"). `S14.40`
- A gameweek that was final and reopens (`S05.54`) keeps its own version: a fix made after it first
  went final never reaches it (Craig, 10 Dec 2026: "No, keep its version"). `S14.41`
- A patch is announced by a Mail letter to every manager (`spec/16`), and by a notice on every page
  from the announcement until it takes effect: a tag in the page's title bar, "Scoring changes 8
  Jan". Pressed, it says from when, links to the patch notes, a page listing every version's
  changes, and has the cross each manager dismisses it with. A notice that fails to load is left
  off and the failure reported, so it never takes the page down (Craig, 27 Dec 2026: "I'd do it
  all"; a tag since 1 Jan 2027: "Yes, build the fewer rows and merge it"). The draft room and My team keep it as a strip across the page
  until their own headers are redrawn. `S14.44`
- Player scoring shows a manager only the values in force now; a waiting patch's values stay in
  its patch notes until it takes effect: "dont confuse player, just show the values that are live"
  (Craig, 11 Nov 2026, on #1591). `S14.28`
- Until it takes effect, the admin can withdraw an announced patch: it goes back to a draft, its
  banner goes, and every manager gets a Mail letter saying so; announcing it again gives a fresh 7
  days. An announced patch is never edited in place (Craig, 6 Nov 2026, on #368: "Build take
  recs"). `S14.29`
- A fix is told to every manager by a Mail letter and a line in the patch notes, with no banner, as
  it takes effect at once: "Mail + patch notes" (Craig, 30 Nov 2026). `S14.33`
- A fix made while an announced patch waits counts at once, and is carried into that patch, which
  keeps its date: the one change an announced patch takes (`S14.29`) (Craig, 30 Dec 2026: "Fix it at
  once"). `S14.48`
- A category is removed only by a patch, with its week's notice, never by a fix: "Patch only"
  (Craig, 30 Nov 2026). `S14.34`
- A commissioner can override one player's points for one match, with a reason. It re-scores that
  head-to-head and sends Mail to the whole league saying what changed and why.
- Any player's or team's score can be overridden, in any match or gameweek, open ones included,
  back to the start of the season: "b any match any time" (Craig, 7 Nov 2026, on #903; "i can
  override any player score or any team score from any week", 1 Nov 2026). `S14.2`
- The points typed are his whole score, his role's and team instructions' points included (Craig, 30
  Dec 2026, on #4562). `S14.47`
- A team's override sets its total for the gameweek. The head-to-head and the table follow it, and
  the league gets a Mail letter with the reason: "set the total a" (Craig, 7 Nov 2026, on #903). `S14.3`
- An override stands over a later stat correction until it is changed, for players and teams
  alike, and a team's override stands over the player overrides in its gameweek: "a it stands"
  (Craig, 7 Nov 2026, on #903). `S14.4`
- A "remove override" button puts the scored points back: "yes remove override button" (Craig,
  7 Nov 2026, on #903). A player the football data has lost can be overridden from his last saved
  row: "we can always admin update later" (Craig, 31 Oct 2026, #810). `S14.5`
- The team override is on the matchup, for the commissioner, the co-commissioner and the admin;
  the player override stays on the player card: "matchup" (Craig, 7 Nov 2026, on #903). `S14.6`
- A total points league has no matchups, so there the same three override a team's total from the
  Table: they pick the team and the gameweek, and set or remove its total there. A head-to-head
  league's Table has no override: "Yes, build them all", to "I'd put it on the Table" (Craig,
  29 Dec 2026, on #4390). `S14.46`
- The player override is made only on his card. His row on the matchup shows the overridden
  points in a colour of their own: "card only, 'marked' could be just a colour change" (Craig,
  18 Nov 2026). `S14.31`

## The rule balance lab

From `/grill rule balance lab` (31 Oct 2026): a backtest of a patch draft, "just to make sure a
change is good".

- The admin's tool, run on a patch draft before it is announced, when he presses a button (Claude's
  call), not on every save.
- A what-if only: it saves nothing, and locked gameweeks keep their scores.
- On past seasons: each role's average against its slot's target role bonus (`spec/05`), flagging
  any more than 0.25 points a match off it, and each team instruction's average for a whole XI. `S14.7`
- A past start counts in the slot his position in that match's real starting line-up maps to,
  never his FPL position: "don't use FPL for position source, doesn't fit our game". A start with
  no known position is left out and counted in a "starts skipped" line (Craig, 6 Nov 2026, on
  #843). `S14.8`
- Each team instruction's average is taken on each club's real XI in each past match, only where
  its shape allows the instruction, and shown beside the others with no flag, as an instruction
  has no target: "6 a sure" (Craig, 6 Nov 2026, on #843). `S14.9`
- No biggest movers, in the lab or the patch notes: "I don't want you showing which players
  improve. Just patch notes" (Craig, 6 Nov 2026, on #843). `S14.10`
- No what-ifs on this season: no head-to-heads that would have flipped and no table moves, in the
  lab or the patch notes. Past results are locked and a patch only acts forward: "woah, no we
  don't change past results after a patch. They are locked. Patch is only forward thinking", then
  "Drop what ifs" (Craig, 6 Nov 2026, on #843). `S14.11`
- Its numbers go in the patch notes.
- On Announce the lab runs once more by itself, on exactly the announced draft, and those numbers
  go in the patch notes: "5 a" (Craig, 6 Nov 2026, on #843). `S14.12`
- Only the admin sees the lab's numbers in the patch notes; a manager sees what changed and from
  when: "Show the lab only to the admin; a manager sees what changed and from when" (Craig, 18 Nov
  2026, #2653). `S14.32`
- Past seasons: "not much data this season, might need last". The five seasons 2021/22 to 2025/26:
  "sure" (Craig, 9 Nov 2026, on #1196), loaded from Sportmonks on its own ids (`S20.40`). A category
  Sportmonks sent no stat for is marked "not tested" in the lab and the patch notes. The
  seasons before 2024/25 are left out (`S20.45`). `S14.16`
- A past season missing any one stat a role or team instruction scores is left out of its average,
  and the seasons that have them all still count: "yes" (Craig, 23 Dec 2026). `S14.42`
- Past seasons' men are linked to Sportmonks by the link run, not kept on their FPL `code`: "the
  Alt. 'remember we are getting away from fpl'. The link run also reads each past season's men from Sportmonks, so every
  past man is linked and no FPL code is kept for past seasons" (Craig, 8 Dec 2026, on #3022).
  Replaced by `S20.40`. `S14.37 withdrawn`
- A past season's squads that Sportmonks fails to send never stop this season's FPL link run: "A
  failed past-season squad read is logged (and emails as a feed failure does) while this season's
  link run goes ahead; past seasons are tried again on the next run" (Craig, 10 Dec 2026, on
  #3134). Dropped with the link run (`S20.39`). `S14.36 withdrawn`
- An unlinked man a past season's squad holds is on the admin's unlinked list even if he never
  plays again: "The admin's unlinked list also shows an unlinked man a past season's squad holds,
  with his candidates, so he can be linked by hand before the players switch" (Craig, 10 Dec 2026,
  on #3141). Dropped with the link run (`S20.39`). `S14.38 withdrawn`
- A role or team instruction whose stats the past seasons don't have is listed as "not
  tested", naming its missing stats, with no average and no flag, in the lab and the patch notes
  (Craig, 7 Nov 2026, on #843: "a"). `S14.13`
- A club's XI is its 11 starters, each on his whole match's stats, even after he came off; subs
  don't count, and its shape is read from where the starters lined up: "The 11 starters" (Craig,
  12 Nov 2026, on #1541). `S14.19`
- Each past match row holds the club the player was at that day, so a January signing's autumn
  counts for his old club: "Match by match" (Craig, 12 Nov 2026, on #1541). `S14.20`
- A stat missing for one starter counts as 0, and the XI stays in: "zero, zero is a number" (Craig,
  12 Nov 2026, on #1541). `S14.21`
- Every past starter is stored: "what? why would we not store old players?" A starter
  Sportmonks sent no position for is flagged on the admin list, never the XI dropped (Craig, 12 Nov
  2026, on #1541). `S14.22`
- Each past starter takes the position he played in that match, never a season-wide guess: "We
  should just be using the roles per match. Sometimes players fill in." A starter whose match gives
  no position is flagged and isn't given one (Craig, 13 Nov 2026, on #1541). `S14.23`
- A past player with no FPL code is stored under ai-carling's person id. He counts in his club's
  XI, but is never matched to a Sportmonks player, so never shows in Scouting or last season's
  points (Craig, 13 Nov 2026, on #1541). Replaced by `S20.40`: every past man is held on his
  Sportmonks id. `S14.24 withdrawn`
- The flag is a "Players in past XIs with no position" line in the lab report: the count, and the
  first 10 names with their club and match (Craig, 13 Nov 2026, on #1541; the label no longer says
  "starters", as "starter" is American, Craig, 18 Nov 2026). `S14.25`

## The first scoring set

- The mini beta runs on one first scoring set: FPL's own scoring without bonus points, for now (21
  Oct 2026; it replaces starting from the Tim Hortons Pro League's values). Craig changes it in the
  rules editor, by patch. FPL has only GK, DEF, MID and FWD, so all three midfield areas take MID's
  values, and every position takes its area's.
- It doesn't score FPL's defensive contribution: "we arent using the combined stat, we have no need
  to", "Drop it from scoring" (Craig, 4 Nov 2026). The stat stays in the catalogue.
- Since then a goal is worth 5 for every outfield man, wherever he stands, and 10 for a keeper. FPL's 4 up front
  and 6 at the back gave more the further back a man stood, which "always leads to playing a player
  as far back as possible" (Craig, 1 Jan 2027, then "Yes, change it"). Over 9,961 real starts since
  2025/26 (worked out 1 Jan 2027 from the playtest's saved match stats) it lifts strikers from 3.95
  points a start to 4.28 and costs defenders about 0.05. `S14.50`
- It carries the starting list of roles (`spec/05`). The platform's real sets are designed later.

## The rules editor

- It is in the mini beta. It is the admin's editor for the site's set (25 Oct 2026); for everyone
  else Player scoring only shows the rules.
- What it opens on is simple: each category with one value. Pricing by area or position, the
  points limits, the minutes and stacking sit behind checkboxes. Its look is two panes, picked
  from three mock-ups (Craig, 22 Oct 2026): the categories down the left, the chosen one on the
  right (#30).
- It is the admin dashboard's Scoring tab, with Live and Draft patch tabs; managers read the set on
  the Table page's Scoring tab (`S12.19`): "Admin tab" (Craig, 30 Nov 2026). `S14.35`
- Two people editing the rules at once: the second save warns rather than silently replacing the
  first (Craig, 22 Oct 2026). It is refused, naming who saved and when; their edits stay on
  screen, with the latest rules offered in their place.

## On screen

- The player card breaks each match down by category (goals 5, assists 3, minutes 2, role +2).
- Each line of a breakdown says why: the stat, the rule's value for his area or position, and any
  points limit or minutes rule that cut it; the breakdown names the version of the set the match
  was scored under (Craig, 31 Oct 2026), and says nothing of it before the set's first change (Craig,
  30 Dec 2026, shown the line gone: yes). A player who lands exactly on a points limit gets a note
  saying he reached it, though it cost him nothing (Craig, 1 Nov 2026: "yes"; #863). The site writes it from the scoring rows, not AI. The player card's lines
  are his base points; the matchup's carry his role's line too (`spec/10`). `S14.45`
- The minutes line says minutes and points in words: "45, 1 point for 1 minute or more"
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S14.51`
- Bench players' points show greyed on the matchup, and count only if the player is subbed on
  (`spec/05`). The player card shows every match at his base points, the bench's included
  (`spec/12`; Craig, 31 Oct 2026).
- Dense tables use short codes (G goals, A assists, CS clean sheet, KP key passes, Tkl tackles
  won) with the full name on hover; the rules editor uses full names. Tackles won is Tkl, not TW,
  which is the Touchline winger role's initials (18 Nov 2026, the matchup's Stats picture). `S14.30`
