# 24. Assists and dubious goals

Feature 24 of [SPEC.md](../SPEC.md). Only Craig's answers: `/grill` on the assist rules and the
dubious goals panel, three rounds (28 Nov 2026), after the rules were settled on match clips the
same day.

**Contents:** [The rules](#the-rules) · [Premier League goals and FPL](#premier-league-goals-and-fpl) ·
[Dubious goals](#dubious-goals) · [What managers see](#what-managers-see) · [The panel](#the-panel) ·
[The lock](#the-lock) · [When](#when)

## The rules

- One set of assist rules for the whole site, the same in every league and competition (Craig,
  28 Nov 2026). `S24.1`
- The official assist always stands when Sportmonks gives one, and these rules fill only a goal it
  leaves blank: "we've got official basic assists, thats fine, i mean for the rest" (Craig, 28 Nov
  2026). `S24.2`
- The last pass from a team-mate gets the assist. `S24.3`
- A team-mate's shot saved, blocked or off the woodwork, then scored on the rebound: the shooter
  gets it. A blocked shot counts even if it brushes defenders: "I'd give Schade that one it hit the
  def twice briefly" (Craig, 28 Nov 2026). `S24.4`
- A penalty won: the fouled player gets it. `S24.5`
- A handball penalty: the player whose shot hit the hand gets it. `S24.6`
- A penalty where the commentary names neither, but the VAR check that gave it names a player of the
  side given it: he gets it, unless he took it himself: "yes" (Craig, 23 Dec 2026, to "For some
  penalties, only the VAR line names a player. Should he get the assist?"). It stays a dubious goal
  (`S24.14`). `S24.31`
- A deflection off an opponent keeps the passer's assist only if it is small; a real clearance
  breaks it: "Only if small" (Craig, 28 Nov 2026). `S24.7`
- The scorer's own shot or header saved or blocked, then his rebound: whoever set up that first
  chance gets it: "Crosser gets it" (Craig, 28 Nov 2026), and George for Barry, Everton v Coventry,
  gameweek 10: "it's our game". `S24.8`
- A long ball flicked on by an opponent to the scorer: no assist (Craig, 28 Nov 2026, on
  Füllkrug's 90+2', Bremen v Gladbach). `S24.9`
- A player who wins a penalty and takes it himself gets no assist. `S24.10`
- A team-mate's cross or shot turned in as an own goal: that player gets it. `S24.11`
- A free kick scored directly: the player fouled for it gets it: "Fouled player gets it" (Craig,
  29 Nov 2026, on Nisbet's 12' for Aberdeen at Kilmarnock). `S24.25`

## Premier League goals and FPL

- For a Premier League goal Sportmonks leaves blank, FPL's assist counts: "we can use fpl for all
  assists" (Craig, 30 Nov 2026). The site still runs its own rules on the goal. Replaced by
  `S24.30`. `S24.27 withdrawn`
- Where the rules pick a different player from FPL's, or settle it as no assist, the rules' pick
  counts and the goal goes on the dubious goals panel, as George for Barry would (`S24.8`): "that
  george example is a good one" (Craig, 30 Nov 2026). Where the rules have no pick, FPL's stands
  and the goal skips the panel. Replaced by `S24.30`. `S24.28 withdrawn`
- For a Premier League goal Sportmonks names no assist for, the site's own rules decide, as in any
  other competition, and one they can't settle goes on the dubious goals panel: "Our own rules
  decide" (Craig, 22 Dec 2026). `S24.30`

## Dubious goals

- A dubious goal is a goal with no official assist that the rules can't settle on their own. `S24.12`
- These skip the panel, settled by the rules alone: "unless its the pen thing or obvious no
  assist" (Craig, 28 Nov 2026):
  - Penalties, when the commentary names the fouled player or the player whose shot hit the hand,
    or the taker won it himself.
  - Free kicks scored directly, when the commentary names the fouled player (Craig, 30 Nov 2026).
  - Obvious no-assist goals, when the commentary shows an opponent's mistake (a bad pass, a slip)
    or the scorer winning the ball himself. `S24.13`
- Every other goal with no official assist goes on the dubious goals panel: "yes to make sure"
  (Craig, 28 Nov 2026). `S24.14`
- The rules' pick counts at once; the admin confirms or changes it. `S24.15`
- The site admin settles each dubious goal, once for every league: "yes admin" (Craig, 28 Nov
  2026). `S24.16`
- A commissioner can still override the points in his own league (`S14.2` to `S14.6`): "comishes
  can override points annyways if they feel strongly about it eh" (Craig, 28 Nov 2026). `S24.17`

## What managers see

- "Assist under review" on the goal until it is settled, then the assister, or "no assist", with a
  one-line reason. `S24.18`

## The panel

- It shows the admin, for each dubious goal:
  - Sportmonks' commentary lines around the goal;
  - the rules' pick and why it was made;
  - the scoring side's players to pick from, plus "no assist";
  - each competition's reading list, by name only, as the Premier League and others don't allow
    deep links. `S24.19`
- The highlights video in the reading list is a link: a YouTube search for the match on that
  channel, so it finds the video once it is up. The written sources stay names. Each goal shows
  the scorer's club: "Link potential videos. State which team the player plays for" (Craig,
  10 Dec 2026). Each player shows his real club number, from the team sheet: "And put squad
  numbers in too" (Craig, 10 Dec 2026). `S24.29`
- It gets its picture through `/design`, approved by Craig, before it is built. `S24.20`
- The admin sees a count of dubious goals next to the panel in the admin menu, like Mail's count,
  and no email. `S24.21`

## The lock

- A match with a dubious goal locks when the admin settles its last one, or 3 hours after full
  time, whichever comes first; then the rules' pick stands. Every other match keeps the one-hour
  lock (`S07.2`). Craig turned down 48 hours: "48 hours is far too long" (28 Nov 2026). The 3 hours
  is an admin setting, on Settings beside the one-hour window (Craig, 30 Nov 2026). `S24.22`
- Once the match locks, the panel closes for its goals, and any later change goes through the
  point override, the admin's or the commissioner's (`S14.2` to `S14.6`). `S24.23`

## When

- The rules, the panel and the "under review" mark come in the first release (Craig, 28 Nov
  2026). `S24.24`
- They wait for league points to read Sportmonks. Until then a Premier League match takes FPL's
  assists and keeps FPL's one-hour lock (`S07.2`), even with a dubious goal waiting in
  Sportmonks' read of it (Craig, 29 Nov 2026). `S24.26`
