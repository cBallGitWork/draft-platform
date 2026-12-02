# More from our own Sportmonks feed

**Contents:** 1. Which parts of the feed carry build-up evidence, and what does each say? · 2. Which per-player in-match stats could pin the creator of one goal, and how? · 3. What is on Starter, and what costs extra? · 4. Terms, robots and sustainability · 5. Ranked shortlist for the panel (this angle only)

Scope: what else inside Sportmonks API v3 (our Starter plan, five leagues: PL 8, Scottish Prem 501, Bundesliga 82, LaLiga 564, Serie A 384) could show the assist or build-up when a goal's `related_player_id` is blank. Docs only, no API token used. docs.sportmonks.com robots.txt: `User-agent: * ... Allow: /` with `Content-Signal: ai-train=yes, search=yes, ai-input=yes` ([robots](https://docs.sportmonks.com/v3/robots.txt)); sportmonks.com robots names `User-agent: Claude-User` / `Allow: /` ([robots](https://www.sportmonks.com/robots.txt)). Some answers came from the docs' own GitBook "ask" assistant; where used, that is said, and where a primary docs line exists it is quoted instead.

## 1. Which parts of the feed carry build-up evidence, and what does each say?

### Takeaway
Four Starter-plan parts carry real evidence: the `comments` text (names the passer on every attempt, plus saves, blocks and fouls), the `timeline` include (timestamped shots on/off target and corners), per-player `lineups.details` counters (penalties won, fouls drawn, shots, key passes, crosses), and the goal event's own type/sub-type. None names the "missing" assister directly; together they let a script name candidates, which is what a dubious-goals panel needs.

### Cited Findings
- **Goal event.** There is no assist event; the assist is `related_player_id` on the Goal event (type 14), "null if not applicable". Own goal is type 15, penalty type 16. Sub-types describe the shot: 1519 Free Kick, 1510 Hit the post, 1694 Header, 1520 Long distance shot; VAR is type 10 with sub-types such as 1512 Goal Disallowed, 9698 Penalty confirmed. — [Events types](https://docs.sportmonks.com/v3/definitions/types/events.md)
- So the event alone tells the panel *which of our rules applies* (penalty → "who won it"; own goal → "shot or cross before"; free-kick sub-type → "the taker"), but not who.
- **Commentary (`comments` include / `commentaries` endpoint).** Entity fields: `comment`, `minute`, `extra_minute`, `is_goal`, `is_important`, `order`; no player ids in the entity table. — [Commentary entity](https://docs.sportmonks.com/v3/endpoints-and-entities/entities/other.md). "The commentaries are available for the major leagues" (leagues not listed). — [Commentaries](https://docs.sportmonks.com/v3/endpoints-and-entities/endpoints/commentaries.md)
- Real example from the docs (fixture 18535605, Rangers v Celtic), minute 1: "Ryan Kent - Rangers - shot with left foot from outside the box is saved in the right corner. Assist - James Tavernier." and "Fouled by Matt O'Riley - Celtic". So each attempt line names the shooter, the outcome (saved/blocked) and the passer; foul lines name who drew the foul. — [GET Commentaries by Fixture ID](https://docs.sportmonks.com/v3/endpoints-and-entities/endpoints/commentaries/get-commentaries-by-fixture-id.md)
- "comments" and "commentaries" are the same Commentary entity reached two ways (include on fixtures/livescores vs its own endpoint) — GitBook docs assistant answer, not a quoted docs line. Project memory (27 Nov) records the `commentaries/fixtures/<id>` endpoint returning 404 on our trial while the `comments` include works (project memory `fantasy-assist-plan.md`; not re-tested here).
- **Timeline include.** "returns a curated subset of in-match events, not the full events feed": type 126 Corner, 569 Shot On Target, 570 Shot Off Target, 1514/568 Offside. Fields include `player_id`, `participant_id`, `minute`, `extra_minute`; `player_id` is "null for team-level entries like corners". The list "reflects what was observed on a single tested fixture and may not be exhaustive". — [Fixture includes reference](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/includes/fixture-includes-reference.md); [Events types](https://docs.sportmonks.com/v3/definitions/types/events.md)
- No blocked-shot or hit-woodwork timeline type is documented, and corners carry no taker. — same sources.
- **Per-player match stats (`lineups.details`).** Player-in-match stat types include 47 Penalties, 58 Shots Blocked (player's shots blocked), 64 Hit Woodwork, 79 Assists, 96 Fouls Drawn, 97 Blocked Shots (blocks made), 98 Total Crosses, 99 Accurate Crosses, 117 Key Passes, 120 Touches, 124 Through Balls, 581 Big Chances Missed. — [Statistics descriptions](https://docs.sportmonks.com/v3/definitions/types/statistics/statistics-descriptions.md)
- The docs list 580 Big Chances Created and 571 Error Lead To Goal for players at season level. — [Player statistics types](https://docs.sportmonks.com/v3/definitions/types/statistics/player-statistics.md). The GitBook assistant said 580 and 115 (penalties won) are "not listed in the documented fixture-level lineups.details types", **but our own recorded real read shows 580 and 9706 do come per player per match** (see example below), and our code maps `penalty_won: 115 // PENALTIES_WON` from `lineups.details` (`convex/football/sportmonks/sportmonksStats.ts` line 54). Project memory says GW10 PL used "Penalties Won 6" from Sportmonks player stats.
- **Real example (our recording, legitimately read 10 Nov 2026 on our dev deployment): Celtic 1-0 Kilmarnock, 8 Nov 2026, fixture 19722750.** Goal event: minute 26, Liam Scales, assist Camilo Durán, info "Left foot shot", sub-type 1521. Durán's full-time `lineups.details`: 117 Key Passes 4, 9706 (Chances Created) 4, 580 Big Chances Created 2, 79 Assists 1, 98 Crosses 2. Nine Celtic players had 117 ≥ 1. So the stats exist per player but **only as match totals with no minute**: from one full-time read you cannot tell which of Durán's 4 key passes was the goal. — `tests/support/recorded/sportmonks-fixture.json` in the repo (types seen there include 115-adjacent 112/113/114, 580, 9706, 48997 error lead to shot).
- **Trends** are "time-based data points ... minute-by-minute (or period-by-period)" tied to "a specific participant (team)", not a player. — [Trends](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/trends.md)
- **ballCoordinates**: "Ball position only, not player position ... There is no player_id"; about 568 entries a match, "approximately 6.3 times per minute", "a slight delay of ~15 seconds"; "typically available for" Premier League, La Liga, Serie A, Bundesliga (Scotland not named); "Not all fixtures have ball coordinate data". — [ballCoordinates](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/includes/ballcoordinates.md)
- **xG**: expected types are xG, xGoT, xPTS, pxG, xG from free kicks/corners/set play/open play, npxG, xGD, xGA, xGP; **no expected-assists (xA) type**. — [Expected types](https://docs.sportmonks.com/v3/definitions/types/expected.md). Per-player xG comes via `lineups.xGLineup`. — [Expected includes](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/expected/includes.md)
- **Pressure Index** is team-level live momentum. — [Data features per league](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/data-features-per-league.md)
- **Match Facts** are "pre-built, ready-to-display insights" (head-to-head, streaks, player standouts), some updating live. — [Match Facts tutorial](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/includes/match-facts.md)
- **Post-match news** recaps "are AI written in collaboration with United Robots ... based on match results, goals, injuries, and other important events". — [Post-match news](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/news/post-match-news.md)
- **Video highlights**: "Currently, the video highlights are removed due to a lack of service." — [Commentary/other entities](https://docs.sportmonks.com/v3/endpoints-and-entities/entities/other.md)
- **Odds**: the standard Odd entity has `winning` ("Determines if the odd is winning or not", boolean); "Premium Odds do not have winning odds functionality yet". — [Odd entity](https://docs.sportmonks.com/v3/endpoints-and-entities/entities/odd-and-prediction.md). Project memory (17 Nov) records bookmaker markets in our feed including "to assist" and "score or assist".

### Inferences
- Commentary is the strongest single source: the "Assist - X" on the *saved/blocked attempt just before a goal* names the rebound creator chain, and "Fouled by X" just before a free-kick or penalty goal names the foul-drawer. This is what the 259/271 back-test already uses.
- The timeline gives the same shot facts as structured rows with a minute and (probably) a player id, so it is a machine-checkable cross-check on the commentary text: "shot on target by player P, minute M, then goal minute M or M+1" → rebound candidate P.
- xG, Pressure, Match Facts and News add nothing that names a creator: no xA exists, pressure and trends are team-level, news is written from the same events.
- Odds `winning` on "player to assist" selections could reveal a bookmaker's settled assist ruling, a creative second opinion, but bookmakers usually settle on official data, so it would likely be blank on exactly the same goals.

### Gaps
- Whether `timeline` shot rows carry a non-null `player_id` in our five leagues: docs observed one fixture only. Needs one live/finished read.
- Which of the five leagues have commentary: docs say only "major leagues". Project memory (17 Nov) says all five send "commentary naming assisters", but that is a note, not checked here.
- Whether `winning` is ever set on player assist/goalscorer markets, and which rule each bookmaker uses. Not documented.
- Exact meaning of 9706 vs 117 (they were equal for every player in the Celtic read) and whether Opta's key-pass count includes the assisting pass. Not documented.

## 2. Which per-player in-match stats could pin the creator of one goal, and how?

### Takeaway
Only by diffing minute-by-minute snapshots of `lineups.details`: the player on the scoring side whose penalties won (115), fouls drawn (96), shots on target / blocked / woodwork (86/58/64), key passes (117/9706) or crosses (98) went up in the goal's minute is the candidate. Our live tick already reads `lineups.details` every minute but overwrites it, so this needs us to keep per-tick deltas. It is free on Starter but fuzzy: stats update every 30-60 seconds, so a one-to-two-minute window can hold several actions.

### Cited Findings
- Statistics update "30–60 seconds ... During and after matches"; match events "30–60 seconds"; "Live commentary: updated at the same frequency as events"; "Scores: typically updated within 10 seconds of a goal"; "Final statistics: available within 10 minutes, with corrections possible over the following days." — [API FAQ](https://docs.sportmonks.com/v3/api-faq.md)
- "`lineups.details` and `periods.statistics` ... both update infrequently relative to scores and events, so fetching them separately on a slower interval is more efficient". — [Best practices](https://docs.sportmonks.com/v3/welcome/best-practices.md)
- `/livescores/latest` tracks only eight core fields; "Changes in other data (e.g. events, lineups, odds, statistics) do not count toward triggering this endpoint." Recommended poll 5-8 s; "Do not poll faster than 10 seconds" on inplay. — [GET Latest Updated Livescores](https://docs.sportmonks.com/v3/endpoints-and-entities/endpoints/livescores/get-latest-updated-livescores.md); [Livescores tutorial](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/livescores-and-fixtures/livescores.md)
- Our live tick: "run every minute ... each man's running totals (`lineups.details`) and its events timeline, written over the last read" with includes `participants;scores;periods;lineups.details;events`. — `convex/football/sportmonks/sportmonksLive.ts` lines 22-27; `convex/football/sportmonks/sportmonks.ts` line 40.
- GitBook assistant: "The docs don't promise that a player-stat update will arrive synchronized with the goal event."

### Inferences
- Candidate rules a script could run at each goal with a blank or doubtful assist, scoring-team players only, in the goal tick and the one before:
  - penalty (type 16) → whoever's 115 rose (penalty won); handball penalties may show no 115 and need the commentary;
  - goal after a saved/blocked/woodwork shot → whoever's 86, 58 or 64 rose (besides the scorer);
  - own goal (type 15) → whoever's 98 (cross), 86/41 (shot) or 117 rose;
  - free-kick goal (sub-type 1519) or goal soon after → whoever's 96 (fouls drawn) rose;
  - anyone whose 117/9706/580 rose → "made a chance in that minute".
- One snapshot per minute at 30-60 s data lag means a goal and the shot before it may land in the same or neighbouring ticks; ties should show as "two candidates", never auto-awarded.
- Cost grows with matches on, not teams: one fixtures/multi call per competition per minute is already being made; adding `comments;timeline` to that call costs no extra calls, only payload. 2,000 calls an hour per entity covers it.
- Storing deltas is new storage of Sportmonks data, the same kind the app already does (see terms in section 4).

### Gaps
- Not tested live: whether 115/96/86 actually tick up within a minute of the action in our leagues. The 28 Nov scheduled live check (project memory) was meant to settle whether `lineups.details` updates in play; its result was not seen here.
- Whether Sportmonks corrects these counters after full time in ways that would change a candidate.

## 3. What is on Starter, and what costs extra?

### Takeaway
Everything useful for the panel (events, comments, timeline, `lineups.details`, trends, ballCoordinates) is in the base plan. xG, Pressure Index, Match Facts and News are paid add-ons and add nothing that names a creator. Odds, which we already pay for, include a `winning` flag worth one test.

### Cited Findings
- "Match statistics ... are included in all base plans (Starter, Growth, Pro, Enterprise) at no additional cost ... Advanced metrics like xG, Pressure Index require separate add-ons." — [Fixture statistics](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/statistics/fixture-statistics.md)
- "Included in every plan": livescores and events, fixture/player/lineup statistics, trend analysis, among others. — [Data features per league](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/data-features-per-league.md)
- "Trends data (time-series match statistics) is included in all base plans at no additional cost." — [Trends](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/trends.md)
- Base plan "Live data & events" lists "in-game events, ball coordinate tracking". Starter €29/mo (€24 yearly), "Pick any 5 leagues", "2,000 API calls per entity per hour". "All plans include the same professional-grade data features." — [Plans and pricing](https://www.sportmonks.com/football-api/plans-pricing/)
- xG Basic "immediately after match completion (€19-€99 depending on your base plan)"; xG Advanced "Real-time xG ... (€199-€399)". — [xG coverage](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/expected/coverage.md). xG covers all five of our leagues (8, 82, 384, 501, 564). — same page.
- Pressure Index add-on "€9-€29 depending on your base plan"; bundles with xG Basic "€24-€114" or xG Advanced "€204-€414". — [Pressure Index](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/includes/pressure-index.md)
- News add-on "€99/month for all plans". — [Post-match news](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/news/post-match-news.md)
- Match Facts is an add-on (403 "your plan doesn't include Match Facts"). — [Match Facts tutorial](https://docs.sportmonks.com/v3/tutorials-and-guides/tutorials/includes/match-facts.md). Project memory (17 Nov) gives €29/mo from the trial's add-on screen.
- Odds & Predictions basic bundle was bought 17 Nov, €44/mo ex VAT total from 1 Dec (project memory); Craig on 17 Nov: "leave the extra cost" for xG and Historical Data.

### Inferences
- Nothing in this angle needs new spend. The only paid parts (xG, Pressure, Match Facts, News) would not help even if bought.

### Gaps
- Match Facts' current add-on price was not on a docs page read here; €29 is from project memory.

## 4. Terms, robots and sustainability

### Takeaway
This is our licensed feed, so reading it by script is the intended use. Two terms lines matter for the whole app, not just the panel: data use is tied to "a single domain", and "storage" needs written consent.

### Cited Findings
- "Reselling the data without Sportmonks' prior consent is prohibited." — [Sportmonks terms of service](https://www.sportmonks.com/terms-of-service/)
- "The services provided by Sportmonks, the data accessible through the Sportmonks account, and related applications may only be used by the User for a single domain. Any use by the User across multiple domains requires prior written consent from Sportmonks." — same page
- "Reproduction, transfer, distribution, or storage of Sportmonks' services or data is prohibited without prior written consent from Sportmonks", which "includes ... making available of Sportmonks' services or data to third parties through Application Programming Interfaces (APIs), Model Context Protocol (MCP) servers". — same page
- Docs and site robots allow Claude (see top of notes).

### Inferences
- The panel adds no new kind of use: the app already stores Sportmonks data. But the storage and single-domain lines apply to everything we do (the draft site and the companion on separate domains, a staging domain); worth one email to Sportmonks to confirm, separate from this panel.

### Gaps
- Not checked whether Sportmonks' API licence (as opposed to the website terms page) has a carve-out for caching in the subscriber's own app.

## 5. Ranked shortlist for the panel (this angle only)

### Takeaway
1. Commentary (`comments`), 2. timeline shots, 3. `lineups.details` minute deltas, 4. goal type/sub-type to pick the rule. Trends and ball position are context only. Odds `winning` is a one-off test. xG/Pressure/News/Match Facts: drop.

### Cited Findings
| Rank | Source (Sportmonks) | Leagues | Names whom | Speed in play | Free? | How a script reads it |
|---|---|---|---|---|---|---|
| 1 | `comments` include | "major leagues" (all five per project memory) | shooter, saver/blocker, "Assist - X" on attempts, foul-drawer | same as events, 30-60 s ([FAQ](https://docs.sportmonks.com/v3/api-faq.md)) | Starter | add to the minute tick's includes |
| 2 | `timeline` include | not listed by league | shot on/off target with player id (untested), corner by team | events cadence | Starter | add to includes |
| 3 | `lineups.details` deltas (115, 96, 86, 58, 64, 117, 9706, 580, 98) | all five (real Scottish read) | whoever's counter rose that minute | 30-60 s; "update infrequently" ([best practices](https://docs.sportmonks.com/v3/welcome/best-practices.md)) | Starter | already read every minute; keep deltas |
| 4 | Goal event type/sub-type, VAR | all five | the rule to apply, not a name | scores within 10 s | Starter | already read |
| 5 | `trends`, `ballCoordinates` | trends all; ball PL/LaLiga/Serie A/Bundesliga typically | nobody (team / ball only) | ball ~15 s delay | Starter | include on demand after the goal |
| 6 | Odds `winning` on "to assist" | where bookmakers price it | bookmaker's settled assister | after settlement (unknown) | covered by our odds add-on | odds include, post-match |
| — | xG, Pressure, Match Facts, News | — | nobody | — | No (€9-€414) | — |

### Inferences
- The panel can show, per dubious goal: the goal kind, the commentary lines from the two minutes before, the timeline shots, and "counter rose" candidates, all from one call we already make. That is free, inside our licence, and sustainable at 80 teams because cost scales with live matches, not teams.

### Gaps
- No live goal was watched for this note; the 30-60 s cadence is the docs' "typical", not measured.
