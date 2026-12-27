# 15. Admin tools

Feature 15 of [SPEC.md](../SPEC.md). Only Craig's answers: the first `/grill` and
`/grill admin tools` (16 Oct 2026). Two people run things: Craig as the platform **admin**, and
each league's **commissioner**.

**Contents:** [The admin](#the-admin-craig) · [The commissioner](#the-commissioner) · [Joining a league](#joining-a-league) ·
[Assigning players](#assigning-players) · [The mini beta](#the-mini-beta)

## The admin (Craig)

- The admin always has the option to do whatever is needed, rather than being locked out:
  "always give an admin the option to do whatever, better than being locked out, fantrax does
  this well" (Craig, 5 Nov 2026). A rule a grill settles comes with the admin's override unless
  Craig says otherwise.
- Creates each league and names its commissioner (`spec/01`), and keeps an override on every
  league.
- Approves, sets and corrects positions on one admin dashboard (`spec/06`): new signings, support
  strikers, positions worked out from starts, any player; and tunes the position-change thresholds.
  The feeds page below is a tab of it (`/grill positions`, 20 Oct 2026).
- Sets the stat-correction window (`spec/07`).
- Sets the dubious goals lock on the dashboard's Settings tab, beside the stat-correction window:
  how long after full time a match with a dubious goal waits for him before the rules' pick
  stands, 3 hours by default (`S24.22`; Craig, 30 Nov 2026, on #2831). `S15.13`
- Can remove a manager from a league. The team stays, for the commissioner to hand to someone
  new (`spec/09`).
- Owns the site's scoring set and changes it by patch (`spec/14`, 25 Oct 2026).
- Owns each club's colours and shirt pattern on the admin dashboard (`spec/12`), for any club at
  any time, any colour; a file gives every club its first. A club with none waits in the dashboard's queue
  beside clubs to approve, with no email, its shirt and mark white until set (Craig, 31 Oct 2026:
  "soething that we could flag to the admin that a team doenst have a colour, then we can set
  on admin"; the admin owning them leaves room for real shirt packs and away kits later).
- Reads managers' feedback: a Feedback link in the top bar opens one text box, and what is sent
  lands in a list on the admin dashboard, with no email (25 Oct 2026).
- One person sends the admin at most 5 feedback messages a day: a 6th is refused, and the sender
  is told so in plain words. The admin can delete a message, and can mark one read (Craig,
  13 Nov 2026, on #395: "5 a day, delete and read"). `S15.7`
- A feedback message carries the address of the page it was sent from and the time, as well as
  the text (Craig, 10 Dec 2026, on #2880). `S15.16`
- Every half hour the lead reads the feedback it hasn't copied, files each as a GitHub issue
  labelled `feedback` and `lane:craig` for Craig to triage, then marks it copied; the site holds
  the copied mark and the lead's read, and the live site never a GitHub token (Craig, 10 Dec 2026,
  on #2880). `S15.17`
- The issue names who sent it by their team and league names only, never an email: personal
  details stay out of the repository (Craig, 10 Dec 2026, on #2880). `S15.18`
- The Feedback page says what is sent is public: "The admin reads it, and it goes on our public
  bug list under your team's name." (Craig, 24 Dec 2026, on #3200: "Say it's public"). `S15.19`
- A feeds page: when Sportmonks' data last arrived, and whether scoring is behind. Sportmonks
  replaces FPL's and the Premier League's feeds (Craig, 9 Nov 2026, on #1196: "stop with fpl and
  prem, thats not scalable"). A feed that stops silently is the failure to catch. A feed or sync
  that fails also emails the admin, at most once a day for each feed (24 Oct 2026). The page also
  shows a stat correction that arrives after a match's points have locked
  ([7](07-scoring.md#match-stats)). `S15.2`
- A match's score problems show on the feeds page and are emailed to the admin, as well as on its
  run row: "a and b" (Craig, 7 Nov 2026, on #904). `S15.1`
- A match's score problem shows as its feed's row failing, the problem its last error, as a live
  tick's failed match does; a match the feed marks abandoned is no problem (Craig, 13 Nov 2026,
  on #904). `S15.5`
- A score problem's email is that feed's failure, under its limit of one a day: the same match
  failing every sync for a day sends one email (Craig, 13 Nov 2026, on #904). `S15.6`
- A goal Sportmonks sends without its score yet, as while VAR checks it, emails the admin only once
  it has gone 5 minutes without one; until then the match's players' points stay as last read, and
  any other failure emails at once (Craig, 27 Dec 2026: "Yes, build it"). `S15.23`
- A feed with no data for longer than its expected gap is Late, and emails the admin as a failing
  one does. The admin sets each feed's expected gap on Settings: "Late, limits I set" (Craig,
  30 Nov 2026). `S15.10`
- A feed's expected gap is at least 1 minute: 0 is refused with a plain line on the field, and
  nothing is saved (Craig, 2 Dec 2026, on #2872). `S15.14`
- A stat correction after the lock stays on the feeds page for 7 days: "7 days" (Craig, 30 Nov
  2026). `S15.11`
- The feeds page only shows: a feed retries on its own schedule, with no button to run it: "No,
  view only" (Craig, 30 Nov 2026). `S15.12`
- One league whose rules are broken never stops the football feed for the other leagues: it is
  skipped, named in the log and emailed to the admin, and the others carry on (Craig, 1 Nov 2026:
  "no", to whether one league's broken rules should stop the feed for every league; #896).
- A league job that fails emails the admin, naming the league: waiver runs, trade closes, the live
  tick and gameweek scoring, the auto team at a deadline, the draft's own jobs and the
  undrafted-waivers job (Craig, 24 Dec 2026, on #3577: "All three"), anything that changes a real
  league's saved data or points.
  Housekeeping (positions syncs, pruning logs, waking the lead) stays in the run logs only. At most
  once a day per job, as feeds do: the first failure emails at once, repeats that day go only to
  the run logs, under the feed email's daily email limit (Craig, 10 Dec 2026, on #2874). `S15.15`
- His actions are logged where only he sees them. One files a Mail letter in a league when it
  changes a score, a squad or who runs a team there; a position correction doesn't, since managers
  already get its warning (`spec/06`). (Craig left this to Claude.)

## The commissioner

- Everything the other features give the commissioner: the league's rules (`spec/03`; the scoring is
  the site's, `spec/14`), the draft's schedule and controls (`spec/04`), trade vetoes where the
  league uses them (`spec/08`), the head-to-head fixtures, handing a team on and the auto team
  (`spec/09`), one-way letters (`spec/16`) and overriding a past score (`spec/14`).
- Can remove a manager from the league, as the admin can ([13](13-setting-up-a-league.md#leaving)).
- One commissioner per league, and at most one co-commissioner with every commissioner power
  except naming or removing either and deleting the league (`/grill setting up a league`,
  20 Oct 2026, which replaced "no co-commissioners"; see [13](13-setting-up-a-league.md)).
- Every commissioner action files a Mail letter to the whole league: nothing changes quietly.
  Refusing a join request files none ([13](13-setting-up-a-league.md#joining)).

## Joining a league

How invites, the invite link and join requests work in detail is in
[13. Setting up a league](13-setting-up-a-league.md#joining).

- The commissioner enters a manager's email address and the app sends a sign-in link; or the
  commissioner shares the league's one invite link (say, in the group chat). Opening the link only
  asks to join: the commissioner approves each request and picks which team the person gets, a
  vacated one included. A leaked link lets no one in. One manager runs one team.

## Assigning players

- The commissioner and the admin can both put any player on any team, one at a time (search, pick
  a team), move a player between teams, and release one. `S15.20`
- A player the commissioner releases goes on waivers for 24 hours, the same as a manager's drop,
  never straight to free agency: "Waivers for 24 hours" (Craig, 24 Dec 2026, on #3705). `S15.21`
- The league's squad limits warn but don't block. `S15.8`
- Except the platform's own ceiling: no squad ever holds more than 25, whatever the league's
  limits, so an assignment, a trade, a waiver claim or a free agent pickup that would make a 26th
  is refused: "squad should have an absolute hard max of 25 on our end" (Craig, 15 Nov 2026, on
  #2298). `S15.9`
- A squad holding a player the football data no longer has: a notice says the data is broken, and
  his row stays, as an error message (Craig, 31 Oct 2026, #323: "b but dont hide the row, mabe an
  error message. easier to spot/debug"). A player who has left his fantasy league's competition is
  not broken data: he stays on his manager's team, scoring nothing and shown as "left", until his
  manager drops him (Craig, 9 Nov 2026, on #1196). `S15.3`
- A squad player who drops out of the football data altogether shows a mark on the squad, and the
  league's history records it once: "A mark and a history line" (Craig, 24 Dec 2026, on #3680).
  The line shows on the league's News and on his team's Transactions, with no Mail letter: "Yes,
  News and Transactions". Once per team and player, his return writing nothing. It is spotted at
  the end of the football sync, and names him as a squad move last did, else by number. He stays
  on the team, scoring nothing, until his manager drops him. `S15.22`

## The mini beta

- Needed by then: creating a league and naming its commissioner, inviting managers, assigning
  players, editing the scoring set, overriding a score, approving and correcting positions, and the feeds page.
  The rest (draft controls, trade veto, fixture editing, handing a team on, the auto team) by
  August. Since built: draft controls (#1101), the trade veto (#383) and the auto team (#1207).
  `S15.4`
