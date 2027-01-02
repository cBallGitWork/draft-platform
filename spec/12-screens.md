# 12. Screens

Feature 12 of [SPEC.md](../SPEC.md). Only Craig's answers, from `/grill screens` (16 Oct 2026).
The look's exact values are in [docs/design/plate.md](../docs/design/plate.md).

**Contents:** [The frame](#the-frame) · [The overhaul](#the-overhaul) · [The look: Plate](#the-look-plate) · [Club colours](#club-colours) ·
[Fixture difficulty](#fixture-difficulty) · [Data in mock-ups](#data-in-mock-ups) · [Times](#times)

## The frame

- Desk designed first; the phone is a second design of the same data.
- Dark only.
- Navigation follows modern design standards: a top menu of one row, and a page's own tabs in its
  title bar; League settings' own second set sits under it (Craig, 1 Jan 2027, on the drawing of
  every page before and after: "Yes, build the fewer rows and merge it"). `S12.47`
- Each page keeps the bars above its football to as few as it can: a title, its tabs, the scoring
  notice and the season or gameweek share one bar, filters share one row, and a panel whose title
  only says what the page or tab already does has no title bar (Craig, 1 Jan 2027, on the same
  drawing: "Yes, build the fewer rows and merge it"). On a phone the bars wrap. `S12.83`
- The site's wording is plain, not jokey banter: a feature is named for what it does, never a
  joke name like "Fergie time" (22 Oct 2026).
- A screen that can't load its data says so in the alert strip, in plain words for a manager,
  never the server's, with a way to try again (24 Oct 2026).
- A release goes out while a manager has a tab open, and the tab's code can't work with the new
  server: she sees a bar, "A new version is out. Reload". A save that fails because of it shows
  the same bar, and nothing she typed is saved wrongly (Craig, 14 Nov 2026, #2203). `S12.13`
- Every screen meets the whole of WCAG 2.1 AA, not only the plate's contrast and link rules
  (Craig, 15 Nov 2026, #2176: "Full WCAG 2.1 AA"). `S12.14`
- A Feedback link in the top bar sends the admin a message (`spec/15`, 25 Oct 2026).
- A signed-in manager lands on **My team**. Mail shows an unread count in the menu. `S12.53`
- **Continue**, the top bar's button, takes the manager to the next thing that needs him: an
  unread letter, a lineup before the deadline, a trade offer, or "nothing to do". "Well the line
  up is so you can adjust it": from 24 hours before each gameweek's deadline until the deadline,
  Continue takes him to his Tactics tab, whether or not anything is wrong with his lineup, until
  he opens Tactics that gameweek. A manager with no team in the league has no lineup step (Craig,
  1 Nov 2026).
- Continue walks the same list as Mail's Needs you (`spec/16`), then unread letters, then "nothing
  to do": one to-do list (Craig, 18 Nov 2026: "Yes, all four"). While he is on the clock in a draft,
  his pick goes ahead of all of it (`S12.67`). `S12.21`
- While a manager is on the clock in the draft, the top bar's button says "Make your pick" on every
  page, ahead of anything else, and opens the draft room (Craig, 29 Dec 2026: "Yes, build them", to
  "When you're on the clock, should the top button on every page say 'Make your pick'?"). `S12.67`
- Logged out, in the closed beta: a sign-in page only (the name, "invite only", an email box for
  the sign-in link). No league is visible without signing in.
- Table stays in the top menu, though League home shows the table too (Craig, 1 Nov 2026: "yes
  to all").
- The commissioner and co-commissioner see a to-do list on Home that no one else sees. It lists
  only what needs them now, each line opening where it's done: join requests waiting (a count),
  teams with no lineup yet (a number only, never whose: neither sees a lineup before the deadline,
  `spec/10`), the draft order not set before the draft, trades waiting their veto, and a team with
  no manager (Craig, 16 Nov 2026, #2267). The one exception is the no-lineup line: it is plain and
  opens nothing, as the approved commissioner picture draws it
  (`docs/design/approved/home/1440-commissioner.png`; Craig, 18 Nov 2026: "Approve all four").
  `S12.17`
- The commissioner's screens move off Your leagues' rows into a **Commissioner** item in the top
  menu, shown only to the commissioner and co-commissioner, with the tabs Gameweeks | Invites |
  Squads | Settings; deleting the league is under Settings, for the commissioner alone
  (`spec/13`, Who runs it; Craig, 16 Nov 2026, #2267). `S12.18`
- Player scoring becomes a Scoring tab on the Table page, for every manager (Craig, 16 Nov 2026,
  #2267). `S12.19`
- The league's Rules page has a Scoring tab too, the same panels as the Table page's: three of eight
  playtesters looked for the scoring there first (Craig, 31 Dec 2026: "Yes, save and build"). `S12.77`
- Tapping a team's name on Table or Matchup opens that team's page (`S12.35`) (Craig, 29 Dec 2026:
  "Yes, build them", to "Should tapping a team's name on Table or Matchup open that team?").
  `S12.68`
- The screens: sign in, your leagues, league home, my team (squad and tactics pitch), matchup (live
  head-to-head; live matchday is folded in here), match (one real match, live: `spec/10`), table and
  fixtures (the draft league's), Premier League (`spec/18`), Scouting (`spec/19`: the players list,
  free agents, waivers, stats), player card, trades, draft room (with the queue before it), Mail,
  Commissioner (Gameweeks, Invites, Squads, Settings), admin (Craig). `S12.20`
- Five things not built yet are hidden, not shown as empty boxes, each until its feature is built:
  the Cup tab on Table (its old address opens the League tab), the news notes and the club captain
  hint on the player card (whether he is out or doubtful, and why, stays), "Last 5 in role" on
  Tactics, and Play-off teams and Play-off legs in League settings. Nothing leaves a gap where it
  was, and every other placeholder stays (Craig, 27 Dec 2026, on the drift check: "Yes, hide them
  all", #4077). `S12.64`

## The overhaul

Craig, 1 Jan 2027: "this is more ui overhaul rather than reskin". His answers from `/grill the UI
overhaul`, the same day. They say what the pages become. Until a page is drawn, approved and built
this way, what the rest of this file says of it stands, and so does its approved picture.

His brief, in his words: "premium product", "not a focus on banter", "sports like, CM inspirations",
"has magic/charm on a match day (fantrax terrible at this)", "does the things expected from fantasy
football", "mobile and pc", "not info overload but helps player struggling", "and remember its a
game". Every layout and look is judged against these eight.

### The shape

- The menu has six places: Home, My team, Matchup, Signings, League, Football. Nothing a manager can
  do today is lost; it is grouped (Craig: "yes", and "yes" to the six names). It replaces the menu
  of `S12.20` and "Table stays in the top menu". `S12.89`
- A signed-in manager lands on Home (Craig: "yes"). It replaces `S12.53`. `S12.90`
- Home stays one page through the week, and what leads it changes: his team and the clock before
  the deadline, the scores on a match day, his result afterwards (Craig: "yes"). `S12.91`
- Once the gameweek's games are done, Home leads with his result: the score, who won it for him and
  where it leaves him in the table, with the full story one tap away. A defeat gets the same care
  (Craig: "ok"). `S12.92`
- Matchup is the page for a match day: his game is the story, and the league's other scores run in
  a strip along the top (Craig: "yes"). It replaces his 8 Nov 2026 answer of no strip of the
  league's other games. `S12.93`
- Signings holds finding a player, bids and trades in one place, so My team is only his team
  (Craig: "yes"). `S12.94`
- League holds the table, every matchup, leaders, the draft report, and the rules and scoring. The
  scoring is shown in that one place (Craig: "yes"). It replaces `S12.19` and `S12.77`. `S12.95`
- Football keeps its own place: the real fixtures, table, match and club pages (Craig: "yes").
  `S12.96`
- Mail stays a page but leaves the menu: a count on the right opens it, and a manager answers an
  offer inside its letter (Craig: "yes"). `S12.97`
- Tapping a player opens the same quick look on every page, with his full page one tap further
  (Craig: "yes"). `S12.98`
- The draft room keeps the layout approved on 29 Dec 2026, with Fireteam's feedback on the draft
  taken in, the new look and a phone picture (Craig: "layout and feedback from fireteam"). `S12.99`

### How it behaves

- A page shows the few things a manager would act on, with every stat one tap behind, the same for
  every manager (Craig: "yes"). `S12.100`
- When something is wrong with his team, the site says so in one line with one button that fixes
  it: "Saka's out. Foden can play there." It never tells him how to play: no advice on shape or
  roles (Craig: "yes"). `S12.101`
- The assistant manager is the voice of those lines, as the chief scout is for finding players
  (Craig: "yes, assistant manager? (like we have a chief scout for finding players)"). He has no
  page of his own. `S12.102`
- In Away mode the assistant manager is who picks the side, and he says what he did: "I started
  Foden for Saka, who's out." How the side is picked doesn't change (Craig: "or when team is on
  auto mode", then "yes"). `S12.103`

### How it is drawn

- The phone and the computer are drawn together, from the first layout (Craig: "mobile and pc").
  It replaces "Desk designed first" and "focus on desktop for now, mobile can wait" (1 Nov 2026).
  `S12.104`
- Layouts are drawn in grey first, then the look (Craig: "yes"). `S12.105`
- The order: the menu, Matchup, Home with the result, then one long table page. Tactics is drawn
  last, after roles and tactics have had their rethink (Craig: "yes" to both). `S12.106`
- The look gets a fresh round: three or four looks that are nothing alike, each on one whole page,
  and Craig picks. One is a TV presentation, and today's look may be another (Craig: "yes (and
  other stuff like a sky sports/tv like presentation)"). `S12.107`

## The look: Plate

Chosen after three rounds of mock-ups and a designer's review: Championship Manager 99/00 as a
homage, simple, in CM's blue, with a top menu. The canvas with every round is
<https://claude.ai/artifact/Qz9zn3FrMHgPB189UtbjoB>; "R3·1 · Plate, chosen" is the one.

- **League home** is the league's hub, designed by us: managers don't rearrange it (25 Oct 2026).
  Ideas and research: [League home: ideas](https://claude.ai/artifact/J63VHnGNV2fqrSXTm7EDki). By
  the mini beta it holds:
  - the glance: this gameweek's head-to-heads, the table (all of it up to 10 teams; beyond that
    the top five and the manager's row) and each team's form;
  - matchday mode: from 3 hours before each matchday's first kickoff to 2 hours after its last
    final whistle (hours the site can tune), the home turns live, with every head-to-head moving
    and a Vidiprinter of the goals, cards and subs that move one of the league's head-to-heads
    (the matchup vidiprinter's lines from `spec/10`, league-wide, so no auto-sub lines);
  - the league's last five claims, drops and trades;
  - a weekly recap, written by AI from facts only once every match of the gameweek is final: top
    performers, letdowns and points left on the bench; Mail says when it is up (`spec/16`);
  - the commissioner's latest letter, pinned until a newer one;
  - not Team of the Week: "ditch team of the week" (Craig, 1 Nov 2026).

  League home's approved picture is in `docs/design/approved/home/` (Craig, 1 Nov 2026: "yes to
  all").
  - Craig, 13 Nov 2026, on #1976, "yes to all five" of Claude's recommendations, wiring the
    panels the picture draws:
    - Flagged means any player with a mark from `spec/05` (S05.57, S05.59, S05.60): his chip, and
      Sportmonks' reason when it sends one ("Hamstring"), in place of FPL's news note (Craig,
      18 Nov 2026: "Mark + Sportmonks reason"). Your squad news lists the whole squad's, by name
      ("sorry whole squad"). Tactics has no Lineup check: a starter's doubt or ban is the chip
      after his name, its words on hover and in the player panel (Craig, 2 Dec 2026, redrawing
      Tactics). `S12.8`
      - A man who can play but whose club has no match in the gameweek still to play is listed
        too, with the grey no-game chip and "No game", below the injured, suspended and doubtful:
        if Arsenal have no match, a fit Saka shows as "No game" (Craig, 25 Dec 2026, on #3973:
        "yes build it"). `S12.61`
      - A fit man one booking from a ban is listed last, with the yellow card chip and his
        bookings: Saka, fit, reads "4 bookings, ban at 5 before GW19" (Craig, 25 Dec 2026, on
        #4023: "Yes, at the end"). `S12.63`
    - Your matchup holds the two teams, the score, when it starts and Set lineup, never either
      side's place or form: the table panel shows those, so each shows once (Craig, 27 Dec 2026,
      on #4078: "Yes, drop them"). `S12.65`
      - While a gameweek is in play, from its deadline until it is final, a phone's Home opens on your
        own matchup's score, then the league's other scores and the table, with Mail and signings
        below them (Craig, 2 Jan 2027: "Your score, then the rest", on Fireteam's pub run). The desk
        keeps its columns. `S12.114`
      - Before the gameweek starts a "v" sits where the score goes, as in the rows below, and opens
        the matchup (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S12.86`
    - The deadline strip's Your lineup box names the first flagged starter in the pitch's order,
      "out" or "doubtful" by Tactics' marks from Sportmonks (`spec/05`, S05.57; Craig, 18 Nov
      2026: "Same marks"), with "and 1 more" when there are others; with none flagged it says Set,
      and with no lineup yet Not set. `S12.9`
      - Craig, 17 Nov 2026, on #2466: from his match's kickoff, Your lineup leaves him out ("Leave
        him out from his match's kickoff"), while Your squad news still shows his note. A starter
        whose club has no match dated this gameweek stays in (Craig, 30 Nov 2026, on #2591: "Keep
        him in"). `S12.16`
    - The strip sits in the title bar beside Home's tabs, each box its label and value on one line
      (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `S12.84`
    - Until the recap is written, its panel says where it stands: matches still to finish, being
      written, running late, or couldn't be written (Craig, 1 Jan 2027: "Yes, build all twelve fixes
      and merge them"). `S12.88`
    - The strip's other three boxes are built as pictured and open nothing: GW9 locks shows its
      day, time and how long is left ("Tue 11:00 in 1d 17h"); Claims close the next waiver run
      and how many claims you have waiting ("Mon 20:00, 2 claims"); Table your place, points and
      the gap ("2nd, 18 pts, 1 behind 1st", or "N ahead of 2nd" on top), in total points only
      place and points. `S12.10`
      - One point is "1 pt", here and wherever points are shortened
        (Craig, 1 Jan 2027: "Yes, build all twelve fixes and merge them"). `S12.87`
    - The strip keeps its four boxes all season, each saying what is true now: before the draft
      the first reads "Draft Sat 19:00", and
      once the season is over "Season over" (Craig, 18 Nov 2026: "Same 4 boxes, say what's
      true"). Once a gameweek's deadline has passed, the first box shows the next deadline with
      its countdown ("GW10 locks Thu 14:02 in 1d 0h"), as My team's header does (Craig, 19 Nov
      2026, on #2694: "The next deadline, with countdown"). `S12.22`
      - Total-points leagues get the strip all season too, as head-to-head does (Craig, 19 Nov
        2026, on #2716: "Show deadlines all season: the same strip as head-to-head, next deadline
        with countdown, then "Season over" at the end"). `S12.39`
      - While its men's gameweek isn't the one the first box counts down to, the lineup box is named
        for its own: "GW9 line-up" (Craig, 30 Dec 2026, on #4706: "GW9 line-up"). `S12.71`
      - Once the draft has started, the first box says how it is going, Live, Paused or Ending, as
        the draft room does (Craig, 30 Dec 2026, on #4673). `S12.72`
      - It counts down to the next deadline even where scoring starts in a later gameweek (Craig, 30
        Dec 2026, on #4650). `S12.73`
      - The lineup box skips an unticked gameweek: with gameweek 9 unticked it goes from 8 to 10
        (Craig, 30 Dec 2026, on #4489). `S12.74`
      - With fewer than eleven men starting, the lineup box says how many, "9 starting" (replaced by
        S12.81), never "Set", before any doubt about one of them (Craig, 31 Dec 2026: "Yes, save and
        build"). `S12.76`
      - It says it as Tactics does, "A man short" or "Two men short", in place of "9 starting"
        (Craig, 1 Jan 2027, on the third playtest: "Yes", to building all six). `S12.81`
      - Until the draft is over, Home leaves out what only a season has: the matchup, the gameweek's
        other head-to-heads, the recap, and "Not set" for a line-up nobody can pick yet. With no start
        set for the draft, the first box says so in words, not with a dash (Craig, 1 Jan 2027: "Yep keep building"). `S12.79`
      - Until the draft is over, Home lists what to do before it, each line opening where it's done:
        name your team, while it is still called "Team 9"; queue players; and how a draft works, in
        the Guide. A line goes once it's done; the Guide's stays (Craig, 1 Jan 2027: "Yep keep building"). `S12.80`
      - Total-points Home keeps the Premier League panel for the strip's gameweek, as head-to-head
        does (Craig, 24 Dec 2026, on #3519: "Keep it"). `S12.50`
    - Once this gameweek's deadline has passed and the next gameweek has no kickoff time yet, the
      first box names the next gameweek with a dash for its time, "GW10 locks —", until it is
      known (Craig, 10 Dec 2026, on #2892). `S12.38`
    - A league with no draft row whose teams already hold players (filled without a draft, as one
      moved from Fantrax) skips the Draft box and goes straight to the next deadline; one with no
      draft row and empty squads keeps "Draft —" (Craig, 19 Nov and 10 Dec 2026, on #2717). `S12.43`
    - A placeholder keeps its outline, with its label written inside in muted words ("Suits:
      not rated yet"); a tiny one, a status chip or stars, stays an empty outline
      (`docs/design/plate.md`, Marks). `S12.11`
    - Home's Premier League panel is wired from the fixtures the site holds: this gameweek's
      matches with kickoff times, under each your players ("You") and your opponent's ("Them"),
      only the matches where one of the two of you has a player; All fixtures opens the Premier
      League. `S12.12`
    - Once a match kicks off, the panel shows its live score, and the full-time score after; the
      live screen keeps the detail (Craig, 18 Nov 2026: "Yes, live scores"). `S12.23`
    - Any player click opens why he scored his points (Craig, 17 Nov 2026, on #2445: "Yes, any
      player click"). On Home, a name in a Vidiprinter line and a name under a Premier League
      match each open his player card on that match (Craig, 10 Dec 2026, on #2445: "yes").
      `S12.37`
  - Home's Calendar tab is a month grid, as FM's is: each day holds the league's deadlines, the
    draft and waiver runs (`spec/08`); a gameweek shows only as its deadline
    (Craig, 18 Nov 2026: "Deadlines only"). It is drawn and approved through `/design` before it
    is built (Craig, 18 Nov 2026: "Month grid, like FM"). `S12.24`
  - Home's News lists each move under the gameweek whose deadline comes next, so a free agent
    signed on the Wednesday after Gameweek 12's matches is listed under Gameweek 13 (Craig, 24 Dec
    2026, on #3706: "Gameweek 13"). `S12.51`
  - Craig, 16 Nov 2026, on #2443, how Home shows what needs a manager: no new panel. The
    deadline strip and Mail's Needs you are the to-do: Mail's panel sits at the top of the left
    column and opens on Needs you, its tabs beside its title (Craig, 1 Jan 2027). Nothing more says what happens if he does
    nothing: the strip's Your lineup box keeps "Saka doubtful". Claims waiting stay in the
    strip's Claims box, never a Needs you letter. `S12.15`
- **My team** shows the tactics pitch, the squad and Mail side by side.
  - The Tactics tab's squad list, beside the pitch as on FM's tactics screen: each row opens
    with the slot's position label (`spec/06`) in its area's colour, then the role's full name, the player,
    his stars for the role and his next fixture. Tapping the role drops its
    role menu (`spec/05` S05.45). The Squad tab stays its own tab: the season there, this gameweek here (Craig,
    31 Oct 2026, `/grill the Tactics pitch`).
  - A player's panel, opened from the Tactics pitch or list or a Squad row, has a Last GW block:
    his last gameweek's match and total, then each line as the matchup's breakdown has it, the rule
    under each and his role's line last; Player card stays. On Squad it replaces "Role last GW"
    (Craig, 10 Dec 2026, on #2445; the picture approved the same day). On Tactics the tap also
    picks him up and lights who he can swap with, so the panel has no Move (`spec/05`, Moving
    players; Craig, 10 Dec 2026, on #2446: "Tap lights them up"). `S12.44`
- Until the league's draft is done Tactics is shut, so Continue has no lineup step, and Squad has no
  Your XI, Best role or Set his role; My team's header keeps the deadline and next opponent
  (`spec/05` S05.106; Craig, 1 Jan 2027: "You draft a squad not a formation"). `S12.82`
- My team's title bar holds the team's name, the tabs, the scoring notice, the next deadline with its
  countdown, and the opponent then with its place, beside any awards won (`S09.8`). It leaves out the
  team's own form, place and last result, and the opponent's points and form. Away mode is switched
  on and off on My team's Settings; while it is on, the bar says so and until when, on every My team
  tab, and pressing it opens Settings (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it").
  `S12.85`
- My team's other tabs, after the Tactics tab (25 Oct 2026):
  - **Squad**: every player in the squad in one table, with his position, club, next fixture,
    season points and last gameweek's points. His season points are his total, the figure his
    card and Scouting show: "Just his total season points" (Craig, 13 Nov 2026, #628, replacing
    29 Oct 2026's "what his team got from him"). His next fixture is his club's next match not
    yet kicked off, so a match leaves it at its kickoff (Craig, 17 and 30 Nov 2026, on #2579:
    "Yes, give it an ID"). `S12.34`
    That total leaves out his role points, and the Squad tab says so by it: in the season points
    heading's long words and by the total in his season panel, such as "without role points"; the
    figure doesn't change (Craig, 24 Dec 2026, on #3830: "Yes, add the note"). `S12.52`
    His last gameweek and form are what he scored, started or benched: "Squad tab should always show
    his points even as a sub, it's just in the matchup total score" (Craig, 31 Oct 2026). `S12.49`
    Craig's "ok" to Claude's suggestions for its approved picture (1 Nov 2026):
    - Started, in his season panel: games he started for your team.
    - Role points, in his season panel: the points his roles added or took away this season.
    - Set his role, in his season panel: opens Tactics with him selected.
    - The Schedule view: his next 6 fixtures.
    - The Rules view: your squad against the league's limits.
  - **Fixtures**: the team's head-to-head fixtures and results for the season. A player's fixtures
    in his competition belong on the players screen (Craig, 9 Nov 2026, on #1196: the beta plays
    the Premier League and the Scottish Premiership).
  - On Transactions, a bid's Pts is the man's points over the last 6 finished gameweeks, said in its title
    (Craig, 10 Nov 2026, on the Transactions picture: "Keep as Pts"). `S12.48`
  - **Transactions**: the team's claims, drops, trades and commissioner assignments, newest first,
    from the same events Mail files. A draft pick reads "drafted"; "assigned" is only the
    commissioner's hand moves (Craig, 8 Dec 2026, review-gaps grill: "yes" to Claude's
    recommendation). `S12.5`
- A figure still loading shows a muted "…" in its cell, never a dash or a 0, which say he has none:
  Next, the gameweek and Season on Tactics, and Pts and Form on Trades. Nothing moves when it lands
  (Craig, 1 Jan 2027: "Yes, build all six"). `S12.112`
- **The player card** is its own page, with Back, opened from any player's name anywhere (25 Oct
  2026). `S12.66`
  It holds:
  - his portrait: Sportmonks' photo of him, and his club's shirt as the site draws it where
    Sportmonks has none (their stand-in counts as none): "Use them now" (Craig, 10 Dec 2026, over
    "never a photo" from the portraits grill of 8 Dec, #3048); `S12.7`
  - Sportmonks is credited for the photos on the site's terms page: "if in doubt we give credit
    too" (Craig, 10 Dec 2026). Until the site has one, the sign-in page's privacy note says "Player
    photos: Sportmonks." (Craig, 24 Dec 2026, on #3311); `S12.45`
  - the site admin can turn the photos off everywhere at once, "Show player photos" on the admin's
    Settings, and every card goes back to the shirt: "I like the switch" (Craig, 10 Dec 2026);
    `S12.46`
  - beside his name, his base points this season (the same total Scouting shows), his points a
    match, his rank at the position the switch is on, and his last five matches' points (Claude's
    call, 7 Nov 2026: "Your call on design, il approve");
  - his name, club and positions, who owns him in the league, his injuries and suspensions from
    Sportmonks, judged in the trial (`spec/20`; Craig, 9 Nov 2026, on #1196: "ive heard its not
    great but lets see"), and his three latest news notes (`spec/21`); `S12.2`
  - his owner's name opens "a read-only page of that team, its Squad table (players, positions,
    club, season points), with nothing changeable and no tactics shown" (Craig, 9 Nov 2026, on
    #1027, his answer to its Open rules question 1); `S12.35`
  - this season's matches, each broken down by category (`spec/14`), at his base points: "The
    player card should be showing their base points as squad/live could be showing their
    role/tactics adjustment" (Craig, 31 Oct 2026). Every match shows the site's scoring for what he
    did, with no role, whether he was owned or a free agent, started, sat on the bench, came on or
    not, shown plainly: "The player card is an info page just show their points and stop being
    weird" (Craig, 31 Oct 2026). While a match is live its points are provisional until final. A
    player with more than one position: "Has to be his main as that's consistent week to week",
    and "We need a more stable way for main position. Maybe we do show his points for all his main
    positions as a switch/toggle" (Craig, 31 Oct 2026). So the card has a switch with one key for each of his
    positions, back to front, opening on the first; choosing one prices every match at that
    position. A player with one position has no switch. Where his team started him, what his role
    did to his points shows on its own line under the match (`spec/05`), never added into his base
    points;
  - his matches as a game log, as FPL and Fantrax show it: minutes, then a column for each scoring
    category that scores at the position the switch is on, with common sense (Craig, 7 Nov 2026:
    "just common sense, so strikers don't see CS"), then his base points; a switch shows every stat
    we hold instead. A postponed or blank gameweek keeps its row, saying so (Claude's call, 7 Nov
    2026);
  - over the game log's points, in a league that plays roles and team instructions, "Stat points", as
    they leave both out; a classic league has neither, so it says "Pts" (Craig, 1 Jan 2027: "Yes,
    build all six"). `S12.110`
  - his season added up as the game log's last row, under Scoring and All stats alike: his minutes,
    each stat and his points, over the matches his figures beside his name count, so a match still
    being played waits for full time (Craig, 1 Jan 2027: "Yes, build all six", in place of the
    approved picture's "No season total on the card"). `S12.111`
  - one line of last season's totals, under the site's scoring as it stands (`spec/14`);
  - his role stars and the manager's latest scout report on him, where the manager can see them
    (`spec/19`), and the club captain hint `spec/17` adds after the mini beta, from Sportmonks'
    lineups; `S12.3`
  - his club's next few fixtures in its competition; `S12.6`
  - the actions that apply to him and the manager: shortlist, send a scout, claim or drop, offer a
    trade. `S12.1`
- Form reads oldest first, newest on the right, on the player card as everywhere else (Craig,
  25 Dec 2026). `S12.62`
- **Trades** shows offers to and from the manager, with accept, reject and counter, and makes an
  offer; its rules are in `spec/08`. It follows `docs/design/plate.md` (25 Oct 2026).
- The player card follows `docs/design/plate.md`, and comes by the mini beta; its stars and report
  join when scouts do.
- A player who leaves his fantasy league's competition stays on his manager's team, scoring
  nothing and shown as "left", until his manager drops him (Craig, 9 Nov 2026, on #1196). `S12.4`
- He carries the red cross everywhere he shows, as an injured man does: "sites like fpl and fantrax
  basically put a ref flag/cross on him like hes 'injured'". He can't be drafted, bid for or signed,
  and Scouting, the waivers list, the free agents list and the draft list never show him: "they cant
  be drafted either or show up in scotuing/waivers etc" (Craig, 30 Dec 2026, on #4417). `S12.69`
- Every screen and letter says it one way: "Left the Premier League" (Craig, 30 Dec 2026, on #4414).
  `S12.70`
- Beside the manager who dropped him, in My team's transactions, the line names the player:
  "Gareth. Kudus left the Premier League." (Craig, 31 Dec 2026, on #4933: "Name the player").
  `S12.75`
- A real pitch with shirts. The shirts are our own, drawn in club colours (not FPL's kit images),
  with the player's squad number on the shirt.

## Club colours

From `/grill club colours` (31 Oct 2026).

- Each club's shirt has a pattern, held as data: plain or stripes now, more as a club needs one
  ("especially considering we wil have different leagues and designs"). Newcastle, Brentford,
  Palace, Brighton and Sunderland start striped. On a patterned shirt the number has an outline
  in the other ink.
- A club mark, a small square in the club's two colours, stands before a club code wherever the
  code stands alone: Squad, Scouting, the player card, the Premier League table ("thats very CM 99
  like"). Never inside a fixture-difficulty cell.
- Every club mark is that drawn square in its two colours, never a crest image, until we hold a
  crest licence (the difficulty and portraits grill, 8 Dec 2026, #3048). `S12.36`
- A club's three-letter code gives the club's name wherever it is written: on hover, on a tap, and
  read out after the code. Where a tap already does something, such as picking a man or opening his
  card, it still does only that, and the name is in what the button is read out as (Craig, 1 Jan
  2027: "Yes, build all six"). `S12.113`
- A Premier League match's scoreboard puts each club on its own colour (`spec/10`). The matchup's
  header takes the two teams' own colours (S12.27); their crests stay Later. `S12.31`
- The player card's title plate stays the plate's colour; his club shows by its mark and his shirt
  (Craig left this to Claude).
- Who keeps the colours: `spec/15`, The admin.
- The mark's, the striped shirt's and the scoreboard's values go into `docs/design/plate.md` when
  they are built.
- The number leads; a verdict sits beside it only where there is a real one (role stars, fixture
  difficulty, shown as a coloured cell). (Craig left this to Claude.)
- Not liked, so not used: no pitch view (Terminal, Kit room), a terminal look, the first broadcast
  look's generic-AI tells, a strip of position slots, and the pitch-first layout.

### Team colours

From the look grill (Craig, 18 Nov 2026).

- A team's colour shows on its page's header and a stripe only; title plates stay the plate's
  indigo, so the contrast and meaning colours keep working ("Header + stripe only"). `S12.25`
- The manager picks his team's primary and second colour from a set palette on his team's
  settings, from the beta; it is stored on the team, and crests stay Later ("Manager, from the
  beta"). `S12.26`
- A matchup's header splits into both teams' colours. When the two are too close to tell apart,
  the second team listed shows its second colour, as with a kit clash ("Away uses its second
  colour"). `S12.27`
- A team holds one, two or three colours from a palette of 16 (red, maroon, claret, orange, yellow,
  green, dark green, teal, sky blue, royal blue, navy, purple, pink, grey, black, white): three
  slots, the first required and the other two optional, and the same colour may fill two ("no full
  red is a real choice"). The header takes the first; the stripe shows the second and third side by
  side, like a kit's trim, and with one colour the stripe is the header's. Its manager or the admin
  sets them, on a Team settings panel on his Team page (Craig, 19 and 26 Nov 2026, on #2684). `S12.32`
- A new team starts on two different colours from the 16 at random, and no two teams in a league
  start on the same first colour while the palette has one free ("randomise but force them to
  choose a colour"). Until its manager saves his colours, a Needs you letter, "Pick your team's
  colours", opens his Team settings panel; saving the random ones counts as choosing, and nothing
  else is blocked (Craig, 19 and 26 Nov 2026, on #2684). The admin saving a team's colours doesn't
  count as its manager choosing, so the letter still waits on him (24 Dec 2026, on #3677). `S12.33`
- Saving a team's name or colours says "Saved" beside the button, until the next change
  (Craig, 31 Dec 2026: "Yes, save and build"). `S12.78`

### Colour that means something

- Each team's last five results show as W/D/L squares, green, grey and red, in the table and on
  League home (Craig, 18 Nov 2026). `S12.28`
- Wherever a squad is listed, each player's position line takes his area's colour (goalkeeper,
  defence, midfield, attack), as the pitch's chips do (Craig, 18 Nov 2026). `S12.29`
- A player with several positions shows each code in its own area's colour ("DM CM") (Craig,
  18 Nov 2026: "Each code its own colour"). `S12.30`

## Fixture difficulty

How hard a club is to play, shown as a filled cell (`docs/design/plate.md`). From the difficulty and
portraits grill (8 Dec 2026) and Craig's answers on #3052 (9 and 10 Dec 2026).

- Each club has one difficulty, the same for every match against it, never worked out match by
  match: "needs to be a league wide thing, not match by mathc, simpler" (Craig, 8 Dec 2026).
  `S12.54`
- It comes from the bookies' odds: once a month, each club's average chance of winning in the odds
  on its matches that month. "use bookies odds or something, update every month or so" (Craig,
  8 Dec 2026), then "yes" to reading the odds Sportmonks already sends. `S12.55`
- It is a smooth scale from green (easy) to red (hard), not levels: a club's shade follows its own
  chance, "just more than 5 options" (Craig, 10 Dec 2026). Clubs with the same chance get the same
  shade, and a competition can have any number of clubs. `S12.56`
- Home or away doesn't change it (Craig, 8 Dec 2026: "yes" to Claude's recommendation). `S12.57`
- One difficulty per club for the whole site, never set per league (Craig, 8 Dec 2026: "yes" to
  Claude's recommendation). `S12.58`
- The admin can set a club's difficulty by hand, as he can any feed value (Craig's standing answer,
  5 Nov 2026). `S12.59`
- Until the odds are read, every cell is green: "They can all be green for all I care now" (Craig,
  25 Dec 2026, in place of the grey placeholder of 9 Dec 2026). `S12.60`

## Data in mock-ups

Real Premier League players and clubs, so the design is tested on real names.

## Times

Managers are around the world, so every time a person reads tells it in their own time zone:
on a screen, in Mail's letters, and in what the site writes to them. Their zone is taken from
their browser automatically each time the app opens, so it follows a manager who travels, and
there is nothing to set. Until a person's zone is known, a time is told in London's, with the
zone named (Craig, 26 Oct 2026; #442). Old letters too: a letter's times are told in the reader's
zone now, not the one it was filed in (Craig, 1 Nov 2026: "users time zone"; #912).
