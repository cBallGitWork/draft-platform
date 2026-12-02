# Set-piece assist sources beyond X: Bundesliga

Researched 28 Nov 2026, web search and web fetch only (no browser). Each claim is marked **verified** (I read it at the link) or **unverified**.

## 1. The wapp.bapi.bundesliga.com feed and bundesliga.com match centre: does a set-piece goal name the taker? Is it official DFL data? Terms?

### Takeaway
I couldn't confirm from documents whether the feed's goal entry names the corner taker. The feed is undocumented. bundesliga.com's legal notice bans bots and automated downloading outright, and allows copies only for private, non-commercial use. A script reading it would break the site's terms.

### Cited Findings
- **Verified:** no public documentation of `wapp.bapi.bundesliga.com` turned up in search. It looks like the internal backend for the site and app. — [search, no hits for host](https://bundesliga.balldontlie.io/)
- **Verified:** bundesliga.com legal notice §2.2 bans "automatisierten Programme, Applets, Bots oder ähnliche Technologien" for access to, analysis of or download of site content. It also reserves text and data mining rights (§44b(3) UrhG) and names AI training specifically. §2.1 allows copies and downloads only for "persönlichen, privaten und nicht kommerziellen Gebrauch", and anything else needs written consent. — [Rechtliche Hinweise](https://www.bundesliga.com/de/bundesliga/info/rechtliche-hinweise)
- **Verified:** Sportec Solutions, a DFL subsidiary, has collected, quality-checked and delivered the DFL's official match data since 2017/18. — [TSG Hoffenheim](https://www.tsg-hoffenheim.de/en/news/overview/2021/02/one-game-3600000-data-points)
- **Verified:** vendors (Opta, Wyscout, Sportec) each use their own event definitions. A 2025 paper builds an assist definition on Sportec event data. — [Springer 2025](https://link.springer.com/article/10.1007/s12283-025-00533-4)
- **Verified:** Opta gives no assist for a goal scored direct from a corner or direct free kick. This is Opta's rule, not confirmed as the DFL's. — [Opta definitions](https://www.statsperform.com/opta-event-definitions/)
- **Verified:** bundesliga.com's official liveticker RSS works (20 items, dated up to 27 Nov 2026), but its items are pre-match build-up posts with no structured goal or assist events. — [RSS liveticker](https://www.bundesliga.com/rss/en/rss-liveticker.rss)
- **Unverified:** the 10 Nov 2026 observation that the wapp.bapi goal log carries plain assists and xG comes from the brief. I didn't re-check it.

### Inferences
- The feed's data almost certainly comes from the DFL/Sportec, since bundesliga.com is the DFL's own site. Whether it is the "official assist" itself is unconfirmed.
- If the official assist follows the usual convention, a corner cross headed in is credited to the taker as an assist. A short corner or a flick-on would credit the last passer. A direct corner goal gets no assist. That convention is Opta's, and I couldn't confirm it as the DFL's.

### Gaps
- Whether the wapp.bapi goal entry names the corner or free-kick taker, and whether it tags the goal as a set piece. This needs one real JSON response after a corner goal, which I couldn't get without a known endpoint path or a browser.
- The DFL/Sportec written assist definition: I found no public copy.

## 2. Does the Fantasy Manager's data (Goal Created, Indirect assist) appear anywhere readable?

### Takeaway
Not as far as I found. Fantasy Manager is only in the official Bundesliga app, and I found no public page or API that shows Goal Created or Indirect assist per goal.

### Cited Findings
- **Verified:** 2026/27 Goal Created goes to a player whose action makes "a significant contribution to a goal" without the official assist, such as the pass before the assist or a dummy. On set pieces, "the delivery must make a clear contribution". Only one player per goal gets it. — [bundesliga.com, 2026/27 scoring](https://www.bundesliga.com/en/bundesliga/news/2026-27-fantasy-manager-updated-points-scoring-38329)
- **Verified:** the Indirect assist covers an action that leads to a goal even though the ball is "deflected, blocked or parried", and rebounds off the woodwork. A search snippet called it a long-range bonus, but the article itself says deflections, so the snippet was wrong. — [same article](https://www.bundesliga.com/en/bundesliga/news/2026-27-fantasy-manager-updated-points-scoring-38329)
- **Verified:** a midfielder's assist is now worth 40 points, down from 60. The article names no data provider. It says Fantasy Manager is in the official Bundesliga app only. — [same article](https://www.bundesliga.com/en/bundesliga/news/2026-27-fantasy-manager-updated-points-scoring-38329)
- **Verified (search snippet):** the rules pages exist at fantasy.bundesliga.com, and the official assist there is the final successful pass before a goal. — [Scoring Rules](https://fantasy.bundesliga.com/page/scoring_rules)

### Inferences
- Any data behind the app would sit under the same bundesliga.com/DFL terms as in Question 1, so reading it automatically is just as barred.

### Gaps
- Whether fantasy.bundesliga.com has a web front end with per-player match breakdowns, or JSON behind it. I didn't fetch the scoring rules page in full, and logged-in pages can't be fetched.

## 3. Kickbase, kicker, LigaInsider: readable pages, WhatsApp or Telegram channels, terms

### Takeaway
Kickbase has the best timing (official assists, corrections within 24 hours), but its API is unofficial and needs a login. kicker's robots.txt bans automated reading. LigaInsider allows private use only. I found no WhatsApp or Telegram channel that posts each goal's assister.

### Cited Findings
- **Verified:** Kickbase actions are "tracked live by professional analysts from our data provider Stats Perform". In the Bundesliga and 2. Bundesliga, "goals and assists follow official league statistics". In LaLiga, Stats Perform rates the assists instead. Stats Perform also tags "Assist vs. deflected assist". — [Kickbase help](https://en.help.kickbase.com/help/how-are-points-calculated-in-kickbase)
- **Verified:** Kickbase corrections come live, after the match ("within 24 hours for top leagues") or before final scoring. Final points are set "the day after the last match of the gameweek", and are locked after that. — [Kickbase help](https://en.help.kickbase.com/help/how-are-points-calculated-in-kickbase)
- **Verified (search snippet):** the Kickbase v4 API is documented only by fans, in kevinskyba/kickbase-api-doc (moved from simonsagstetter/kickbase-api-v4-docs). The author says it is not linked to Kickbase and is for personal learning. — [ecosyste.ms entry](https://awesome.ecosyste.ms/projects/github.com%2Fsimonsagstetter%2Fkickbase-api-v4-docs); [kickbaselive client](https://github.com/onpointbtw/kickbaselive)
- **Verified:** kicker.de robots.txt says "The use of robots or other automated means to access this site or to collect or mine data without the express permission … is strictly prohibited". It reserves text and data mining rights, disallows `/kickerapi*`, and blocks ClaudeBot, GPTBot and others completely. — [kicker robots.txt](https://www.kicker.de/robots.txt)
- **Verified:** LigaInsider's terms allow use of the site "ausschließlich zu privaten Zwecken" (private purposes only), and quotes must credit the author. Scraping isn't mentioned. — [LigaInsider AGB](https://ligainsider.de/agb/)
- **Verified (search snippet):** some LigaInsider stats are behind an ad-free subscription at €3.99 a month. — [LigaInsider](https://ligainsider.de/startpage/uebersicht/10/)

### Inferences
- Kickbase in effect republishes the official Bundesliga assist within about a day, so it adds timing but not a different answer on set pieces.
- Reading Kickbase means signing in to an account and calling an unofficial API. Its terms, which I didn't check, almost certainly don't allow that.

### Gaps
- Kickbase's own terms on API use: I didn't fetch them.
- kicker's written terms (as opposed to robots.txt): not found.
- WhatsApp or Telegram channels from kicker, LigaInsider or the Bundesliga that post each goal's assister: searches found none. This is unconfirmed either way.

## 4. Other free or cheap feeds with per-goal assists, and their terms

### Takeaway
Paid sports APIs carry an assist player on goal events, and Sportmonks, the project's current provider, is one of them. I found no free official feed for the Bundesliga. OpenLigaDB couldn't be checked.

### Cited Findings
- **Verified (search snippet):** Sportmonks shows the assister as `related_player_id` on goal events, which can be null if the goal was unassisted. — [Sportmonks events include](https://docs.sportmonks.com/football/tutorials-and-guides/tutorials/includes/events)
- **Verified (search snippet):** SoccersAPI uses `related_player_id` and `related_player_name` for the assister. — [SoccersAPI](https://docs.soccersapi.com/guides/match-events-and-dataset-includes/)
- **Verified (search snippet):** API-Football's events endpoint is `/fixtures/events` with a fixture id. — [Educative course](https://www.educative.io/courses/getting-soccer-data-with-api-football-in-javascript/events)
- **Unverified:** that API-Football events carry an `assist` object, and the size of its free plan. Its pricing page returned 403.
- **Verified (search snippet):** Sofascore's assist is the final touch to the scorer. Boomsports gives no assist on own goals or penalties. — [Sofascore](https://sofascore.helpscoutdocs.com/article/64-goal-assists); [Boomsports](https://intercom.help/boomsports/en/articles/9950354-soccer)
- **Verified (search snippet):** DFB terms (dfb.de) ban automated extraction, but they cover DFB portals, not bundesliga.com. — [DFB Nutzungsbedingungen](https://www.dfb.de/nutzungsbedingungen)

### Inferences
- Sportmonks' goal event plus its corner and free-kick events (by minute) is the likeliest legal route to crediting a corner taker. That is the same approach as the Premier League work, and costs nothing extra if the plan already covers the Bundesliga. Whether the plan covers the Bundesliga is not checked here.
- None of these feeds splits out Goal Created or Indirect assist. They carry only a plain assist, and their own definitions may differ from the league's official one.

### Gaps
- OpenLigaDB: no documentation came up, so I can't say whether it has an assist field (my guess is no, only scorers; unverified).
- How fast Sportmonks sets the assist on a Bundesliga goal, and whether it matches the official assist: untested.
