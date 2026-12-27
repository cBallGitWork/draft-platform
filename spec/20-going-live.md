# 20. Going live

Feature 20 of [SPEC.md](../SPEC.md). Only Craig's answers, from `/grill #203 deploy path`
(28 Oct 2026). How the site gets from a merge to the managers.

**Contents:** [The live site](#the-live-site) · [Setting it up](#setting-it-up) ·
[Every release](#every-release) · [Rolling back](#rolling-back) · [Timed jobs](#timed-jobs) ·
[The first live-data check](#the-first-live-data-check) · [Moving to Sportmonks](#moving-to-sportmonks) ·
[Test mode and the nightly run](#test-mode-and-the-nightly-run)

## The live site

- A live database of its own, beside the development one, in the same Convex project.
- It starts empty: the football sync fills in players and fixtures, and the league is made fresh.
  Nothing is copied from development, which holds test leagues.
- The domain is `fantasydraftmanager.net`, bought through Vercel. It is the site's address and
  the sign-in emails' sender, `signin@fantasydraftmanager.net`. Without a domain, sign-in
  links reach only the Resend account's own inbox.
- Craig is the admin on the live site.
- A staging site sits before the live one, on the development database: no new Convex
  deployment, so while Convex has the deployments switched off, staging is dark too (Craig,
  16 Nov 2026, "Dev backend"). A change is done once it is seen working on staging. `S20.19`
- A test run may start its own throwaway Convex server inside the job. It is not a staging site:
  no address, timed jobs off, deleted when the job ends (Craig, 15 Nov 2026, #2288). `S20.17`

## Setting it up

- Craig's part: log in to Convex, Vercel and Resend once, pay for the domain, and make the deploy
  key on the Convex website.
- Everything else is one setup command, safe to run again, that Claude runs: it creates the live
  database, sets the five sign-in settings, puts the deploy key in Vercel, connects the domain,
  verifies it with Resend and runs the player-positions sync once.
- No secret is ever printed, to Craig or to Claude.

## Every release

- Each merge to `main` puts the site and the server code on staging together, with
  `npx convex deploy --cmd 'npm run build'` (Craig, 22 Oct 2026; staging, 16 Nov 2026). Merges
  already wait for green checks. `S20.21`
- The live site is moved up from staging once a day, at 07:00 UK time, only when staging's checks
  pass and never while a Premier League match is on; a day it can't, it waits for the next
  (Craig, 16 Nov 2026: "Gate before live", "Once a day"; #1347's release gate). A match is on from
  its kickoff to its full time; a day blocked all day waits for the next clear window (Craig,
  17 Nov 2026, #2467). The lead starts the morning's move-up, and tries again that morning only when
  something changed since the last try: a merge on `main`, or staging rebuilt (Craig, 10 Dec 2026,
  #2956). When live hasn't moved in 2 days, whatever the reason, the run goes red and Craig is
  emailed. `S20.20`
- Nor does it move up on a day when any league's draft is scheduled or still running, or on the
  day of any league's first deadline. It waits quietly for the next morning's move-up, as on a
  match day, and the Today board says why it held (Craig, 10 Dec 2026, #2877). `S20.33`
- After each release, an automatic check opens the live site and signs in. If it fails, the run
  goes red and GitHub emails Craig. It goes red too when the hour's sign-in link limit stops it
  (Craig, 1 Nov 2026: "sure"; #908). It runs after the daily move-up to live, not after a merge
  to staging (Craig, 17 Nov 2026, #2467). `S20.18`
- A release within the hour of the last check skips it, saying so, so a run of releases doesn't
  go red on the link limit alone (Craig, 12 Nov 2026: "Yes, write it in"; #1722). `S20.7`
- Signed in, the check also opens a league's table and a matchup, so a broken main screen turns
  it red (Craig, 1 Dec 2026, #2876). `S20.22`
- No preview sites for unmerged changes, for now.

## Rolling back

- A release is undone by reverting its merge.
- Saved data changes shape only in safe steps: widen, fill in, then narrow (Craig, 22 Oct 2026).
- A backup is taken before any release that could strand saved data, because reverting code
  doesn't bring back changed data. Whether it is taken automatically or the release stops for
  one is Claude's call (Craig, 28 Oct 2026). Only a change that could strand saved data takes
  one: a field or table removed, or a type narrowed; a release that only adds fields skips it
  (Craig, 13 Nov 2026, #1996). It is taken on the daily move-up to live, not on a merge to
  staging (Craig, 17 Nov 2026, #2467). `S20.9`

## Timed jobs

These run on the live site. On development the feeds, waiver runs and trade offers are off, so
they spend none of the free plan's database reads (Craig, 13 Nov 2026, #1997). `S20.8`
Sportmonks' every-minute live read is off there too, so staging spends none of the plan the live
site shares; staging's test mode moves matches on with fake data instead (Craig, 2 Dec 2026,
#1347, #2887). `S20.23`

- the football sync, every six hours;
- live stats, every minute;
- late stats, every 10 minutes (`spec/07`);
- waiver runs, at each league's run times (`spec/08`; #1346). `S20.1`
- trade offers, each open one closed at the next deadline (`spec/08`; #1346). `S20.2`
- the positions sync, daily at 06:00 UK time, with the same late warning and failure email as
  the others (`spec/06`; Craig, 5 Nov 2026, #1194);
- clearing old run logs, daily.

## The first live-data check

Before anything else is built on live data, one real gameweek is followed on the live site (Craig,
14 Nov 2026, `/grill #2108`: "We need to test the basics of live data first... it's pre-alpha at
best").

- It runs on the live site, on the feeds it reads today (FPL and the Premier League), in the
  28-29 Nov round: after the international break, and not 21 Nov, when Craig is away. `S20.10`
- It checks the basics: the football sync fills the season's players, clubs and fixtures; the
  gameweek's deadline locks every lineup; live points tick on the matchup screen while matches
  play; full-time and late stats store the gameweek's final scores. `S20.11`
- It plays on a test league of two teams, Craig's and the after-release check's test account. A
  script makes the league, runs its draft with auto-pick for both and sets each lineup with auto
  team, once, before that round's deadline. The league is deleted once the check passes. `S20.12`
- It passes when every player in the league's squads has, for each of his matches, the stats FPL
  itself gives for that match (minutes, goals, assists, clean sheets, cards and the rest), and his
  points follow the league's scoring. `S20.13`
- A clean sheet shows live, as provisional, once a man reaches 60 minutes with nothing let in
  while he is on, and is taken away if his side then concedes while he is still on (Craig,
  9 Dec 2026, #2960: "yes. A clean sheet shows live (provisional) once a man reaches 60 minutes
  with nothing let in, taken away if his side then concedes"). `S20.32`
- A session follows the feeds page and the run logs while matches play. Craig looks at the matchup
  screen at least once live and once after full time. `S20.14`
- Every fault found is its own bug issue, and the check passes only when a whole gameweek ends
  with none open against it. `S20.15`
- Later: the match page and the commentary. `S20.16`

## Moving to Sportmonks

Sportmonks replaces FPL's and the Premier League's feeds (Craig, 9 Nov 2026, on #1196: "stop with
fpl and prem, thats not scalable").

- The 14-day paid trial starts only after #1391 has read a live Scottish match, on a Friday after
  the international break, so two weekends fall inside it. `S20.3`
- During the trial, the Premier League runs on Sportmonks beside FPL for one gameweek, with every
  player's points compared, before the switch. Replaced by `S20.39`. `S20.4 withdrawn`
- The FPL and Premier League code is removed only after that comparison and the switch.
  Replaced by `S20.39`. `S20.5 withdrawn`
- The terms check (#79) checks that Sportmonks' licence allows a public fantasy game, in place of
  FPL's and the Premier League's terms. `S20.6`
- Players are keyed on Sportmonks' player id (Craig, 9 Nov 2026, on #1196: "Player key:
  **Sportmonks' player id**"; 12 Nov 2026, on #1423: "one player list keyed on Sportmonks' id").
  No FPL code is kept, not even as a note on the player (`S20.39`). Sportmonks "replaces
  everything" FPL gives, clubs and fixtures as well (9 Nov 2026, on #1196), so clubs and matches
  are on Sportmonks' ids too. `S20.34`
- A new signing no link places is "Hidden until linked": he stays off the site until the admin
  links him. The switch is "Wait for every link": it lists every unlinked player still in saved
  league data and doesn't finish until each is linked (Craig, 12 Nov 2026, on #1423). Replaced by
  `S20.39`. `S20.35 withdrawn`
- A saved player no Premier League squad holds is looked up: Sportmonks' player search by his
  name, confirmed by his date of birth, at whatever club he is at now (Craig, 11 Dec 2026, on
  #3426: "Look them up"). Replaced by `S20.39`. `S20.36 withdrawn`
- For players, in place of "Wait for every link": the switch goes ahead without a saved
  player the lookup still can't place. He stays on the admin's unlinked list, his saved
  rows keep his name and show him as "left", he scores nothing, and nothing reads or keeps his FPL
  code (Craig, 11 Dec 2026, on #3426: "Look them up", and "stop worrying about fpl codes, for the
  love of god we cant rely on fpl code, we dont need it now"). Replaced by `S20.39`.
  `S20.37 withdrawn`
- Clubs and matches the same: neither switch waits on an FPL code. A club or match no link places
  stays on the admin's unlinked list, and the switch goes ahead without it, keeping none of its
  FPL code (Craig, 11 Dec 2026, on #3426: "Clubs and matches the same: none waits on an FPL
  code"). Replaced by `S20.39`. `S20.38 withdrawn`
- Start fresh: back up, empty every table that holds a player, club or match, and reload players,
  clubs, fixtures and this season's stats from Sportmonks, keyed on its ids from the start, with no
  FPL code kept (Craig, 12 Dec 2026: "why cant we start from scratch with assigning players with
  sportsmonks", then "Start fresh"). This replaces the comparison with FPL, the link to FPL's codes
  and the switch onto Sportmonks' ids, the answers marked withdrawn above. `S20.39`
- Past seasons are reloaded from Sportmonks the same way (Craig, 12 Dec 2026: "Reload from
  Sportmonks"). `S20.40`
- A player named in a Premier League line-up whom Sportmonks has in no squad, an academy lad on the
  bench say, is added to his club from the line-up, so he shows by name and can be signed like anyone
  else, and he stays until the season ends (Craig, 26 Dec 2026: "Yes, fix it"). `S20.52`
- Past seasons go back to 2024/25: Sportmonks sends nothing before it on our plan, so 2021/22 to
  2023/24 are left out: "ok" (Craig, 23 Dec 2026). `S20.45`
- The live site's test leagues are deleted in the fresh start (Craig, 12 Dec 2026: "Delete
  them"). `S20.41`
- A player's season totals and season points are kept per competition (Craig, 12 Dec 2026: "Per
  competition"). `S20.42`
- The keys are named for what they are: a player id, club id and fixture id, never a "code"
  (Craig, 12 Dec 2026: "Rename to id"). `S20.43`
- The data change comes first, and splitting the code's folders by job comes straight after
  (Craig, 12 Dec 2026: "Data first, folders after"). `S20.44`

## Test mode and the nightly run

From `/grill test mode` (Craig, 9 Dec 2026, #2873). For Craig's own testing on staging, and for
catching regressions every night.

- Staging has a test mode, never the live site: its test-only functions run on the development
  database as well as a test run's throwaway server (S20.17), and a release still refuses a live
  deployment carrying them. `S20.24`
- Only site admins see test mode's debug panel; a test manager sees the normal site. `S20.25`
- The panel can set a gameweek's deadline to any time; move time on to the next deadline, the next
  waiver run or full time; play a whole gameweek in one click from last season's recorded matches;
  and reset a league to before its draft. `S20.26`
- The admin seeds a test league on staging with one button: 8 teams, seven bots and his own, with
  him as commissioner (Craig, 23 Dec 2026: "maybe set the default to an 8 man league with 5 man
  benches"; it was 10). Bots draft from the rankings, picking at once, and each is on the auto team,
  so it has a lineup every week; they make no trades or claims (Craig, 23 Dec 2026: "Yes, build and
  merge"). `S20.27`
- On staging, an admin signs in as a bot of a seeded league by picking him from a list, with no
  email. The sign-in works once and for a minute, and never for anyone but a seeded bot (Craig,
  23 Dec 2026, on #3088). `S20.28`
- The admin signs in to staging as himself with one command, which opens Chrome already signed in:
  no email, no password, and only from a computer with the project set up. The live site has no such
  way in (Craig, 23 Dec 2026: "not having a proper stage sign in is dumb it needs to be quick", then
  "One command"). `S20.51`
- In a test league's draft the next clock starts at once after a bot's pick, so the draft only
  waits on the admin (Craig, 23 Dec 2026, on #3087). `S20.49`
- Every night a run drafts a league of bots and plays a whole season, sped up, from recorded
  matches. It runs on a test run's throwaway server, never staging, so it spends none of
  staging's plan, in a throwaway league of its own, never Craig's test league. A red run files an
  issue; it never blocks a merge. `S20.29`
- Play a gameweek takes the next gameweek, in every league on staging, from before its deadline
  through live scores, full time, auto-subs, the final table and each league's next waiver run, in
  one press (Craig, 23 Dec 2026, on #3075). `S20.50`
- Each player scores exactly what he did in the same gameweek last season, whoever his club plays.
  One the recording lacks didn't play. A match's score is its players' goals added up (Craig,
  23 Dec 2026, on #3075). `S20.46`
- The real feed never changes a match played or ended in test mode, and the panel says a gameweek
  was played from a recording (Craig, 23 Dec 2026, on #3075 and #3084). `S20.47`
- Full time ends every match of the gameweek whose deadline has passed, kicked off or not, across
  all of staging: 0-0 with no new stats, a match keeping any it has (Craig, 23 Dec 2026, on #3084).
  `S20.48`
- The first project hunters are the draft's: one that picks with a second left, one that never
  turns up, a commissioner who pauses, reorders and undoes, and a manager stacking one club.
  `S20.30`
- Later: bots that trade and claim; hunters who play like FPL managers (the tinkerer, the
  set-and-forget, the waiver shark, the stats nerd); a breaker on real accounts. `S20.31`
