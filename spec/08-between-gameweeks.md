# 8. Between gameweeks

Feature 8 of [SPEC.md](../SPEC.md). Only Craig's answers.

**Contents:** [Waivers and free agency](#waivers-and-free-agency) · [Trades](#trades)

- Waivers in the league's waiver order, then free agents, first come first served, until the deadline.
- Trades between managers: players and picks in the current draft. Next season's picks, for
  keeper and dynasty leagues, wait for Later (Craig, 15 Nov 2026: "Later"). `S08.26`
- Trade review is a league setting: none, a commissioner veto, or a league vote.

## Waivers and free agency

From `/grill waivers and free agency` (5 Nov 2026). The words stay waivers, claim, drop and free
agent: "keep waivers since its known for draft" (Craig asked; yes).

- A dropped player goes on waivers for at least 24 hours before a run can take him.
- A manager with a full squad names who he drops with his claim; that player goes only if the claim
  succeeds. `S08.19`
- A manager puts in as many claims as he likes, ranked: if his first fails, his next is tried.
- The waiver order is reverse table order by default, or rotating (`spec/03`); corrected on 5 Nov
  2026, the same day:
  - Reverse table order is worked out again when a gameweek ends, the bottom of the table first. A
    team that wins a claim goes to the bottom until the next gameweek ends: "the table order resets
    only fully only when a gameweek ends".
  - Rotating: whoever last won a claim goes to the bottom, and it never resets: "rolling means
    whoever last made a waiver is at the bottom, that doesnt reset. you dont want to give the last
    pick in draft first waiver every week".
  - There is always a table ("theres always a table"), everyone on 0 at the start. Teams level in it
    go by its own tie-breaks, then by the reverse of the draft order, which is also rotating's
    starting order. `S08.18`
- Beside the player card's bid, one line says when bids on him settle, at the first run that can
  take him, and who bids first: "Bids settle Wed 6pm. Bottom of the table bids first." under reverse
  table order; "Bids settle Wed 6pm. Bid order rotates: a successful bid sends a team to the back."
  under rotating. A team that has won one this gameweek under reverse table order also reads "A
  successful bid sends a team to the back until the gameweek ends." Once his bid is in: "Bid in. You'll hear
  after Wed 6pm, in Mail.", with Withdraw beside it (Craig, 18 and 19 Nov 2026, #2648;
  reworded 30 Dec 2026: "wins a bid - very americansm we avoiding"). `S08.32`
- On Scouting, with Show: Released, the line under the list says when bids settle and who bids
  first in the league's own order: "The Status column shows when bids on a released player settle.
  Bottom of the table bids first." under reverse table order; "The Status column shows when bids on
  a released player settle. A successful bid sends a team to the back." under rotating (Craig, 9 Dec
  2026, #2999; confirmed 10 Dec 2026, #3125; reworded 30 Dec 2026;
  under the list, not the filters, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `S08.35`
- Waivers run Wednesday and Thursday at 18:00 UK time, every new league's default "for now"; the
  commissioner can change it (`spec/03`). `S08.22`
  - Changed run times count from the next deadline: a run time changed mid-gameweek never runs
    before it, even one still ahead this week, so the gameweek under way finishes on the run times
    it began with, the only ones managers were shown (Craig, 11 Nov 2026, #1468; 19 Nov 2026,
    #2706 and #2708: "Both wait for the next gameweek"; S03.11). `S08.34`
  - Changed run times count only from the next one still ahead, so a new time already gone this
    week never runs at once: runs only happen at times managers were shown (Craig, 11 Nov 2026,
    #1468). Reworded as S08.34, as every rule change now waits for the next gameweek (Craig,
    19 Nov 2026, #2706). `S08.10 withdrawn`
- The commissioner can press **Run waivers now**, which runs the waiver claims at once instead of
  waiting for the next scheduled run (Craig, 16 Nov 2026, #2267: "A yes"; Fantrax has the same).
  `S08.31`
- Run waivers now with no claims in sends the whole league one Mail letter saying waivers ran
  early and free agency is open; claims that win or lose keep their own letters (Craig, 24 Dec
  2026, on #3410: "Send one letter"). `S08.40`
- Both runs work alike: every player whose 24 hours are up is claimed in order. A drop on Tuesday
  at 10:00 makes Wednesday's run; one after 18:00 on Tuesday makes Thursday's.
- The window: from the first waiver run after a gameweek to the next deadline, when players are free
  agents ("i like the Window"). Before it opens, from the gameweek's last match to that run, managers
  drop players and put in claims, but nothing moves and there are no free agents: "theres a period
  where you cant make a waiver yet". For example, a Saturday to Monday gameweek: locked Saturday
  11:00 to Monday 22:00, claims and drops until Wednesday 18:00, then the window until the next
  deadline.
- From the deadline until the gameweek's last match is over, there are no claims, drops or free
  agent pickups. A run that falls in that time is skipped.
  - Only new claims are shut: a claim already in can still be withdrawn or re-ranked in that time
    (Craig, 11 Nov 2026, #1590). `S08.14`
- A run made late keeps its own check on now, and is skipped if its time fell in the lock (Craig,
  11 Nov 2026, #1470). `S08.11`
- A run does every claim or none: Wednesday's 18:00 run crashing after 3 of 6 claims leaves all 6
  undone, and it is tried again at once. A second run for the same time does nothing. Still failing
  after its retries, the admin is emailed and managers see "Waivers delayed" (Craig, 14 Nov 2026,
  #2193). `S08.23`
- A player nobody claims at a run is a free agent straight after it, first come first served, through
  the window.
- A player nobody bid on in time is a free agent straight after the run (Craig, 23 Dec 2026: "but they
  would just go to free agents...."). How late bids are kept out is Claude's call (23 Dec 2026): bids
  on a run's players close once its minute has passed, and until the run is made a new one is refused,
  saying so. A bid in by then can still be changed or withdrawn, and a player whose 24 hours weren't
  up at the run's time still takes bids, for his own run. `S08.39`
- A free agent nobody picks up goes back on waivers at the deadline, so the next run hands him out
  by the waiver order like any dropped player (Craig, 11 Nov 2026, #1478). `S08.13`
- Picking up a free agent with a full squad names who goes, and both happen at once: "think of it
  like a trade with the waiver bin" (being dropped).
- Where signing a free agent drops a man, Sign asks first, in its own place as Drop does: "Sign Solanke,
  drop Wilson?". With nobody going he signs at one press. A bid never asks: it moves nobody until it
  settles. It is the same on the player card, on Scouting's panel and in Compare (Craig, 1 Jan 2027:
  "Yes, build all six"). `S08.59`
- Once he has signed, the page says he is yours, and who you dropped for him. A refused signing says why
  instead (Craig, 1 Jan 2027: "Yes, build all six"). `S08.60`
- Churning is stopped: a free agent picked up and dropped before the next deadline goes straight
  back to being a free agent, never onto waivers, so nobody holds players away from the league.
  Once he has been in the squad for a deadline, a drop sends him to waivers like anyone else.
  Dropping is never restricted: "he can drop him anytime he wants".
- The churn rule covers only the manager who picked him up: a player who reaches another team by
  trade or commissioner move goes onto waivers for 24 hours when that team drops him, like any
  other drop (Craig, 11 Nov 2026, #1479). `S08.6`
- A player new to the Premier League mid-season goes on waivers for the next run, as players nobody
  drafts do by default (`spec/04`). A player who comes back to the Premier League mid-season counts
  as new, whenever he left, so every league's managers get the same fair chance at him (Craig,
  11 Nov 2026, #1489). `S08.8`
- When a league's undrafted players go to waivers, nobody signs or bids on one until they are on
  them, so if the site fails to put them there after the draft they are held, never free agents first
  come, first served: "Hold signings" (Craig, 23 Dec 2026). They show as released meanwhile, bids on
  players already on waivers carry on, and the hold ends by itself once they are on waivers. `S08.38`
- A claim that would break the squad's limits is refused at the run. `S08.20`
- A manager sees only his own pending claims; the commissioner sees everyone's. The league gets a
  Mail letter for each claim that succeeds, who came in and who went; a failed claim's letter goes
  only to its manager (`spec/16`).
- A failed claim's Mail letter says why: another team was ahead, his drop was already gone, or the
  squad's limits.
- A claim for a player his team already has, won by his own earlier claim in the same run or put
  there by the commissioner, goes quietly, with no letter (Craig, 11 Nov 2026, #1465). `S08.5`
- A pending claim for a player who leaves the Premier League (sold abroad, say) is withdrawn as he
  goes, and its manager gets a Mail letter saying so (Craig, 14 Nov 2026, grill batch 2, #2200). `S08.24`
- A player with no position can't be claimed or picked up: "A player can't be available for
  selection by anyone until he has a position" (Craig, 2 Dec 2026, #2801). The admin's area isn't a
  position: "he can't be drafted or claimed until a start or Sportmonks' label gives him one". He is
  hidden from the free agents list and the waivers list "until he has a position (not greyed out)".
  A claim put in before he lost it fails at the run, its manager told why ("X has no position
  yet"); a squad that holds him can still drop him (Craig, 10 Dec 2026, #2801). In a classic league
  his line is his position. `S08.36`
- No claim limits per season, week or team ("no limit"), and no can't-drop list.
- A team holds at most 300 pending claims and 50 open offers at once; a team at the ceiling is told
  to withdraw one first (Craig, 11 Nov 2026, #1609). `S08.16`
- Free agency and waivers open only once the league's draft is over: before it, pickups, drops and
  claims are refused and waiver runs are skipped ("refused until drafted"; Craig, 8 Nov 2026, #1326). `S08.1`

## Trades

From `/grill trades` (25 Oct 2026).

- An offer holds any mix of players and picks on either side, in any numbers. A squad pushed past
  its limits is warned, as an assignment is (`spec/15`). `S08.21`
- An offer can carry a one-line note.
- The other manager accepts, rejects or counters with a changed offer, which closes the old one.
- An offer nobody answers closes at the next deadline.
- Review: under a commissioner veto, the commissioner has 24 hours to block an accepted trade, or
  it goes through. Under a league vote, the other managers have 24 hours, and it is blocked only if
  most of them vote against.
- While a league is frozen for deletion, a trade's review clock stops; after an undo it carries on
  with the time that was left (Craig, 11 Nov 2026, on #1493: "The clock stops"). `S08.27`
- A trade under a league vote with no other manager able to vote, such as a two-team league or one
  whose other teams are all on the auto team, goes through at once (Craig, 11 Nov 2026, #1607). `S08.15`
- Once a trade is through, its players move at once. A gameweek already under way keeps their
  points with the old team.
- Players in a trade under review are held: they can't be dropped or used in another accepted
  trade. Once it goes through, any other open offer with one of its players closes, with a letter
  to both managers (Craig, 6 Nov 2026, #383, "Hold players during review"). Waivers' "Dropping is
  never restricted" is said of the churn rule only. `S08.29`
- A bid may still name a man in a trade under review as the one to go, but only works if that trade is
  stopped. It says so over the Bid button, on the player card and on Scouting, and Signings flags the
  bid "Fails unless his trade is stopped"
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S08.57`
- A player with no position can't be traded: "A player can't be available for selection by anyone
  until he has a position" (Craig, 2 Dec 2026, #2801). He is hidden from the trade screen "until he
  has a position (not greyed out)"; an offer naming him can't be made, and an open offer made
  before he lost it can't be accepted, saying why ("X has no position yet"). A squad that holds him
  keeps him and can still drop him (Craig, 10 Dec 2026, #2801). In a classic league his line is his
  position. `S08.37`
- On Trades' New offer tab, a player or pick held in a trade under a league vote shows "With the
  league" (Craig, 18 Nov 2026, #2654). `S08.33`
- Trades' New offer tab shows each man's season points and his points in the last five finished
  gameweeks beside his name, in both squads, so a manager can weigh up a deal without leaving the
  page. A trade's players elsewhere still show only their position and club (Craig, 24 Dec 2026, on
  the bots' playtest: "Yes, build and ship"). `S08.41`
- An offer opened on Trades shows the same two figures for each man on both sides, so a manager can
  weigh it up before he answers (Craig, 1 Jan 2027, on the third playtest: "Yes", to building all
  six). It replaces S08.41's last line there. `S08.53`
- A man who is out, or a doubt, wears his mark on Trades wherever he is named: New offer's two squads,
  an offer's row, the opened offer and the finished trades, as he does elsewhere (`S05.58`)
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S08.55`
- On Signings, a man's points are headed as his last six gameweeks', not just "Pts", as Scouting's
  are for the season (Craig, 1 Jan 2027, on the third playtest: "Yes", to building all six). `S08.54`
- Accept asks "are you sure?" before the trade goes through, naming who comes in and who goes, as
  Reject asks first (Craig, 24 Dec 2026, #3796: "Build both"). `S08.42`
- A half-made offer is still there after a look at another page. A reload clears it (Craig, 30 Dec
  2026, on #4249). `S08.52`
- Trades lists the season's finished deals, the trades that went through, newest first, beside
  Closed offers, whose table it follows (Craig, 24 Dec 2026, #3796: "Build both"). `S08.43`
- That list is every team's, one table for the league, so a letter about a trade between two other teams
  lands where it shows, and a commissioner with no team sees it too. Yours say "You" and are lit
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S08.56`
- A trade's letter names who made the offer with his team beside him, then the other team: "Ann (Saka
  Potatoes) offered Rovers a trade." A counter's reads the same way
  (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S08.58`
- Closed offers say who turned a trade down: "You rejected it" when it was you, the team's name when
  it was them (Craig, 30 Dec 2026, on #4603: "You, or the team's name"). `S08.50`
- An offer whose deadline has passed no longer shows as open on Trades, though the timed job that
  closes it may not have run yet (#3796). `S08.44`
- An offer closed because a match move passed its deadline stays closed when the admin undoes that
  move (Craig, 30 Dec 2026, on #4481). `S08.51`
- A man's panel on the Squad tab has Drop, which asks once more, and Replace him, which opens
  Scouting on his position's free agents with him already named as the man who goes; the manager can
  still name another (Craig, 28 Dec 2026, on the picture: "Yes, build and ship"). `S08.45`
- A trade deadline is a league setting, off by default: no trades after a gameweek the
  commissioner picks.
- An offer made during the trade deadline's gameweek closes once that gameweek's last match is
  over, when trades stop (Craig, 6 Nov 2026, #383). That time isn't known ahead, so the screen and
  the offer's letter say it in words, such as "After GW20's last match" (Craig, 11 Nov 2026,
  #1492). `S08.9`
- No player trades until the draft is over: before it starts and while it is live, mid-season
  drafts included, no offer with a player in it is made or accepted, as free agency and the
  commissioner's moves wait for it (Craig, 11 Nov 2026, #1482); a trade of picks only is open
  before it starts (`spec/04`; Craig, 28 Dec 2026: "Yes, file them"). `S08.7`
- Trades come after the mini beta, by August, with the veto and the league vote (`spec/15`;
  the vote, Craig, 31 Oct 2026). Replaced: trades are in the beta (Craig, 2 Nov 2026; docs/PLAN.md,
  The beta), and are built (#383). `S08.17 withdrawn`
- Under a veto, the commissioner gets a Mail letter for each accepted trade, with Block in it;
  under a vote, each other manager gets one with Against in it. A blocked trade files a letter to
  the whole league; one that clears review files the usual trade letter (`spec/16`; 31 Oct 2026).
- Under a veto, a trade the commissioner is in goes to the co-commissioner, or to a league vote
  if there is none (31 Oct 2026).
- When the commissioner or co-commissioner changes during a review, whoever holds the role now
  reviews the trade: he gets the review letter with Block in it and sees it in To review, the one
  who left can't block it, and the 24 hours don't restart (Craig, 11 Nov 2026, #1472). `S08.12`
- A league vote already under way stands when someone who isn't in the trade becomes commissioner or
  co-commissioner: he votes like anyone else (Craig, 30 Dec 2026, on #4854: "The vote stands").
  `S08.46`
- Under a veto, the admin can block a trade in review in any league, as its reviewer can, and the
  blocked letter names the admin as who blocked it (spec/15, The admin; Craig, 15 Nov 2026,
  #2148). `S08.28`
- While a team is on the auto team (`spec/09`), no offer goes to or from it, and its open offers
  close when the auto team switches on; a trade already accepted and in review finishes it. Its
  manager doesn't vote: "most of them" is most of the managers still playing (31 Oct 2026).
- A pending trade holding a player who leaves the Premier League (sold abroad, say), open or in
  review, is cancelled as he goes, and both managers get a Mail letter saying so (Craig, 14 Nov
  2026, grill batch 2, #2200). `S08.25`
- A new trade can still name a man who has left: his red cross (`S12.69`) tells the other manager
  (Craig, 30 Dec 2026, on #4417: "Yes, the cross is enough"). `S08.48`
- A man missing from one read of Sportmonks' squads hasn't left: bids and trades for him still go
  through. Missing from two in a row, he has (Craig, 30 Dec 2026, on #4742). `S08.49`
- A trade you review shows in a "To review" group at the top of Offers: its columns read as the two
  teams' sides, Waiting on shows "You", and Closes shows when the review ends. Selecting it opens
  its panel with both sides, the note, the review's end and Block behind a confirm. The Mail
  review letter's one link opens it (Craig, 10 Nov 2026, #383). `S08.2`
- An Against can be taken back until the 24 hours are up, in case of a typo: the button switches
  to "Take back" (Craig, 10 Nov 2026, #383). `S08.3`
- Nobody sees how a vote stands until the review ends: the blocked or made letter is the result,
  and each voter sees only his own vote (Craig, 10 Nov 2026, #383). `S08.4`
- A trade a manager can still vote on is in his Needs you and on Home, as one waiting on a veto is,
  until he votes or the 24 hours are up (Craig, 30 Dec 2026, on #4561: "Needs you and Home").
  `S08.47`
- League settings' Trades tab lists every trade in review in the league, those its commissioner
  can't review included, each with its end; with none, it says "None in review", with a Trades ›
  link (Craig, 17 Nov 2026, on #2504). `S08.30`
