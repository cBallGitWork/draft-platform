# 4. The draft

Feature 4 of [SPEC.md](../SPEC.md). Only Craig's answers.

**Contents:** [Starting it](#starting-it) · [The picks](#the-picks) · [Auto-pick](#auto-pick) ·
[The queue and the ranking](#the-queue-and-the-ranking) · [The draft room](#the-draft-room) ·
[The commissioner](#the-commissioner) · [After the draft](#after-the-draft)

## Starting it

- Held in the app. It starts on a date the commissioner sets, or when the commissioner
  presses start. Most leagues draft online, not in one room (Craig, 20 Oct 2026).
- With no date set, the draft waits for the commissioner to press start. The draft room is in the
  menu from the moment the league is set up, so managers can rank their queue before it starts
  (Craig, 4 Nov 2026, "yes" to Claude's recommendation).
- The draft runs with the teams that exist, even when the league has fewer than its maximum
  (Craig, 2 Nov 2026).
- Draft order is a league setting: random, set by the commissioner, or last season's finish. A
  random order is drawn before the draft starts, so managers have time to plan (Craig,
  2 Nov 2026).
- Last season's finish isn't offered: "i dont think we implment this, a comish can easily set the
  order in 30s" (Craig, 4 Nov 2026, on #1087).
- A new league's order is the order its teams joined: "order by who joined league date/time". The
  commissioner can reorder it, and "any time a new team coems in, straight to the bottom" (Craig,
  4 Nov 2026, on #1087).
- Draft order is no longer a setting: "Drop it" (Craig, 4 Nov 2026, on #1089). Nothing is drawn on
  its own: "need lfexbility, drandom draw could be done offiline, and comish sets it up, could be a
  random button, order could be preset offline before the teams are signed up". The commissioner
  puts the teams in order himself, which covers a draw done offline, or presses "Draw at random",
  which orders the teams there then; either as often as he likes until the draft starts, and
  before every team has signed up. If he does neither, the draft runs in the order the teams
  joined. A team that joins after the order is set goes to the bottom, and only his button or his
  own edit changes it: "Yes, all of that" (Craig, 4 Nov 2026, on #1089).
- The draft starts with at least 2 teams, in a league with a squad size limit (Craig, 4 Nov 2026,
  on #1089).
- A start date can be cleared, which goes back to waiting for the commissioner to press start; it
  must be in the future; and no team can join once the draft has started (Craig, 4 Nov 2026, on
  #1089). A date can't be set until the league has 2 teams: "no date until 2 teams, stops people
  making mock/dummy leagues which is common". If fewer than 2 remain when the date comes, the draft
  doesn't start then and waits, as with no date (Craig, 4 Nov 2026, on #1089, "yes" to Claude's
  recommendation).
- Next season's draft for keeper and dynasty leagues waits until keeping has its own grill (Craig,
  4 Nov 2026, on #1089).

## The picks

- Snake only. The number of rounds is the league's maximum squad size. A league needs a squad size
  limit before its draft can start (Craig, 4 Nov 2026, on #1089). `S04.18`
- A pick that would break the squad's rules is greyed out and can't be made (Craig, 2 Nov 2026):
  - a player whose club the team is already at the league's maximum for;
  - a player whose pick would leave too few picks to reach an area's minimum: with 2 picks left and
    2 goalkeepers still needed, every outfielder is greyed out. `S04.19`

  So every finished squad is legal.
- The players still undrafted count too. A player whose pick would leave no legal finish from the
  undrafted players is greyed out: with one keeper still needed, and every undrafted keeper at a
  club the pick would put the team at its maximum for, that pick is greyed out. If no legal finish
  exists at all, the squad-only checks apply: "Yes, grey those out" (Craig, 5 Nov 2026, on #1088).
- With no maximum squad size the draft can't start; the start is refused and League settings says
  why: "Can't start without a max" (Craig, 5 Nov 2026, on #1088).
- A team left with no legal pick is an error, not the end of that team's draft: greying out always
  leaves a legal pick (Craig, 4 Nov 2026, on #1090: "ok").
- The other teams' minimums count too. A player whose pick would leave another team unable to reach
  an area's minimum from the players left is greyed out: with every squad needing 2 keepers, Ann
  can't take a third while Bob still needs him: "Stop Ann taking him" (Craig, 22 Dec 2026). `S04.35`
- Every finished squad can also field eleven men in one of the league's formations. A pick that would
  leave too few picks to reach both that and the minimums is greyed out: with one pick left and only
  one central midfielder, everyone but a player who completes a formation is. Wingers fill the
  midfield minimum, which is how three of nine drafted squads could field only ten. If no such finish
  exists at all, the other checks apply. A classic league has no formations, so this isn't asked
  there (Craig, 31 Dec 2026: "Yes, save and build"). `S04.74`
- If auto-pick fails on an error, the draft pauses and the commissioner gets a letter, so they can
  pick for that team or start it again: "Pause and tell the commissioner" (Craig, 22 Dec 2026).
  The same goes for a pick's clock that can't start and a draft that can't finish (Craig, 23 Dec
  2026: "Yes"). `S04.36`
- A player already drafted counts at the positions he had when he was drafted, for the rest of the
  draft; a position he gains or loses meanwhile shows only after the draft, so a team is never left
  with no legal pick (Craig, 11 Nov 2026, on #1484: "Accept all"). `S04.27`
- A pick counts only for the turn it was made on. Ann's clock runs out and auto-pick takes Saka for
  her; a second later her own pick (Palmer) arrives: it is refused, and she sees "Too late:
  auto-pick took Saka for you". Palmer stays in her queue. A pick her app re-sends on reconnecting,
  after that turn has passed, is refused too, and she's shown what happened, even when her next turn
  is on the clock and Palmer is free (Craig, 14 Nov 2026, grill batch 1, on #2191). `S04.20`
- Ann reloads the draft room while she's on the clock. She's back on her turn with the time left as
  it was (the clock never stopped), her queue and lists as saved. A pick not yet sent is lost
  (Craig, 14 Nov 2026, grill batch 2, on #2201). `S04.21`
- Ann's laptop clock is 2 minutes slow. The draft clock goes by the server's time, so she sees
  the same time left as everyone else (Craig, 14 Nov 2026, grill batch 3, on #2211). `S04.24`
- The draft can't start until every squad is empty (Craig, 4 Nov 2026, on #1090: "ok"). A start
  date can still be set while squads hold players; if they still do when it comes, the draft
  doesn't start, its date is cleared and the commissioner gets the letter, as with too few teams
  (Craig, 11 Nov 2026, on #1459: "Accept all"). `S04.13`
- The rounds are the squad maximum in the latest rules, counting a change waiting for next
  gameweek: "the squad size is what indicates the draft size" (Craig, 7 Nov 2026, on #1130,
  replacing his 4 Nov answer on #1090). The squad rules the draft starts under are that waiting
  change's too ("ok", same day). `S04.1`
- "Picks follow the squad rules the draft started under" (Craig, 4 Nov 2026, on #1090).
- "The commissioner's assign, move and release are refused while the draft is live" (Craig, 4 Nov
  2026, on #1090).
- Each pick runs on a clock the league sets, from seconds (live) to hours (a slow draft over
  days), and the clock can pause.
- A draft is slow when its pick time is an hour or more, so the draft room counts the wait to a
  turn in hours or days ("in about 2 days") rather than in picks, and the commissioner's last-pick
  line says when that pick was made (Craig, 24 Dec 2026, on #3667:
  "An hour or more a pick"). `S04.39`
- The board shows a pick by his first initial and surname, "E.Haaland", with his full name when he
  is pointed at (Craig, 30 Dec 2026, on #4831: "E.Haaland ?"). `S04.57`
- A player who goes by a whole name keeps it, on the board and on the pitch: "Gabriel Jesus", never
  "G.Jesus" or "Jesus". Sportmonks marks who does, and the admin can change any player's by hand (Craig,
  31 Dec 2026: "Whole, admin can fix"). `S04.64`
- Two on the board who would read the same both show their full names: "Jacob Murphy" and "Josh Murphy"
  (Craig, 31 Dec 2026: "Full names"). `S04.65`
- In a draft held mid-season, the draft list shows each man's points this season and last season's
  side by side, each labelled (Craig, 30 Dec 2026: "Both seasons"), last season's first. The selected
  player's panel shows both too, each with its games (Craig, 31 Dec 2026: "Yes, save and build"). `S04.58`
- A pick put into the lineup as the draft goes stays where it was put, even where moving it would
  start one more man (Craig, 30 Dec 2026, on #4557). `S04.59`
- The pick clock runs from "shortest 15 seconds longest 24 hours", and a new league's is 90 seconds
  (Craig, 4 Nov 2026, on #1087).
- Picks in the current draft can be traded in every league, before the draft starts only (Craig,
  2 Nov 2026).
- A drafted player who leaves his fantasy league's competition brings his team nothing in return.
  He stays on his manager's team, scoring nothing and shown as "left", until his manager drops him
  (Craig, 9 Nov 2026, on #1196). `S04.6`
- A league plays one or more competitions and drafts from the players of the ones it picked, each
  player on one team only: "we said we can mix and match", "one from the competitions picked, and
  its 1 player to one team" (Craig, 10 Nov 2026, in chat, on #1196). Whoever sets up the
  league picks them: "whoever sets up the league, its a core opeion" (Craig, 10 Nov 2026, on
  #1429). `S04.10`
- A league's competitions can be changed until its draft starts: "Yes until draft starts" (Craig,
  25 Dec 2026, on #1429). `S04.41`
- A player with no position can't be picked, by his manager, the commissioner or auto-pick: "A
  player can't be available for selection by anyone until he has a position" (Craig, 2 Dec 2026,
  #2801). The admin's area isn't a position: "he can't be drafted or claimed until a start or
  Sportmonks' label gives him one". He is "hidden from the draft board ... until he has a position
  (not greyed out). Auto-pick never sees him" (Craig, 10 Dec 2026). In a classic league his line is
  his position. `S04.34`
- A league drafts only from its own competition's players, no player in both (Craig, 9 Nov 2026, on
  #1196). Replaced by `S04.10`, a league mixing competitions (Craig, 10 Nov 2026). `S04.7 withdrawn`
- A traded pick shows on the board in the column of the team it came from, where that team's turn
  comes, named for the team that owns it now "via" the team it came from (Craig, 1 Dec 2026,
  replacing his 4 Nov "under the team that owns it now"). `S04.33`
- A pick trade is one pick for one pick: "nah dont allow uneven picks, teams just need to figure
  tha tout" (Craig, 4 Nov 2026, on #1096). An offer with a pick in it holds one pick each way and
  nothing else, no players (Craig, 8 Nov 2026, on #1096). `S04.2`
- A traded pick is a team's pick in a round, not a fixed slot: "Just trade '3rd round pick' rather
  than precise number" (Craig, 8 Nov 2026, on #1096, replacing his 4 Nov "a fixed slot"). It goes
  wherever that team's turn falls in that round, so the order can still change. `S04.3`
- A pick trade still in review when the draft starts closes without going through, and both
  managers get a letter saying why; any pick offer still open closes the same way (Craig, 8 Nov
  2026, on #1096). `S04.4`
- When the squad maximum is cut below a round that holds a traded pick, both picks in that trade go
  back to their old owners when the draft starts (the trade is undone), with the two managers told
  in Mail (Craig, 11 Nov 2026, on #1457: "Accept all"). `S04.11`
- Until waivers are built, players nobody drafts go to free agents (Craig, 4 Nov 2026, "yes" to
  Claude's recommendation). Done: waivers were built (5 Nov 2026, #1197), so the answer below
  holds. `S04.16 withdrawn`
- Players nobody drafts go to waivers or straight to free agents: a league setting, waivers by
  default (Craig, 2 Nov 2026).
- When they go straight to free agents, they can be signed as soon as the draft ends, first come,
  first served, until the next deadline, then go on waivers as usual (Craig, 30 Dec 2026, on #4642:
  "Straight away"). `S04.52`

## Auto-pick

- Auto-pick is a pick made for a manager by the draft, not by him (Craig, 2 Nov 2026).
- It takes the best player left in his queue; when the queue is out, the best in the admin's
  ranking. It skips anyone greyed out or on his do-not-draft list.
- It also skips an injured man, one with the red cross (`S05.59`), unless he is in the queue (Craig,
  29 Dec 2026: "Yes, build them", to "Should auto-pick skip injured men unless they're in your
  queue?"). A doubtful or suspended man is picked as before. `S04.46`
- After his queue, auto-pick takes a player who fills a place his squad is still short of, for an
  area's minimum or for eleven men (`S04.74`), before anyone else, the best of them by the same
  order. It never takes a third keeper who isn't in his queue while anyone else can be picked.
  Injured men and the do-not-draft list keep their places in the order: a fit man who fills nothing
  comes before an injured one who does (Craig, 31 Dec 2026: "Yes, save and build"). `S04.75`
- For auto-pick, a squad with no striker or no centre-back is short of one too, whatever its
  formations or minimums say: after the second playtest, two auto-picked squads had wingers for
  forwards and no striker. Not in a classic league, which has lines, not positions
  (Craig, 1 Jan 2027: "Yep keep building"). `S04.78`
- When a manager misses a pick, the draft room tells him at the top of the page: that his time ran
  out, who was picked for him, and how many he has missed. It stays until his next turn starts or he
  closes it (Craig, 1 Jan 2027: "Yep keep building"). `S04.79`
- The draft room calls a timeout, a pick whose clock ran out, a missed pick: its Auto-pick panel
  reads "Missed picks 1 of 2", never "Timeouts" (Craig, 24 Dec 2026, on #3344: "Missed picks").
  `S04.37`
- League settings says missed picks too, to match the draft room: its Draft tab reads "Auto-pick
  after missed picks" and "Missed picks before auto-pick", never "timeouts" (Craig, 24 Dec 2026, on
  #3747: "Missed picks"). `S04.38`
- A league setting says how many timeouts a manager gets before he goes on auto-pick, 2 unless
  the league changes it, or "never": then the clock runs for every pick (Craig, 2 Nov 2026). He can
  take control back himself.
- A league sets from "1 fewest, 15 most" timeouts, so 0 isn't one (Craig, 4 Nov 2026, on #1087).
- When his clock runs out, the pick is made for him even if he is online, and it counts as one of
  his timeouts (Craig, 4 Nov 2026, "yes" to Claude's recommendation).
- A team with no manager is on auto-pick from the start. Before the draft starts, the commissioner
  can mark such a team "I'll pick for this one", and then picks for it himself.
- Timeouts count across the whole draft, not only in a row (Craig, 4 Nov 2026, on #1091: "ok").
- A manager on auto-pick gets his full clock for his first auto-pick: "run for the first time incase
  they forgot to switch off". After that his pick is made at once, and the next team's clock waits
  10 seconds (Craig, 4 Nov 2026, on #1091).
- A manager can turn auto-pick on himself, before the draft or during it. Then the pick on his
  clock and every later one are made at once, and his timeout count stays as it is (Craig, 5 Nov
  2026, on #1100: "Build all, take recs"). `S04.28`
- An auto-pick shows "auto" in its cell on the board for the whole league (Craig, 5 Nov 2026, on
  #1100). While a manager is on auto-pick, a notice at the top of the draft room tells him so, whether
  his next pick is still his, and the last one made for him, with a Take control back button; it takes
  the place of his Auto-pick panel (Craig, 29 Dec 2026: "Yes, build it", replacing the panel's own
  line). `S04.29`
- A team with no manager, which the commissioner hasn't taken on, is auto-picked at once, and the
  next team's clock starts after the 10-second gap (Craig, 4 Nov 2026, on #1091).
- When a manager leaves or is removed while his team's pick is on the clock, the pick is made for
  the team at once, not at the clock's end, as nobody can pick for it (Craig, 8 Nov 2026, on #1334:
  "Auto-pick at once"). `S04.5`
- After a timed-out pick, the next clock waits the usual 10 seconds, as after every other pick
  (Craig, 4 Nov 2026, on #1091).
- A draft with a 60-second clock, the site down for 20 minutes: when it comes back, clocks that ran
  out during the outage fire no auto-picks and count no timeouts. The team that was on the clock
  gets its full clock again, as after a resume, and everyone sees "Draft resumed after a break"
  (Craig, 14 Nov 2026, grill batch 2, on #2204). The site counts as down when a pick runs 1 minute
  or more late; a team with no manager whose clock ran out in the outage is auto-picked for at once
  when the site comes back. Only the web host down while the draft's server runs is no outage: the
  commissioner can pause and undo (Craig, 15 Nov 2026, on #2241). The restart after an outage sends
  no up-next letter, the same as a resume (`S04.14`) (Craig, 16 Nov 2026, on #2398: "Yes to your
  recs"). `S04.22`
- A team the commissioner said "I'll pick for this one" for gets its full clock again too, when the
  site comes back (Craig, 30 Dec 2026: "A full new clock"). `S04.51`
- Players the ranking leaves out come after every ranked player, ordered by last season's points,
  then newcomers by name ("rec"). A manager who takes control back has his timeout count reset to
  0 ("ok"). A new manager taking over an empty team mid-draft starts off auto-pick ("ok") (Craig,
  4 Nov 2026, on #1094).
- If every legal player is on the do-not-draft list, auto-pick ignores the list for that pick only
  and takes the best legal player by the usual order. Players level on last season's points go A
  to Z by the name the site shows (Palmer before Saka) (Craig, 5 Nov 2026, on #1094).
- Until last season's points are priced (#1114), the fallback reads dummy staging data: "just make
  a dummy csv for this, its just staging data currently" (Craig, 5 Nov 2026, on #1094). Done: last
  season's points were priced (5 Nov 2026, #1114), and the fallback reads them. `S04.17 withdrawn`

## The queue and the ranking

- Before the draft, each manager ranks players into his queue; his Scouting shortlist feeds
  it (`spec/19`). The queue is also his auto-pick list. It needn't be complete.
- He also keeps a do-not-draft list, which auto-pick never takes from.
- A manager's queue and do-not-draft list are private to him (Craig, 2 Nov 2026).
- The queue and do-not-draft list are the team's, not one draft's: "teams" (Craig, 4 Nov 2026, on
  #1092). No player is on both: adding him to one takes him off the other ("ok"). Each holds at
  most 250 players: "250 limit for bigger drafts".
- When a manager leaves or is removed, auto-pick keeps using both lists while the team has no
  manager; a new manager taking the team starts with both empty and never sees the old ones
  (Craig, 11 Nov 2026, on #1606: "Auto-pick only, then wiped"). `S04.15`
- A manager can change his queue and do-not-draft list between picks once the draft has started. A
  drafted player stays listed but is skipped (Craig, 4 Nov 2026, on #1092).
- A player who leaves the Premier League (sold abroad, say) stays listed in a queue, greyed out, and
  auto-pick skips him (Craig, 14 Nov 2026, grill batch 2, on #2200). `S04.25`
- The shortlist feeds the queue both ways: a shortlisted player added one at a time, and an "add my
  whole shortlist" button that adds them to the bottom of the queue in name order. Shortlisted
  players already in the queue keep their place; any on the do-not-draft list move off it. The
  button adds as many as fit under 250 and tells the manager how many were left out. Neither puts
  an already-drafted player in the queue; adding one by hand says he's already taken (Craig, 4 Nov
  2026, on #1137). `S04.26`
- The shortlist's "Add to queue" shows only while the draft is to come or live: once it is over, it
  goes, as testers read it during the season as the bid list (Craig, 18 Nov 2026, on #2651). `S04.32`
- The admin's ranking is a file the admin uploads, a list of players with a rank number, from
  research the admin does himself. It is one ranking for the whole platform. Last season's points
  won't do alone, since players join the league each season (Craig, 2 Nov 2026).
- With no ranking uploaded, auto-pick falls back to last season's points under the site's scoring
  (`spec/14`), newcomers last by name (Craig, 2 Nov 2026).
- The ranking file is a CSV of a player and a rank, each player keyed on his Sportmonks player
  id, not FPL's code (Craig, 9 Nov 2026, on #1196). No two players share a
  rank; gaps are fine (1, 2, 5); a player left out falls back to last season's points; a bad row
  refuses the whole file, with every bad row listed and the old ranking kept (Craig, 4 Nov 2026,
  on #1093, "your suggestions 1 to 5 stand"). `S04.8`
- In the ranking file, a byte-order mark at the start (as Excel saves one) is ignored, and ";"
  works like "," when the whole file uses it (Craig, 14 Nov 2026, grill batch 3, on #2210). `S04.23`
- "remember that new plahyers will be added/removed and drafts can take place mid season" (Craig,
  4 Nov 2026, on #1093). So an id for a player no longer in the game is skipped and listed as
  skipped, not a bad row; a player added after the upload falls back like any unranked player; and
  nothing assumes the draft is in pre-season. `S04.9`
- The admin's Settings tab uploads the ranking, and downloads every player with his name, club and
  Sportmonks player id for the admin to type the ranks into; that same file uploads as it is, and a
  player with no rank typed counts as left out (Craig, 25 Dec 2026: "Yes, add it", on #3989).
  `S04.40`

## The draft room

- A manager can undo his own pick for 10 seconds after making it, in case of a mistake (Craig,
  4 Nov 2026: "give players a 10s window to undo their pick incase of a mistake").
  The next manager's clock waits until those 10 seconds are up (Craig, 4 Nov 2026, "Yes, clock
  waits").
- The 10-second undo is only for a pick the manager made himself, not an auto-pick or a
  commissioner's pick, and the draft ends after the last pick's 10 seconds (Craig, 4 Nov 2026, on
  #1090: "ok").
- While those 10 seconds run, the next manager's Draft button is off and counts down to when he can
  press it, so he is never told it's his turn and then refused (Craig, 30 Dec 2026: "Yes, build them
  all"). `S04.60`
- While it is off, the button says why: the last manager can still undo his pick
  (Craig, 1 Jan 2027: "Yep keep building"). `S04.80`
- With two picks in a row, the second player's Draft button waits beside the first's Undo, off and
  counting down to when he can press it (`S04.60`), and says "You can still undo your last pick".
  When he may draft, and the clock, don't change (Craig, 1 Jan 2027: "Yes, build the six draft fixes
  and merge it"). `S04.87`
- The draft room never offers a manager a man who is already on a team. The panel of the man he has
  just drafted closes when his 10 seconds to undo are up; any other drafted man's panel says whose he
  is, with no Draft button (Craig, 1 Jan 2027: "Yep keep building"). `S04.81`
- On the desk, the clock and whose turn it is stay at the top of the window as a manager scrolls, with
  the players list's tabs, Find and column heads under them, and the selected player's Draft button
  stays in reach beside the list (Craig, 29 Dec 2026: "Yes, build it"). `S04.47`
- While the draft is live its title bar says the pick out of how many, the team on the clock with the
  time left, the team next, the manager's next pick and what he still needs, with All rounds and the
  scoring notice after them. The round and pick, the seconds a pick and the team after next are off it
  (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `S04.89`
- On the desk the title bar's facts about the picks are never cut off: when it is tight, the team
  names on the clock and next give way, each whole on hover (Craig, 1 Jan 2027: "Yes, build the six
  draft fixes and merge it"). `S04.88`
- While the draft is live, the draft room tells a manager which areas his squad is still short of the
  league's minimum in, and by how many: "You still need 2 goalkeepers, 3 defenders". It counts under
  the squad rules the draft started under, each drafted player at the positions he had then
  (`S04.27`), and one who plays two areas in whichever helps. It goes once every minimum is met
  (Craig, 29 Dec 2026: "Yes, build it"). `S04.48`
- Once every minimum is met, "You still need" names the positions his squad lacks to field eleven
  men, in the formation it is nearest to filling, the league's first on a tie: "a central
  midfielder". It goes once his squad can field eleven (Craig, 31 Dec 2026: "Yes, save and build").
  `S04.76`
- Dropped: naming what his eleven lacks from the first round, by position. "You still need" counts
  the squad again (`S04.48`), then names positions once every minimum is met (`S04.76`): "You draft a
  squad not a formation" (Craig, 1 Jan 2027). `S04.82 withdrawn`
- While his squad is short of midfielders, an attacking midfielder's panel in the draft room says he
  doesn't count as one (Craig, 1 Jan 2027: "Yep keep building"). `S04.83`
- A player's panel in the draft room says so too when he would fill a position the squad is short
  of: "counts as a forward" (Craig, 30 Dec 2026, on #4783: "Keep it"). `S04.56`
- An injured, suspended or doubtful player's panel in the draft room says so by the Draft button, as
  his player card does: his mark, what's wrong and when he's due back, where the site holds it. It
  warns and never blocks. A tester drafted three injured men and found out afterwards (Craig, 1 Jan
  2027: "Yes, build the six draft fixes and merge it"). `S04.85`
- A player refused because he'd leave the squad short says what the manager must still draft, on his
  row and his Draft button: "You still need 1 goalkeeper, 2 forwards", as the title bar names it
  (`S04.48`, `S04.76`). Where the minimums alone wouldn't explain it, it names the positions the
  eleven lacks too: a full-back is refused for "a centre-back", not "1 defender". The commissioner's
  Pick for says the same of the team on the clock: "Saka Potatoes still needs 1 goalkeeper" (Craig,
  1 Jan 2027: "Yes, build the six draft fixes and merge it"). `S04.86`
- Its player list is Scouting's players list (`spec/19`). It opens on a short overview, with a way
  into the other stats: "dont overblow it, maybe a easy to see view first, and section to allow
  user to deepdive, dont want it overwhelming on launch" (Craig, 4 Nov 2026). It shows no upcoming
  fixtures (Craig, 4 Nov 2026).
- A player a team can't pick stays in his place in the list, greyed out (Craig, 4 Nov 2026, "yes"
  to Claude's recommendation).
- Players already drafted drop out of the list, and Scouting's owner filter shows them (Craig,
  4 Nov 2026, on #1099: "rec yes").
- The board shows six rounds at a time, with the whole board a button away (Craig, 4 Nov 2026,
  "ok" to Claude's recommendation), in the page's title bar; the board and the players list have no
  title of their own (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `S04.90`
- No pick, the manager's or an auto-pick, files a Mail letter: "we dont need mail for that and each
  pick" (Craig, 4 Nov 2026, on #1091).
- A letter is a Mail inbox item (`spec/16`), not an email. Craig chose "Up next + draft over"
  (4 Nov 2026, on #1102):
  - "The next manager gets "you're up next". There is no pick-made letter to every manager for
    every pick."
  - "Every manager gets one letter when the draft ends."
  - "The commissioner's pause, undo and pick-for each send a letter to the whole league. Resume
    sends none."
  - "When a start date comes and the draft can't start, the commissioner gets a letter."
  - An undo or pick-for while the draft is paused sends the next manager's "you're up next" at
    once, with no deadline: "You're up next. The draft is paused; your clock starts when it
    resumes." Resume still sends none (Craig, 11 Nov 2026, on #1461: "Accept all"). `S04.14`
- A "you're up next" letter goes from Mail once its pick is made, by him, the commissioner or
  auto-pick, so none is left when the draft ends. An undo that puts him back on the clock sends a
  new one (Craig, 31 Dec 2026: "Yes, save and build"). `S04.77`
- The commissioner putting the teams in draft order, drawing it at random (each draw), setting or
  clearing the start date, and marking or unmarking a team "I'll pick for this one" each send a
  letter to the whole league, as every commissioner action does (`spec/15`; Craig, 15 Nov 2026,
  on #2149: "All four actions file a letter"). `S04.31`

## The commissioner

- The commissioner can pause the draft, undo a pick, and pick for a manager.
- Pausing and resuming are by hand; a pause keeps the time left on the clock. `S04.42`
- While the draft is paused, he can change the pick time; the new time applies when it resumes.
  The pick on the clock restarts on the full new time (Craig, 4 Nov 2026, on #1135: "90s with 30s
  left, changed to 60s: it resumes on 60s"). `S04.43`
- A draft starts on the newest pick time, timeout limit and undrafted-players setting, those last
  typed in League settings, even a change waiting for the next gameweek: "Last typed" (Craig, 10
  Nov 2026, on #1439). `S04.30`
- The commissioner's undo is a plain button, with no confirm (Craig, 4 Nov 2026, "ok" to Claude's
  recommendation).
- Undo takes back the last pick only, and can be repeated to go back further. The pick put back
  gets a full clock at the league's pick time, the new one if he has changed it (Craig, 4 Nov 2026:
  "Full clock, but if admin changes the time per pick it resets to that too").
- There is no cap on how often or how long he can pause (Craig, 2 Nov 2026).
- A pause during a manager's 10-second undo window freezes the window too (Craig, 4 Nov 2026, on
  #1091: "ok").
- Undo after the draft has ended is not allowed: "no". Undoing an auto-pick that came from a
  timeout takes that timeout off his count, and takes him off auto-pick if that timeout put him on
  it: "yes". A team the commissioner picks for, whose clock he misses, is auto-picked with no
  timeout counted; picking for a manager is never that manager's timeout: "ok comishes can undo so
  no worried" (Craig, 4 Nov 2026, on #1095).
- "comish can also make any pick for any team (incase a manger hops on a flight or something)":
  whenever a team is on the clock, managed or not, the commissioner can make its pick, filed as
  his (Craig, 5 Nov 2026, on #1095).
- The commissioner can put one absent manager's team on auto-pick while the draft runs, without
  changing the league's setting. The manager takes control back himself, as from any auto-pick
  (Craig, 29 Dec 2026: "Yes, build them", to "Can the commissioner put one no-show on auto-pick?").
  `S04.45`
- Undo and pick-for both work while paused; the draft stays paused and the next clock starts on
  resume. The pick an undo puts back gets its full clock, starting at once, and auto-pick waits
  until it runs out, even for a team that would be picked for at once. The draft room has its own
  pick-time box, used only while paused, which changes this draft's time at once and League
  settings' pick time too; League settings' pick time can't be changed while the draft is running
  unpaused. The commissioner can mark and unmark "I'll pick for this one" until the start; a
  manager joining the team takes the mark off (Craig, 5 Nov 2026, on #1095, "all recommendations").
  `S04.44`
- In League settings' Draft order, the "I'll pick" column shows only while a team has no manager.
  When every team has one, it is hidden (Craig, 29 Dec 2026: "Yes file all", to "I'd hide it until
  a team has none"). `S04.49`

## After the draft

- The draft room leaves the menu once the draft is over, and its record lives in results: "no the
  room goes off the meny, results can be somehwere else for record" (Craig, 4 Nov 2026, on #1098).
- A mid-season draft ending during a gameweek: squads and lineups count from the next deadline,
  "yes, but the league decides when a league starts by choosing the gameweek" (Craig, 4 Nov 2026,
  on #1097). The league rule "scoring starts in gameweek N" is set by the commissioner, defaulting
  to the next gameweek after the draft ends; squads and lineups count from that gameweek's
  deadline: "Yes, add the rule" (Craig, 5 Nov 2026, on #1097).
- Craig's answers on that rule (5 Nov 2026, on #1097, every recommendation picked):
  - Gameweeks before N score nothing and have no head-to-head; the round robin starts at N; free
    agency and trades stay open: "No scores, market open".
  - It can be set any time until N's deadline, to any gameweek not begun; once N's deadline passes
    it's fixed: "Any time until its deadline".
  - A draft still running at N's deadline: scoring starts at the next gameweek after the draft
    ends, and the commissioner gets a Mail letter saying so: "Start moves to GW 9".
  - League settings offers only ticked gameweeks; unticking N moves the start to the next ticked
    one: "Only ticked gameweeks".
  - A league with no start set scores every ticked gameweek, as before, so no score moves; the
    rule applies once a league sets it, or when a draft ends after it ships: "No start = every
    ticked GW".
  - A league with no start set that has already scored a gameweek can't set one: its start is
    fixed, the same way a set start is fixed once its deadline passes: "Refuse it. Once a league
    has scored a gameweek its scoring start is fixed" (Craig, 11 Nov 2026, on #1588). `S04.12`
- Ticking back, before its deadline, a gameweek whose untick moved the scoring start puts the start
  back to that gameweek, unless the start has been set by hand since; the letter says scoring starts
  there again, and when the start stays later it doesn't say the ticked gameweek counts: "Yes"
  (Craig, 30 Dec 2026, on #4733). `S04.50`
- A gameweek whose deadline passes before the league has drafted counts for nothing: no scores, no
  draws, no letters, nothing towards Manager of the Month, and it locks nothing. A league whose
  squads were filled by hand, with no draft, still scores (Craig, 30 Dec 2026, on #4641: "Nothing").
  `S04.53`
- A league whose squads the commissioner filled by hand has a button, "We're not drafting", once
  every squad is filled. Pressing it opens trades, free agents and waivers, as a finished draft does
  (Craig, 30 Dec 2026, on #4122: "A button for it"). `S04.54`
- In a league with no squad size limit, a squad is filled for that button once it holds a player
  (Craig, 31 Dec 2026, on #4905: "One player each"). `S04.61`
- A gameweek that scored with squads filled by hand still counts after the commissioner empties
  every squad to hold a draft (Craig, 31 Dec 2026, on #4917: "Yes, they stand"). `S04.62`
- Pressing "We're not drafting" calls off every open trade offer that holds a pick, tells both
  managers why, and nobody can offer picks after it (Craig, 31 Dec 2026, on #4905: "Call it off").
  `S04.63`
- After "We're not drafting", players in no squad go where the league sends undrafted players, on
  waivers or free agents, as after a finished draft (Craig, 31 Dec 2026, on #4904: "Follow the
  setting"). `S04.66`
- The commissioner can still change the draft order after "We're not drafting", as rotating waivers
  and level teams go by it (Craig, 31 Dec 2026, on #4904: "Keep it open"). `S04.67`
- After "We're not drafting", the main menu has no Draft, and an old link to the draft room says
  there's no draft (Craig, 31 Dec 2026, on #4904: "Take it off the menu"). `S04.68`
- The finished draft's record is a Draft tab on the Table page: the board, with every round and
  pick (Craig, 30 Dec 2026: "A tab on the Table page"). Its picture is `1440-draft.png` in
  `docs/design/approved/table/`. `S04.55`
- Above the board that tab is the draft report: every squad side by side with the points of its best
  eleven, split into keeper, defence, midfield and attack, and of its whole squad, best eleven
  first; the three steals, and the three picks that went too early. A steal went later than his
  points rank him among the drafted players, a pick too early went sooner, widest first. No grades
  (Craig, 31 Dec 2026: "Yes, save and build"). `S04.69`
- The report measures the squad each team drafted, whoever a team has signed or sold since, and its points
  keep counting through the season, so by March it shows who drafted best (Craig, 31 Dec 2026: "Yes,
  save and build"). `S04.70`
- The report opens on this season's points, or last season's while no match has been played this
  season, with a switch between the two. A player with no points held for a season shows a dash and
  is neither a steal nor too early (Craig, 31 Dec 2026: "Yes, save and build"). `S04.71`
- The report says what a drafted squad is short of: a centre-back, a full-back or a striker when it
  has none, and midfielders when it has only one (Craig, 31 Dec 2026: "Yes, save and build").
  `S04.72`
- When the last pick's 10 seconds are up, everyone in the draft room is taken to the draft report. The
  "draft is over" letter opens it too, as does a line on Home until the first deadline after the
  draft. Of eight playtesters, two found it by themselves (Craig, 1 Jan 2027: "Yep keep building"). `S04.84`
- Once a draft starts, the league's squads are measured by the squad size it drafts under, even
  before the next deadline, so a 16-round draft never reads "16 of 15" (Craig, 31 Dec 2026: "Yes,
  save and build"). `S04.73`

- In keeper and dynasty leagues, next season's draft is every player who was not kept, in the
  league's draft order.
