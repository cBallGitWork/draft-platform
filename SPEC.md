# SPEC

**Contents:** [What it is](#what-it-is) · [Features](#features) · [Second release](#second-release) · [Later](#later) · [Out of scope](#out-of-scope) · [Glossary](#glossary)

Craig's answers from his `/grill` sessions (from 16 Oct 2026), and nothing else. A feature's detail is
settled by its own `/grill` before it is built, and lands here.

## What it is

A new fantasy draft product for the Premier League, made for many leagues. It is a
draft/EPL/Football Manager hybrid with real tactics: formations and roles change how a player
scores, so a player's value depends on the team he is in. A salary cap is part of the idea, and
it is the first thing cut if scope has to shrink. Web first, free for now, and a closed beta in
which Craig sets the leagues up; long term, anyone can. Live by August 2027 would be nice, but
it can go live at any time. The Tim Hortons Pro League is the first league on it. A goal: a mini
beta in the 2026/27 season, with no hard date: as early as it's ready (Craig, 17 Oct 2026). It
irons out kinks: a quick league of about four, with players assigned to teams rather than
drafted, for the basics. It needs:
features 1, 2, 3, 5, 6, 7, 10, 12, 14, 16 and 18, and the admin tools listed in
[spec/15's The mini beta](spec/15-admin-tools.md#the-mini-beta). Live commentary and the match
page (10) are in it if the live stream is proven, and among the first things dropped if late.
The draft (4) waits for the summer. Since built: the draft room (row 4).

The football data comes from Sportmonks, a paid feed, in place of FPL's and the Premier League's
public APIs: "stop with fpl and prem, thats not scalable" (Craig, 9 Nov 2026, on #1196). Its
Starter plan's five leagues: England, Scotland, Italy, Spain and Germany ("not france, germany").
Sportmonks replaces everything those two feeds give (clubs, players, fixtures, team sheets, live
stats, commentary, the table), and players are keyed on Sportmonks' player id, with FPL's `code`
kept only to match past seasons copied from ai-carling-premiership. Points move during the match.
xG isn't needed. Its free plan's Scottish Premiership is read first (#1391), before the 14-day
paid trial and the switch ([spec/20](spec/20-going-live.md)).

The beta plays on the Premier League and the Scottish Premiership, "so we can handle multi
leagues" (Craig, 9 Nov 2026, on #1196). A league plays one or more of them and drafts
from those it picked, each player on one team only (Craig, 10 Nov 2026, on #1196: "we can mix and
match").

## Features

One file per feature in [spec/](spec/); this page is the index. A feature's status lives only in this table.

| # | Feature | Status | Checked by |
|---|---|---|---|
| 1 | [Leagues](spec/01-leagues.md) | the admin creates a league and names its commissioner (#24); it starts from the admin's default rules (#25); a league made with no commissioner (S01.1, S01.2, S01.4, #2723), a manager asking to be its commissioner and the admin approving or refusing (S01.2, S01.3, #2736), and a commissioner stepping down, passing the role on (S01.5, #2702); in a league with no commissioner, every manager reaching Run the league (S01.2, #2662), its set-up manager getting the commissioner's letters with no team (S01.2, #2724), and the join page saying No commissioner (#2725); the admin switching into a league he only oversees, so he reaches its draft room (S01.2, #2852); the platform's own rule sets come later | a league created from a ready-made rule set carries every rule in it |
| 2 | [Sign-in](spec/02-sign-in.md) | built, awaiting the live email proof; a link opened signed out landing on the page it was for once signed in (#2312) | an email on the allowed list gets a link that works once within the hour; one not on it gets the same reply and no link |
| 3 | [League rules](spec/03-league-rules.md) | each league's rules held as data, changed from the next gameweek (#25), its format locked once its first gameweek has begun (#275); Player scoring built, the site's scoring for every league, read by all and edited by the admin (#30, #354); the team left over always playing the league's average, with no bye (S03.4, #2357); every league's three tie-breaks in its own order, changes counting from the next gameweek (S03.8, #2279); a deadline keeping its real-time gap before kickoff across a clock change (S03.7, #2393); League settings built for the format, double gameweeks, the deadline and the tie-break order (#1034), games a gameweek, the squad's make-up (#341), the draft's settings (#1087), who reviews a trade and the trade deadline (#383), and the waiver order's type and runs (#1200); scoring starting in the gameweek the commissioner sets, or the next after the draft, on the server (#1097); a save over someone else's is refused; a rule change saved mid-gameweek acting from the next deadline in squads, trades, free agents and plans (S03.11, #2707), the waiver order's type (#2771) and the waiver run times, the run and its clock together (#2767), the Waivers tab naming the order type in force until a saved change counts (S03.11, #2770), and lowering the most teams checked against the games a gameweek in force (S03.11, #2708); League settings' Squad tab to its picture, each area's fewest and most starting, with the Line-up check flagging a breach (S03.10, #2788); the first scoring set is FPL's (spec/14) | the same week's table differs under two leagues' League settings, and every league scores it by the site's set |
| 4 | [The draft](spec/04-the-draft.md) | the snake order and which players a pick may take, one leaving no legal finish greyed out (#1088); the draft's settings, the pick clock, the timeouts before auto-pick, where undrafted players go and the draft order, set or drawn at random, on League settings (#1087, #1089); the start, on the commissioner's date or his start, its order fixed and no team joining after (#1089); a manager's pick on his turn, the draft over at the last pick, its rounds and squad rules counting a change waiting for next gameweek (#1090, #1130); each pick on the league's clock, the draft picking when it runs out (#1147), timeouts counted and a team at the league's limit put on auto-pick (#1136); auto-pick from the queue, then the ranking, then last season's points under today's scoring, and taken back (#1100, #1164, #1167); each team's private queue and do-not-draft list (#1092), fed from the shortlist (#1137); the commissioner's pause and resume (#1135), undo, picking for any team and the pick time (#1101); a manager's undo of his own pick for 10 seconds, the draft ending 10 seconds after its last pick (#1458); each team's lineup saved when the draft ends (#1040); draft picks traded before the draft, one for one, the board marking them (#1096); letters for up next, the end and a pause (#1102), and for the draft order, the start date and pick-for marks (S04.31, #2149), with no fresh up-next letter after a restart (#2275); a pick arriving after its turn refused, saying what happened (S04.20, #2197); a reload on the clock keeping the turn, the time left and the saved lists (S04.21, #2214); a clock missed while the site was down restarting in full, with no auto-pick (S04.21, #2218), and a pick a minute late taken as the site down (#2241); the clock going by the server's time (#2226); a player leaving the Premier League greyed in queues (#2207); the draft room built: its state, whose turn, the clock and the board (#1098), the players list and Draft button (#1099), the queue, do-not-draft and auto-pick panels (#1100) and the commissioner panel (#1101), with its Pick for <team> (#1475); the admin's ranking uploaded, checked and read back on the server (#1093), its admin panel not yet, a follow-up with no issue yet (spec/04); a pick clock out of range refused in plain words, 15 seconds to 24 hours (#2950) | an auto-pick takes the best player left in the manager's queue, then in the admin's ranking, skipping any greyed out or on his do-not-draft list; a finished squad always meets the league's squad rules |
| 5 | [Tactics](spec/05-tactics.md) | the pitch, the presets and the check of whether a lineup may stand (#8), the deadline (#9), a saved lineup (#8) and its "Lineup saved 14:02" line (#987), and a first lineup picked from the squad (#637, #836), built; the Tactics tab: placing players, the bench and its order, presets that reshape the pitch keeping the players and fill from the bench (#14, #1025), moves by tap or drag, each saving itself, with Undo (#851), presets only, by swaps, a refused drop saying why, 3-6-1 added (#1022), built; roles: each slot's roles picked and shown (#10), spec/05's default roles with a description, rewards and costs, sweeper and libero as roles for a back three's centre-backs (#989), scored in whole points by bars into the site's set (#10), and each role's run on the pitch (#846, #962), built; the roles redrawn around Sportmonks' stats, each offered only to who may take it (#1445), built; not yet the admin editing role adjustments, or auto-subs beyond scoring the table (#12); a starter on a removed role moving to his best-star role, with a letter to his manager (#2299), built; Tactics open in two tabs reloading the other's save, not replacing it (S05.55, #2410), built; stars, each player's rating for every role in every area he plays, worked out again as matches lock and when scoring changes (#11), a dropped-in player and an auto-sub on their best-star role, stars on Role fit, the panel's roles and the lit cells and bench rows (#11), and Quick Pick filling the formation with the best eleven by stars (#849), built; each starter's chip, his role's short name, stars and this week's opponents (#845), each slot's position label (#857), and the squad list leading with chip and role (#847), built; squad numbers a manager gives, his club's number until then (#13), and shirts in club colours, striped clubs in stripes (#839), built; the formation window to its picture with the two-at-the-back presets (#1159, #988), classics setting their shape, roles and instructions, custom once changed (#991), and saved plans as Your presets (#992), built; team instructions, one attacking and one defensive from those the formation offers, scored player by player, two at the back repricing its back line (#990), Keep it tight early scored on the half-time score (#990), built; Press high and Shoot on sight scoring Sportmonks' stats, Press high offered with two or more up front (#1452), built, their values not yet refitted; Hold a high line dropped from leagues, lineups, plans and classic formations, and a lineup or plan that loses it or Press high switched to its formation's default with a Mail, by a one-off (#1452), built; the role card, opened from a starter's role: his slot's roles, their stars and his last 5 matches, picking one saving it (#848), built; each formation's description in the formation window (S05.61, #2713), the pitch showing each role's short name (#2679), and a flagged starter left out of Your lineup from his match's kickoff (#2589), built | the same player and match score differently in two roles, and an empty slot is filled by the first fitting sub |
| 6 | [Positions](spec/06-positions.md) | positions from real starts, labels and the admin's say built on the server (#22), and the admin dashboard: the queue, approving a club, how starts count and correcting any player (#126), and the admin's thresholds and positions changing with a role (#235) built; the sync run daily at 06:00 UK time (#1194); the Scottish Premiership's positions worked out from Sportmonks' lineups (#1419); a manager told by Mail when his player is flagged at a position and when he loses it, and such a player marked on Tactics and Squad and named in the lineup check (#23); the slot behind the striker reading SS on the shadow striker, CAM on its other roles (S06.10, #2720), everywhere the slot shows (S06.10, #2721) | a player flagged, then losing a position, at the admin's thresholds |
| 7 | [Scoring](spec/07-scoring.md) | a match's stats priced under a scoring set (#29), finished matches' stats read and locked (#27), late ones every 10 minutes (#513); each gameweek a date window from its round's first kickoff as first scheduled, a match counting in the gameweek it kicks off in (#1416); each team's gameweek scored from its lineup, which every team has (#637), auto-subs and the site's set, live and provisional until its matches lock, into the table (#29), and stored once they all have (#418); scoring starting in the gameweek the commissioner sets, or the next after the draft (#1097); a postponed match's players auto-subbed unless it is rearranged into the gameweek (#900); roles (#10) and team instructions (#990) scored; a Sportmonks player sent twice counted once, a missing one keeping his last read (S07.13, #2195); a second-yellow red costing what a straight red does (#2309); an abandoned match read as unplayed (#2020, #2165); a postponed match with no new date no longer holding its gameweek open (#2040); a team sheet that doesn't draw its starters no longer failing its match's stats read (#2967), and a single Premier League match read with FPL's match id again (#2946) | a finished match's points match the league's rules for every category |
| 8 | [Between gameweeks](spec/08-between-gameweeks.md) | waivers and free agency built: a drop putting a player on waivers (#1197), ranked claims and the waiver run in the league's waiver order (#1198), then free agents first come first served in the window (#1199), all from the player card, with Scouting showing who is on waivers, pending claims on My team's Transactions tab and the waiver settings on League settings (#1200), none before the draft is over (#1326); trades built: offer, counter, accept, a commissioner veto or league vote, the move and the trade deadline, on the server and on the Trades screen, with its To review group, Block, Against and Take back, and this season's closed offers with why and when (#383), and draft picks, one for one, before the draft (#1096); the admin blocking a trade under a commissioner veto (S08.28, #2148); a player leaving the Premier League ending his claims and trades (#2207), and a manager gone mid-season having his offers cancelled and claims withdrawn (#2213); waiver runs doing every claim or none, retrying at once, with "Waivers delayed" (#2199); a bid saying when it settles and who bids first, with Withdraw after it (#2769); New offer marking a player or pick held in a league vote "With the league" (#2703) | waiver claims resolve in priority order before free agency opens |
| 9 | [Season admin](spec/09-season-admin.md) | the round robin over the gameweeks a league plays, the team left over against the league's average (#2357), and the football table built (#33), and a gameweek's fixtures stored once it begins (#137); matchups scored and counted in the table, a gameweek that can't be scored named with why (#29, #287); the auto team setting a lineup at each deadline for a team whose manager stops playing, switched by him or the commissioner (#1207), from My team's header band or Squads, and marked on the table (#1209); the commissioner swapping a side between two games in a gameweek not yet begun (#1208), from Table's Fixtures (#1209); a player's availability our own, filled from FPL's flags, a Sportmonks player's from its injuries and suspensions (#1420), and set by the admin by hand (#1206); Manager of the Month awarded and Mailed once a month's gameweeks are final (#2711), ranked by table points in a head-to-head league (S09.11, #2794), and a team's page and My team's header listing the awards it has won (S09.8, #2737), its latest three with a count of the earlier ones (#2739); Player of the Season awarded and Mailed once the league's season is final (#2678) | an illegal lineup at the deadline is fixed by the auto team |
| 10 | [Live matchday](spec/10-live-matchday.md) | stats read every minute during a match (#28); points move in the table during a match, marked provisional until it locks (#29); the matchup built to its approved picture (#1026): live, both sides' pitches once the deadline passes, each with its formation, named by its preset until edited (#878), each starter's slot label, role and run, and a sub's once he comes on (#799, #850), auto-subs shown and the bench greyed (#34), a tapped player's breakdown of his points (#798), a switch for each game of a two-game gameweek (#521), and the vidiprinter, a column per team, each line priced for the two lineups' men, with threshold lines and "Commentary delayed" (#44, #46, #917), and a line for each team instruction's move (#990); every player's lines priced, owned or not, bench included, and a line for every point movement (#835); the match page from the team sheets about an hour before kickoff, with every man's points and an owned man's team (#771), the priced commentary and its five team stats, opened from the Premier League's fixtures and from the matchup (#45), its scoreboard on the clubs' colours with their crests (#840), its sheets to their picture with Owner, goal, assist and card marks and your men lit, a Back row, prov. while points are live, and each side's scorers under the scoreboard (#1032, S10.7); live points held with "Live points delayed" when stats stop or a read is bad, on through full time while a cut-off man is held (S10.12, #2223, #2396); the live ticks running only near matches (#1999), writing only the men who moved (#2006), and scoring each league's live gameweek once into a row the screens read (#2007); league home live on matchdays, with its scored head-to-heads and vidiprinter (#387); the match page's player panel, opened by a man's name (#2606) and closed by his name again or its X (#2607), and its Player stats showing shot counts in place of the shot map (#2757); an overridden player's points in a colour of their own on the matchup (S14.31, #2710); a bench man's points in his team's vidiprinter column (#2856); the matchup's Stats view beside the vidiprinter, a row a man with each scored stat, opening first once the gameweek is over (S10.14 to S10.16, #2848) | points move during a match and are marked provisional until it is final |
| 11 | [Email](spec/11-email.md) | the draft's on-the-clock email, sent only on a pick clock over 10 minutes (#1102), built; sign-in's and setting up a league's emails built with them (spec/02, spec/13); not yet waiver results by email | on a pick clock over 10 minutes the manager on the clock gets one email; under it, none |
| 12 | [Screens](spec/12-screens.md) | the frame and sign-in (#19), your leagues (#24), Mail and its count in the menu (#26), invites (#73), gameweeks (#74), squads (#31), Player scoring (#30), the admin dashboard (#126), the top bar's Feedback link (#357), Continue to Mail, then to the Tactics tab before the deadline (#526), then to a trade offer waiting for his answer (#1553), and the patch banner and Patch notes (#356), built; to their approved pictures: sign-in (#1500), Create a league (#1498), the table and fixtures, League and Cup tabs, the Cup an empty placeholder bracket until cups are grilled (#1029), League home's Overview, glance, recap, News of every team's moves and matchday mode (#387, #1356), the matchup (#1026), the player card with his game log, a match's breakdown, last season and his actions to scout, claim, pick up and drop, and his owner's squad read-only (#1027, #797, #381, #375, #1200), his rank at his position and Offer a trade opening New offer filled in (#1408), and the draft room (#1098 to #1101), built; Trades, its Offers and New offer tabs, To review group and closed offers (#383), New offer and closed offers to their approved pictures (#1495), Scouting (#373, #375), its Players tab to its approved picture, with per-90 bars, the Period picker and Compare with yours (#1028), and its Stat race tab (#800), and League settings (games a gameweek, the squad's make-up, the draft's settings and order, trade review and deadline, waivers; #341, #1087, #1089, #383, #1200), built; My team: its header band (1 Nov 2026), its Tactics tab to its approved picture, with the toolbar, Selection table, the selected player's panel, the opponent widget and the pitch's chips (#14, #845) and the role card (#848), its Squad tab to its approved picture, with the Stats, Schedule and Rules views, Started and Role points, squad numbers and Mail and news (#364, #1005, #1006, #13), its Fixtures tab to its approved picture, with fixtures to come, the next game and the season (#365, #436, #1031), and its Transactions tab to its approved picture, with pending claims, History with trades and its Show keys, the waiver order and the runs (#366, #1200, #1031), built; the Premier League's fixtures, results and table (#49, #50) and the match page (#45), with club crests (#840), built; Team of the Week dropped (1 Nov 2026); not yet the status chips or fixture difficulty, placeholders until each is settled, or Mail down the side of the Tactics tab (#14); club pages (spec/18, #1946, #1974, #1988), Mail split as its picture, each letter's kind a chip (#1030), League settings' tabs on the title plate (#1034), plain words and Retry on every route's failed read (#2136), a Reload bar when an open tab can't work with a release (S12.13, #2206), and every built screen checked against the whole of WCAG 2.1 AA (S12.14, #2409), built; Home: its deadline strip, saying Draft before the draft and Season over at the end (S12.22, #2715), in total-points leagues too (S12.22, #2716), counting down to the next deadline once this gameweek's has passed (#2694), its Premier League panel's live and full-time scores (S12.23, #2709), its Mail opening on Needs you (#2570), and the month's league events for its Calendar on the server (S12.24, #2731) and its Calendar tab, the month as a grid (S12.24, #2683), built; form chips green, grey and red, and position codes in their area's colour (S12.28 to S12.30, #2738); League settings' In review, Round 2 and Formation presets widgets (#2592) and its Draft order as a table with an I'll pick tick (#2755); a released or unowned player's card saying Released or Free agent (#2657), built; team colours from a palette of 16, a new team starting on two at random and its manager or the admin setting them (S12.32, S12.33, #2797), and a team's page and My team's header in them, the first over a stripe of the rest (S12.25, #2685), built, with no screen to set them yet; the role card's Roles table scrolling in its panel on a phone (#2792); Continue walking Mail's Needs you first, then unread letters (S12.21, #2673); a flagged starter whose club has no match dated this gameweek kept in Your lineup (S12.16, #2591), and the Squad tab's next fixture his club's next match not yet kicked off (S12.34, #2579); each page named in the browser tab and Escape closing a player's panel as its cross does (#2312); the Matchday voice's words across the site (#2448) | a signed-in manager lands on My team, with Mail's unread count in the menu |
| 13 | [Setting up a league](spec/13-setting-up-a-league.md) | leagues, teams and who runs them (#24), joining (#73), the gameweeks it plays (#74), deleting (#75), switching leagues (#76) and deletion emails past the daily limit waiting for the next day (#837) built; a name counting an emoji as one character (S13.2, #2215); a manager removed or leaving mid-season having his offers cancelled and claims withdrawn (#2213); a league's name on Your leagues opening its League home and switching to it (S13.10, #2705) | a league of four fills from two emailed invites and two approved join requests |
| 14 | [Scoring categories](spec/14-scoring-categories.md) | the catalogue (placeholder names), pricing by area or position, points limits and minutes (#111), own stats (#112), made in the rules editor (#262), and the first scoring set, FPL's (#25), built, with the rules editor (#30); the site owns the set, kept in versions by gameweek, and every league plays on it (#354), changed by patch with a week's notice or by fix (#355), each announced by a Mail letter, the banner and the patch notes (#356); the admin's patch screen: a draft patch announced from a gameweek, the versions listed and withdrawn (#368), a waiting patch moving with its gameweek's kickoff (#901); the rule balance lab, run on a draft patch, its report in the patch notes (#843); a commissioner's score override of one player in any match, or of a team's gameweek total, from the card or the matchup, each removable (#32, #903); a league's matches are scored for its table (#29); each category's points with why, on the player card's breakdown (#797), a player landing on a points limit noted (#863); the rule balance lab kept off managers' patch notes (#2653); a category removed only by a patch, never by a fix (S14.34, #2853); the rules editor moved to the admin dashboard's Scoring tab, Player scoring read-only for everyone (S14.35, #2864) | a match's stats priced under a set of rules give each category's points and the total, by the slot's area or position, within each rule's points limits |
| 15 | [Admin tools](spec/15-admin-tools.md) | creating a league and naming its commissioner (#24), inviting managers (#73), assigning players (#31), the positions dashboard (#126) and the feeds page (#35) with a failure email to the admin (#319), its team sheets before kickoff, team stats and threshold lines each a feed (#522), and managers' feedback on the dashboard (#357) built; removing a manager on the invites page, and a manager leaving from the top bar (#134); renaming teams, the maximum and the co-commissioner only from the CLI, and editing the scoring set (#30), its patch screen (#368) and balance lab (#843); the score override, from the player card, the admin's as the commissioner's (#32, #903); each club's colours and pattern set by the admin, a club with none queued and white (#838); a club's points total set for a deduction (#898); a player's availability set by hand (#1206), on the dashboard's Availability tab (#1209); the stat-correction window, scouts per team and matchday hours set on the dashboard's Site settings panel (#1555); the admin moving a match to another gameweek and clearing the move, on his dashboard with his log of moves (#1417), and marking a match abandoned and taking the mark back (#2165); a score problem failing its feed and emailing the admin (#2020); feedback limited to 5 a day a sender, marked read or deleted (#395); blocking a trade under a commissioner veto (S08.28, #2148); each feed's expected gap, at least a minute, set on Site settings, Late following it and a late feed emailing the admin (S15.10, #2866, #2872); the rules editor as his dashboard's Scoring tab (S14.35, #2864); not yet the ranking's admin panel (no issue yet; the server part is #1093) or the admin's log beyond match moves | a commissioner's assignment puts the player on the team and files a Mail letter to the league |
| 16 | [Mail](spec/16-mail.md) | the letter store, letters about a league's events, the commissioner's letter, the Mail screen and its count built (#26), and letters from the site to everyone, such as a scoring patch (#356); a letter's times in the reader's zone (#912); Mail split as its picture, each letter's kind a chip (#1030); down the side of the Tactics tab not yet (#14); each feature files its own letters; Mail and Home's Mail panel both split All, Needs you and Unread (S16.3, #2855), Needs you listing doubtful or out starters (S16.7, #2869); Home's and My team's Mail widgets (#2575) and the top menu's count (#2843) only the picked league's letters and the site's; every letter ending with its one link, to where you act on it or where its news shows (S16.2, S16.10, #2968) | a claim, a drop and a trade each file one letter for every manager in the league |
| 17 | [Captain and set pieces](spec/17-captain-and-set-pieces.md) | the captain and vice-captain dropped (15 Nov 2026) and the set-piece lists (9 Nov 2026); the club captain hint stays | the club captain hint, when built |
| 18 | [Premier League](spec/18-premier-league.md) | fixtures and results built, a gameweek at a time with live scores, each opening its match page (#49, #45); the table beside them, worked out from the held results, live and marked provisional while a match is being played (#50), a club's points deduction set by the admin (#898); each club's crest before its code (#840); Sportmonks' Scottish Premiership read into its own tables (#1391), the Premier League still read from FPL's and its own feeds; Sportmonks read for each competition on a list, every row naming it (#1414), and the vidiprinter's lines built from its events timeline (#1418); club pages built: a club's name opens its page, with place, form, next match and fixtures (#1946), its header's stadium, capacity and manager, greyed where none is held (#1941, #1938), and its Squad tab in the league's numbers with its top three scorers (#1943, #1974); Football's page to its picture: competition tabs, Live, table lines and places moved (#1032); Sportmonks' clubs, players and matches linked to FPL's codes (#1421), and each man's match stats worked out from a Sportmonks match (#1415), his clean sheet worked out from his minutes and the goals let in while he was on, and three more stats mapped (#2545); a played Sportmonks round read once for the points comparison (#1422); a club's name opening its page for someone in no league, the admin included (S18.6, #2854) | a goal in a live match moves the Premier League table at once, marked provisional |
| 19 | [Scouting](spec/19-scouting.md) | the players list, in the menu in place of Players, filtered by who holds a player, his position and his club, sorted by name, club, season points or any catalogue or own stat (#910), and two players compared side by side, built (#373); the Players tab to its approved picture: free agents first, the selected player's panel with his area's stats per 90 and percentile bars, Compare with yours, and a Period picker for the last 4 or 6 gameweeks (#1028), built; season points, each player's card total in the league at his main position with the league's overrides (#525), and last season's under today's scoring before the new season's first match (#956), built; Role fit stars, hidden outside the squad until a player is scouted (#11, #375); the shortlist (#374), Mail telling a manager when one is dropped or clears waivers, and feeding the draft queue (#1137), its Add to queue shown only until the draft is over (S04.32, #2664), built; who is on waivers (#1200); scouts, three a team, sent from the player card, each report written 24 hours on, and Scouting's Scouts panel opening the reports (#375), built; the stat race's team season totals (#808), and its Stat race tab ranking every team's season totals by a category (#800), built | a scout's report is ready 24 hours after he is sent, and no other team can tell who was scouted |
| 20 | [Going live](spec/20-going-live.md) | the release (#517), the backup before a change to saved data's shape (#518), the after-release sign-in check (#517) and the setup command (#519) built; Craig's setup run in docs/setup.md done (#511, #512, #514), the site live, the after-release check passing on it; the staging site on the development deployment and the once-a-day move up to live built (S20.19 to S20.21, #2472), dark until Convex's deployments are back on; the daily move finding staging's build, starting between 07:00 and 12:00 London, and turning red when live stalls (S20.20, #2948); the after-release check opening the table and a matchup too (S20.22, #2876); Sportmonks' every-minute live read only where timed jobs are on, never on development (S20.23, #2887) | a merge to `main` is on staging with its server code, live on `fantasydraftmanager.net` moves up to it once a day, and the check after each live release signs in there |
| 21 | [Player news](spec/21-player-news.md) | after the mini beta | an article about one player gives one note on his card, dated and linked to it, naming nothing of our game |
| 22 | [Classic mode](spec/22-classic-mode.md) | Craig's go 18 Nov 2026; the server built: the classic switch and each player's line (#2629), a lineup standing on its line limits, auto-subs keeping them (#2638), classic's own scoring set, scored by line (#2640), and the saved lineup, the auto team, the live check and scored auto-subs judging its lines, scoring by the lines kept at the deadline (S22.6, #2637); no screen shows it yet (#2626) | a classic league refuses an eleven outside a line's limits, and a player scores by his line's row |
| 23 | [The Guide](spec/23-guide.md) | the server built: its sections and entries held, the admin changing them (#2778), and an entry per formation and classic side, its edit the formation window's description (#2780), the list carrying titles alone and an entry's text loading as it is opened (#2779); no Guide page or top bar link yet (#2747) | a hover help's text and its Guide entry are the same held text, and the hover opens that entry |
| 24 | [Assists and dubious goals](spec/24-assists.md) | the server's rules built: a goal Sportmonks sends with no assister given the rules' assister, or none, read off its commentary, settled or dubious (S24.1 to S24.14, #2811), and a free kick scored directly giving the fouled player the assist (S24.25, #2823); the live read storing each blank goal's ruling, a dubious goal's commentary line reading "assist under review", on no screen until the vidiprinter reads Sportmonks (S24.18, #2819); not yet a dubious goal waiting for the admin (#2812), his panel (#2814) or the mark a manager sees (#2813) | a goal with no official assist takes the rules' pick at once; a dubious one shows "assist under review" until the admin settles it or 3 hours after full time, the 3 hours an admin setting (S24.22); none of it applies until league points read Sportmonks, so a Premier League match keeps FPL's assists and one-hour lock till then (S24.26) |
| 25 | [Your account](spec/25-your-account.md) | not built | a confirmed email change signs him in at the new address and not the old; a deleted account's letters say "Caretaker" |

## Second release

- The super sub, as a league rule: a bench player who scores extra if he comes on in the real
  match, which makes bench players worth having.

## Later

- **Mock drafts**: managers practising before the real draft (Craig, 2 Nov 2026).
- **Redrafts and split seasons**: a whole or top-up redraft mid-season, and teams joining at a
  split; after the beta (Craig, 18 Nov 2026). FPL Draft allows up to three that leave the table
  alone.
- **Our own home stadiums**: each team names its ground, its logo on the pitch; after the beta
  (Craig, 18 Nov 2026).
- **Undoing a waiver run**, for the commissioner (Craig, 5 Nov 2026; spec/08).
- **Contesting a rule change**: every change already sends the league a letter (Craig, 18 Nov 2026;
  spec/03).
- **Commissioner fixes**, as Fantrax has them: block one team from trading or claiming, adjust the
  standings (Craig, 16 Nov 2026, #2267: "later").
- **The salary cap**, the first thing cut if scope must shrink.
- **The market**, its own feature with its own `/grill` when the salary cap comes in. Craig's
  ideas so far, not decisions: free agents take a signing-on fee and higher wages, waivers take a
  fee, trades can involve money, and the market could take a more footballing form, like a
  transfer market. Auction drafts and bidding waivers go with it.
- **Payments**, its own feature.
- **League home's later ideas**, in Craig's order: fixture of the week, talking points, power
  rankings, title race and season phases, lineups in, a Manager of the Month panel (the award itself is spec/09), rivalries, records
  board, honours board, the season's end book, AI voices (spec/12).
- **A trade block**: players a manager will listen to offers for, shown to the league (spec/08).
- **Wanted ads**: a manager posts what he's after ("a defensive midfielder who starts") and other
  managers offer players to fill it (Craig, 1 Nov 2026: "ads we do need at some point"; 11 Nov
  2026: "wanted can be later, a nice to have"; spec/08; https://trello.com/c/3ICri3eQ).
- **Scouting searches**: a scout sent to find a kind of player ("a CAM under 25"), not only one
  player (spec/19).
- **Saved views** on Scouting's players list (spec/19).
- **Another team's My team tabs**, read-only, for scouting rivals (spec/12; `docs/to-grill.md`, Every squad on one page). Before the deadline they show his squad, never his lineup (spec/10).
- **Makeshift positions**, after the rest is built: a player outside his areas, at a penalty, so a
  good side's forward isn't parked at the back for easy clean sheets. Craig's starting point, "a 2
  area rule": his own area and the next, no further (spec/05; `docs/to-grill.md`).
- **Cups**, after the beta, with a plate competition beside them (Craig, 20 Oct 2026). Their
  own `/grill` then (`docs/to-grill.md`).
- **Other leagues**: leagues on Italy's, Spain's and Germany's football, on Sportmonks' Starter
  plan; the beta has the Premier League and the Scottish Premiership (*What it is*).
- **A richer feed** (StatsBomb, Opta, Sportradar), only if the redesigned roles feel flat (Craig,
  9 Nov 2026, on #1196).
- **Traits** (what a player does in real life), if a source for them turns up.
- **A landing page** for the public, when signups open to anyone; its own `/grill` then.
- **Carrying a league into next season**, a different thing from spec/03's carry-over rule
  (redraft, keeper, dynasty).
- **Archiving a league**: deleting is for good for now (`spec/13`).
- **A player's card across a move**: his matches before he changed teams show what his old team
  got from him; a move changes only his owner, never his history (Craig, 28 Oct 2026; spec/12).
- **A matchup's saved totals when its detail can't be worked out**: the totals the table shows,
  with the player-by-player detail marked unavailable, in place of "can't be scored" (Craig,
  29 Oct 2026; spec/07).
- **Player news**: a note on every player, from his matches and from real news (spec/21).
- **Preview sites** for unmerged changes (spec/20).
- **A team's total explained** on the matchup: who started, and who came off the bench for whom
  (spec/10).
- **A lineup graphic** at the deadline, AI-made, like the team sheets clubs post on social media
  (Craig, 31 Oct 2026; spec/10).
- **A crest for each team**: "i just think this is low priorituy when the site
  doesnt work yet" (Craig, 31 Oct 2026). His answers so far: an AI crest builder ("why dont we just
  make this an ai builder rather than a shield?"), a few words and two colours giving four crests in
  one house style, kept or remade, at most 20 makes a team a season; uploads too ("fantrax allows
  uploads"); until one is made, a drawn shield in two colours no other team in the league has; the
  commissioner can remove any; shown before the team's name in the table, league home, the matchup
  and the league list, the matchup's sides on their teams' colours; set on a Club tab of My team.
  The image service is his pick when it comes; Claude's research found Recraft the fit (not
  picked). A team's kit, nickname and
  fans' name come after it; its ground goes with *Our own home stadiums*, above.
- **Real shirt packs and away kits**, which the admin owning club colours leaves room for
  (spec/15, 31 Oct 2026).
- **A club page's ownership history**: who owned each of a club's players in the league, and
  when ("Saka: Dave GW1-9, you since GW10"); and **past seasons** on a club page (Craig, 12 Nov
  2026; spec/18).
- **A live screen of its own**: every matchup, a vidiprinter strip of every match and a score box;
  League home's matchday mode carries the beta (Craig, 18 Nov 2026: "Yes, later").
- **A colour-blind setting**: "lets not focus on colour blind, we can have a colour blind setting
  later" (Craig, 31 Oct 2026).
- **Intro steps on a first visit**, FM-style, for a new manager (Craig, 18 Nov 2026; spec/23).
- **Pictures and diagrams in Guide entries** (Craig, 18 Nov 2026; spec/23).

## Out of scope

- Points shaded by band: not picked when colour that means something was grilled (Craig, 18 Nov
  2026).
- Set-piece lists and set-piece takers: "we didthced set piece taker (unless its a role)" (Craig,
  9 Nov 2026, on #1196). A set-piece duty can only come back as a role (spec/17).
- A sleep timer that pauses the pick clock overnight: the commissioner pauses and resumes by hand (spec/04).
- Trading draft picks while the draft is running: they can be traded before it starts (spec/04).
- Trading next season's picks, for keeper and dynasty leagues (Craig, 15 Nov 2026; spec/08).
- A ranking per scoring system or per league, or one made by a commissioner: the draft's ranking is the admin's, one for the platform (spec/04).
- A cap on how often or how long the commissioner can pause the draft (spec/04).
- The paper and player intel from the companion. It is a new product, not a companion app.
- Chat. Managers talk elsewhere.
- Push notifications and native apps.
- Storylines (morale, contracts, conduct).
- Two roles per player (in and out of possession, as in FM26).
- A captain and vice-captain: "we dont have captrain and vice thats fpl" (Craig, 15 Nov 2026; spec/17).
- A line in the commentary for an auto-sub: whether a player played is known only after his match (spec/10).
- Fixture-difficulty colours, and a count of owned players, on the Premier League's fixtures (spec/18).
- A role penalty for playing out of position.
- Injured reserve.
- A limit on auto-subs, or a switch to turn them off.
- Public league pages: no league is visible without signing in.
- FPL's bonus points, and any scoring set for a league to pick: there is one set, the site's,
  changed by patch (spec/14, 25 Oct 2026). It starts from FPL's values as a draft Craig changes.
  Classic mode, picked when a league is created, has its own one set (spec/22).
- A limit on a player's whole match, or on a team's gameweek total.
- A lock at each player's kickoff: there is one deadline per gameweek.
- A squad ceiling above a Premier League squad's 25 (spec/03).
- A maximum per area in a squad: above each area's minimum, a squad holds whatever its manager likes (spec/03).
- Warning managers before a league is deleted: they hear once it is gone (spec/13).
- A league's own scoring: the site owns the scoring set and patches it (spec/14).
- A commissioner's own stats: only the admin makes one (spec/14).
- Emailing a patch: Mail and the site banner announce it (spec/14).
- Hiding public stats until a player is scouted: scouting rations judgement, never numbers
  (spec/19).
- Showing other teams who a manager scouts (spec/19).
- A league home each manager rearranges: we design it (spec/12).
- A page of a player's older news notes: his card shows his three latest (spec/21).
- A note on a bench player's breakdown that he's on the bench: the pitch shows it (spec/10).
- The commissioner or the admin seeing a lineup before the deadline (spec/10).
- A position label that names a side on the pitch: a label names the position only (spec/05, spec/06).
- A lock on dropping a player soon after picking him up: dropping is never restricted (spec/08).
- Claim limits per season, week or team (spec/08).
- A can't-drop list (spec/08).
- Moving a game to another gameweek, or adding or removing one: a fixture edit only swaps opponents (spec/09).
- In classic mode: formations, presets, roles and team instructions; FPL's bonus; switching a league in or out of classic mid-season; squad limits by line (spec/22).

## Glossary

The Avoid column's roster, soccer, standings, waiver wire, franchise, playoffs, uniform and cleats
are Craig's (1 Nov 2026: "Add all eight"; #950). Line-up, matchup, subs and skipper are Claude's
call, as Craig left them to it (7 Nov 2026: "your call"; #951): line-up is the UK spelling,
matchup stays, subs and auto-subs are allowed, and skipper stays avoided. Fixture is Craig's
(8 Nov 2026, #1333): a real Premier League match only, never a league's head-to-head, which is
"a matchup, or a game in a gameweek". New code
follows it; tables and fields already saved keep their names.

| Term | Meaning | Avoid |
|---|---|---|
| team | a fantasy side: a manager's draft team | |
| points per game | a player's average points a match he played, on screen "Pts per game" (Craig, 18 Nov 2026) | a match (for it) |
| base points | what a player earns from the site's scoring set for what he did, as in FPL: so many for a goal, an assist, a clean sheet; on screen "stat points"; with his role points they make his "total", and his season's total is "Season points" (Craig, 18 Nov 2026, after the four readers) | base points (on screen), bonus |
| role adjustment | on screen "role points": the points a starter's role adds or takes on top of his base points, in whole points by bars: +1 at each of up to three bars of the role's bonus stats, −1 at each of up to three bars of its one bad action, ±3 at most a match ([05](spec/05-tactics.md#roles)) | role bonus, multiplier, pays, paid |
| earns, loses | what a player does with points | pays, is paid |
| Total | the last line under a player's match breakdown, on his card and the matchup: his base points and role adjustment together in that match (Craig, 19 Nov 2026: "Add both to the word list") | |
| run | where a starter's role goes as if in a real match, drawn as a dashed arrow on the pitch; it never changes points; on screen "movement" ("Show movement", "Saka's movement: cuts inside") (Craig, 18 Nov 2026) | lean, run (on screen) |
| chip | the coloured label under a shirt on the pitch, or at the start of a squad list row | plate, badge |
| role card | the card that opens from a starter's role: every role for his slot, with his stars, what each scores more and less for, its description and his recent matches under it | role picker, drop-down |
| scout | one of a team's scouts (three, a number the site sets), sent to one player; the report is ready 24 hours later; its button is "Get a scout report", with how many are left beside it (Craig, 18 Nov 2026) | |
| Leaders | Scouting's tab of who leads a stat over a period, once called the stat race (Craig, 18 Nov 2026) | stat race (on screen) |
| Period | the picker of the span a stat covers ("Period: Season", "Period: Last 5") (Craig, 18 Nov 2026) | over (for it) |
| form | a player's points in his last five games, the five boxes on his card (Craig, 18 Nov 2026) | |
| report | a scout's judgement on a player, in a few plain sentences | |
| shortlist | a manager's own list of players for the season | watchlist |
| queue | a manager's ranked list of players for the draft; it is also his auto-pick list; "Add to queue" shows only while the draft is to come or live (Craig, 18 Nov 2026) | draft list, pre-rank |
| do-not-draft list | the players a manager never wants auto-pick to take | |
| auto-pick | a pick the draft makes for a manager, from his queue first, then the admin's ranking | timeout pick, autodraft |
| ranking | the admin's one list of players by rank, uploaded for the draft's auto-pick | |
| patch | a new version of the site's scoring set, named like 26_27.1, announced a week before it takes effect; on screen "scoring changes" ("Scoring changes from 1 Nov"), its page "Scoring changes" (Craig, 18 Nov 2026) | update, patch (on screen) |
| manager | the person who runs a team | player (for a person) |
| admin | Craig, running the whole platform | |
| commissioner | the person who runs one league, with or without a team in it | |
| break | a stretch a league is locked: a FIFA window, its competition's own break, or an unticked gameweek | rest week |
| co-commissioner | a league's second person, named by the commissioner or the admin, with the commissioner's powers except naming or removing either and deleting the league | |
| invite | the email a commissioner sends one person, carrying their sign-in link and the team it's for | |
| invite link | a league's one shareable link; opening it only asks to join | |
| join request | what opening the invite link makes, for the commissioner to approve or refuse | |
| club | a real Premier League club | team, franchise |
| club mark | the small square in a club's two colours before its code (spec/12) | badge, crest |
| position | where a player can play in real life (CB, FB, CAM, W); no side. A slot has one too, from its area and lane (spec/14). In a classic league, his one of GK, DEF, CM, AM, FWD (spec/22 S22.22) | right back, left winger; in classic, line or position group |
| admin dashboard | the admin's one screen: the positions queue and corrections, thresholds, and the feeds page | |
| role | what you tell him to do in your slot, which changes his points; the pitch shows its short name ("Poacher", "No. 10"), cut to fit, never a code like PCH (Craig, 18 Nov 2026) | role code |
| trait | what he does in real life (inverted full-back, cuts inside) | style |
| slot | a place in your formation; on screen it is a "position" ("an empty position in defence"), as "slot" reads like a video game (Craig, 18 Nov 2026) | |
| area | a band of the pitch a formation is built from: goalkeeper, defence, defensive midfield, midfield, attacking midfield, attack. On screen a line names the band itself ("Fewest defenders: 3", "Too many in midfield"), and the attack band's players are "forwards" ("Fewest forwards: 1", Craig, 18 Nov 2026); "area" only where a heading needs one word ("By area"), as football's "the area" is the penalty box (Craig, 18 Nov 2026) | line |
| lane | one of five columns across an area: left, left-centre, centre, right-centre, right | |
| deadline | the one moment each gameweek that locks every lineup; every screen says "deadline" ("GW9 deadline Fri 11am") (Craig, 18 Nov 2026) | lock time, locks (for it) |
| formation | how a lineup stands on the pitch's grid: a preset, a classic formation, or custom | shape |
| preset | a ready-made formation, such as 4-2-3-1 | |
| Best XI | Tactics' button that picks a line-up for him (Craig, 18 Nov 2026) | quick pick |
| classic formation | a famous side's formation, with its roles and team instructions, such as Keegan's Newcastle | classic alone ("classic is the game mode, classic isint a formation", Craig, 11 Nov 2026) |
| classic mode | the kind of game a league plays with tactics off ("the mode is classic mode", Craig, 11 Nov 2026); its rules are spec/22 | classic alone |
| custom | a classic formation the manager has changed | |
| team instruction | how the whole team plays, one attacking and one defensive, adjusting everyone's scoring | team tactic |
| plan | a saved formation, its roles and team instructions, never players | saved tactics, saved preset |
| category | one stat a league can score, such as goals or tackles won | |
| own stat | a stat the admin makes for the site's set by adding catalogue stats with weights | custom stat, formula |
| points limit | a rule's maximum or minimum points for one player in one match | cap (that is the salary cap), floor, ceiling |
| short code | a category's abbreviation in dense tables: G, A, CS, KP, TW | |
| line-up | a team's starters and bench for one gameweek | |
| squad | every player a team owns | roster |
| starter | a player in the lineup's eleven; on screen "your XI" or "the eleven", as "starter" is American (Craig, 18 Nov 2026) | |
| bench | the lineup's players who don't start, in the order auto-subs use | |
| draft league | a league on the platform, such as the Tim Hortons Pro League; on screen, "draft league" wherever the Premier League could be meant. "League" alone in the spec means one | fantasy league |
| Premier League | the real competition; its menu section is Football (10 Nov 2026) | league (alone) |
| match | a real Premier League match | |
| fixture | a real Premier League match, never a league's head-to-head | |
| dubious goal | a goal with no official assist that the assist rules can't settle on their own; the admin settles it on the dubious goals panel (spec/24) | VAR, assist review |
| matchup | a head-to-head between two teams in one gameweek; also "a game in a gameweek" (Craig, 8 Nov 2026); My team's tab of them is "Matchups" (Craig, 18 Nov 2026) | match, fixture |
| commentary | the short lines that report a match or a matchup as it is played | feed (that is the data source) |
| vidiprinter | the matchup's running list of commentary, newest first; on screen "Live feed" (Craig, 18 Nov 2026) | vidiprinter (on screen) |
| not final | the mark on a score or table until the gameweek's points are settled (Craig, 18 Nov 2026) | provisional (on screen) |
| instructions for a formation | the team instructions a formation lets a manager pick, headed "Instructions for 4-2-3-1" (Craig, 18 Nov 2026) | unlocks |
| trade groups | Trades' groups: "Your reply", "Sent", "Others' trades to check", "With the commissioner"; on another team's trade a manager can "Vote to stop this trade" (Craig, 18 Nov 2026) | block, veto (on screen) |
| trade review rules | League settings' rules on who can stop a trade: "Commissioner can stop trades", "League can stop trades" (Craig, 18 Nov 2026) | commissioner veto, league veto (on screen) |
| gameweek | a date window from its deadline to the next gameweek's; a match counts in the gameweek it kicks off in, in every competition. Gameweek N is Sportmonks' round N as first scheduled | period |
| best match | in a double gameweek, only his higher-scoring match counts | best ball |
| auto team | the app setting an absent manager's lineup; on screen "Away mode", its chip "Away", as testers read "Auto team" as the draft's auto-pick (Craig, 18 Nov 2026) | auto team (on screen) |
| super sub | a bench player who scores extra if he comes on in the real match | |
| the market | money in the game: salaries, fees, wages, money in trades | |
| Mail | the inbox in the app; each item in it is a "letter", Championship Manager's word (Craig, 18 Nov 2026) | email |
| display name | the one name a person goes by across his leagues, unique in each; letters use it, never an email (Craig, 8 Dec 2026) | username, email (on screen) |
| Caretaker | what letters show in place of a manager who deleted his account (Craig, 8 Dec 2026) | former manager, deleted user |
| time | on screen 12-hour, as UK football sites write a kick-off: "Sat 3pm", "Wed 7.45pm" (Craig, 18 Nov 2026) | 24-hour (on screen) |
| email | a message sent to a manager's own inbox | Mail |
| club captain | the real club's captain, shown as a hint | captain (for the real one) |
| note | one item in a player's News: a match note or real news, dated and linked to its source (spec/21) | blurb, snippet |
| squad number | the number a manager gives a player, shown on his shirt ("shirt number" means the same) | |
| football | the game itself | soccer |
| table | a league's teams, or the Premier League's clubs, ranked by points; its position column has no heading, read out to screen readers as "Position in the table" (Craig, 19 Nov 2026: "Add both to the word list") | standings |
| waivers | the claims on a dropped player, made in the league's waiver order before he is a free agent; on screen he is "released", a claim is a "bid", a run is when bids "settle", and the order is the "bid order" (Craig, 18 Nov 2026, after four testers stalled on waivers, claim and run) | waiver wire |
| released | on screen, a dropped player locked until bids on him settle: "Released: Reece James. Bids settle Wed 6pm." (Craig, 18 Nov 2026) | on waivers (on screen) |
| bid | on screen, a claim: "Bid for James, dropping Watkins"; no money changes hands (Craig, 18 Nov 2026) | claim (on screen) |
| settle | on screen, a waiver run: "Bids settle Wed 6pm" (Craig, 18 Nov 2026) | run (for bids, on screen) |
| sign | on screen, picking up a free agent: "Sign Foden", never the bid button's word (Craig, 18 Nov 2026) | pick up (on a button) |
| signings | My team's tab of a team's comings and goings: bids, signings, drops and trades; its filter for free agents signed reads "Free agents" (Craig, 18 Nov 2026) | transaction, transactions (on screen) |
| rolling | the bid order where a team that signs a player through bids goes to the back: "Rolling", with "A team that signs a player goes to the back" under it (Craig, 18 Nov 2026) | rotating (on screen) |
| counter-offer | answering a trade offer with a changed one: "Counter-offer", then "Send counter-offer" (Craig, 18 Nov 2026) | counter (alone, on a button) |
| move | League news and Mail's column and filter for what happened: "Move", "Every move" (Craig, 18 Nov 2026) | kind (as a column or filter) |
| removed by commissioner | League news's move when the commissioner takes a player off a team or a draft pick is taken back, beside "Given by commissioner" (Craig, 18 Nov 2026) | let go |
| under way | a gameweek past its deadline, on the Gameweeks list (Craig, 18 Nov 2026) | begun |
| all rounds | the draft room's button that shows every round of the board (Craig, 18 Nov 2026) | whole board |
| not announced | scoring changes the admin has saved but not announced: the scoring editor's tab beside "Live" (Craig, 18 Nov 2026) | draft patch |
| who, plus, minus | the formation window's heads for what a formation changes: who it is for, what it adds, what it takes (Craig, 18 Nov 2026) | applies/gains/loses (as its heads) |
| the window | from the first waiver run after a gameweek to the next deadline, when players are free agents (spec/08) | week, break (for the window), transfer window (the real one opens in January) |
| Guide | the one page saying how the game works, the basics and our own mechanics (spec/23) | Help |
| play-offs | the games after the season that settle the places a league plays them for | playoffs |
| kit | the shirts, shorts and socks a club or team wears | uniform |
| boots | what a player wears on his feet | cleats |
