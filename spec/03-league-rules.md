# 3. League rules

Feature 3 of [SPEC.md](../SPEC.md). Only Craig's answers.

The league's rules are data. A commissioner edits them on **League settings**, the rules that
build the league, starting with the odd team out and the games a gameweek (Craig, 22 Oct 2026).
Players' points by position, on **Player scoring** (once called Scoring), are the site's, not the
league's: the admin changes them by patch, and every manager can read them (`spec/14`, 25 Oct 2026).
What the two screens say alike, they word alike (Craig, 1 Nov 2026: "Word them alike"; #351).
Every manager reads the league's rules on its **Rules** page, read-only, in the league's own menu;
the commissioner edits the same rules on League settings, in the Commissioner section (`S01.10`)
(Craig, 10 Dec 2026, on #2747 and #2865). `S03.12`

On Rules, Draft order is the order alone, with no Up, Down, Draw at random, "I'll pick" ticks or
"Saved": nobody changes it there, and greyed buttons never said why (Craig, 1 Jan 2027: "Yes, build
the six draft fixes and merge it"). The commissioner changes it on League settings. `S03.17`

On Rules, every setting is plain words where League settings has its control, in the words that
control offers: no switch, box, picker or button, for the commissioner too (Craig, 1 Jan 2027:
"Yes, build all six"). `S03.18`

Rules links to the Guide's entry on auto-subs from the Squad tab's limits, and on free agents from
when bids settle on the Waivers tab; the Guide does the explaining (`S23.6`) (Craig, 1 Jan 2027:
"Yes, build all six"). `S03.19`

A league's rules can change many times a season: the most changes a league can hold is set much
higher than 200 (Craig, 1 Nov 2026: "limit much higher"; #894).

Among them:

- Format: head-to-head, or total points. The format is locked once the league's first gameweek
  has begun, and League settings says why: one table with one meaning all season (Craig, 6 Nov
  2026: "Locked once the season starts"; #275). With a scoring start (`spec/04`, After the
  draft), the first gameweek is the first scored one (Craig, 9 Nov 2026: "First scored GW"). `S03.1`
- Play-offs: how many teams, how many legs. `S03.6`
- Table tie-breaks, whose order the commissioner changes (Craig, 9 Nov 2026: "Yes, Up/Down"). `S03.2`
- Every league has all three tie-breaks, Points for, Head-to-head and Points against, in its own
  order, starting in that order. A league saved with fewer keeps its own first and gets the rest
  after them from the next deadline, so a table already played doesn't change (Craig, 15 Nov 2026,
  on #1034). `S03.8`
- A change of the tie-breaks counts from the next deadline, so a table already played doesn't
  change: two teams level on points and points for keep their places until that deadline
  (Craig, 15 Nov 2026, on #1034 and #2279). `S03.9`
- Teams still level after every tie-break go by the reverse of the draft order, in the table and for
  Manager of the Month: the team that drafted last is higher (Craig, 30 Dec 2026, on #4493: "Drafted
  last"). Who bids first among them stays as `S08.18` has it. `S03.16`
- How many head-to-head games each team plays a gameweek: one, or more (`spec/09`), never more
  than the league's maximum of teams gives a team different opponents for; more is refused when
  saved, naming the most, and so is lowering the maximum below what the games need (22 Oct 2026).
- With an odd number of teams, the team left over plays the league's average (`spec/09`); there is
  no bye (Craig, 15 Nov 2026: "Drop the bye"). `S03.4`
- Squad make-up (24 Oct 2026): a minimum squad size, and a maximum the commissioner sets in League
  settings. The maximum starts from a default by the league's size, which Craig keeps and edits ("an
  8 man league would have 16 id say ish"; "we can edit that ourselves"), and is never above 25, a
  Premier League squad ("a prem squad is 25"); more is refused when saved. A minimum per area, and
  nothing else per area: "a squad can be full of whatever you want with a few minimum counts". A
  player who can play two areas fills one minimum, whichever helps the squad. A maximum per club,
  off by default.
- A new league starts with these minimums in a squad: 2 keepers, 4 in defence, 3 in midfield and 2 in
  attack. Its commissioner can change them, and leagues already made keep their own (Craig, 24 Dec
  2026: "Yes build and ship"). `S03.13`
- Carry-over: redraft, keeper (the league sets how many each team keeps; keeping costs nothing)
  or dynasty (the whole squad carries over).
- The deadline: when it falls, as a time before the gameweek's first kickoff, starting at 15
  minutes before: "i have said multiple times we dont use fpls time, its 15 minutes" (Craig,
  9 Nov 2026, on #1196; see [5. Tactics](05-tactics.md)). `S03.3`
- A deadline so early that it has already gone for every gameweek left is refused, saying to try a
  shorter one (Craig, 30 Dec 2026, on #4223). `S03.15`
- Across a clock change, the deadline keeps the same real-time gap before the first kickoff: a
  24-hour deadline before a 14:00 UK kickoff on the Sunday the clocks go back falls at 15:00 UK on
  the Saturday (Craig, 15 Nov 2026, on #2168: "Same gap"). `S03.7`
- Each area's minimum and maximum on the pitch, and the formation presets. `S03.10`
- Every change a commissioner makes to the league's rules counts from the next deadline: a
  gameweek under way finishes on the rules it began with, and League settings says when a change
  starts (Craig, 18 Nov 2026: "Yes, all four"; 10 Dec 2026, on #2911: "from the next deadline").
  `S03.11`
- Double gameweeks: both matches count (the default), or best match. `S03.14`
- Waivers: when they run, set by the league; can be more than once a week, Wednesday and Thursday
  at 18:00 UK time by default. The waiver order: reverse table order (the default), or rotating,
  which never resets (`spec/08`). `S03.5`
- The draft clock (see [4. The draft](04-the-draft.md)).
- Roles (see [5. Tactics](05-tactics.md)); their scoring adjustments are the site's (`spec/14`).
- Trade review: none, a commissioner veto, or a league vote (see [8. Between gameweeks](08-between-gameweeks.md)).
- A trade deadline: off by default, or the gameweek after which no trades are made (`spec/08`).
