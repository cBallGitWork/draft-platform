# Stat sites and open data, terms checked

**Contents:** Which stat sites can a script read for goal build-up, legally and for free? · Is there a free community or open initiative that publishes goal build-up? · Ranked shortlist for the dubious goals panel (stat sites only)

Checked 28 Nov 2026 with curl, WebFetch and WebSearch only. No browser, no accounts, no keys, no bot checks passed. Robots files were read with a plain curl user agent. Where a robots file blocked Claude, the site was not fetched.

## Which stat sites can a script read for goal build-up, legally and for free?

### Takeaway
None of them, for live use. Every site that carries per-goal assists either bans automated reading in writing (Soccerway, ESPN), blocks Claude in robots (worldfootball.net), blocks plain requests with a bot wall (SofaScore, FBref, BeSoccer, WhoScored terms page), is down (Understat), or has no assists on the free tier (football-data.org). The free, open-licence sources (openfootball, StatsBomb open data) have no current-season goal data at all.

### Cited findings

**SofaScore** (sofascore.com; all five leagues)
- A plain request for robots.txt returned HTTP 403 with the body `{"error": {"code": 403, "reason": "Forbidden" }}`, so robots could not be read without getting past a block. Not pursued. — [robots.txt](https://www.sofascore.com/robots.txt)
- The terms page is a JavaScript shell; WebFetch got only the navigation, no clauses. The terms address is /terms-and-conditions. — [terms](https://www.sofascore.com/terms-and-conditions)
- Run by Sofa IT d.o.o., Zagreb (privacy policy names it data controller). — [privacy](https://sofascore.com/no/personvern)
- Many paid scraper vendors (Bright Data, Apify) sell SofaScore scrapers that advertise "CAPTCHA solving" and fingerprinting, which signals SofaScore actively blocks bots. — [Bright Data](https://brightdata.com/products/web-scraper/sofascore)
- Verdict: terms unread; site blocks plain requests at the edge. Not sustainable. Assists/build-up fields not checked.

**WhoScored** (whoscored.com; all five leagues, Opta data)
- robots.txt only disallows /accounts/, /predictions/, /users/ for all agents. — [robots.txt](https://www.whoscored.com/robots.txt)
- The terms page returned HTTP 403 to WebFetch. — [TermsOfUse](https://www.whoscored.com/TermsOfUse)
- The soccerdata library's docs say WhoScored "implements strong protection against scraping using Incapsula", which the library gets round with Selenium (we must not). — [soccerdata FAQ](https://soccerdata.readthedocs.io/en/stable/_sources/faq.rst.txt)
- Verdict: terms unread; bot protection in place. Not sustainable.

**FBref / Sports Reference** (fbref.com; all five leagues incl. Scottish Prem; Opta-sourced assists, post-match)
- robots.txt returned a Cloudflare "Just a moment..." challenge page (HTTP 403). Not pursued. — [robots.txt](https://fbref.com/robots.txt)
- The data-use page returned HTTP 403 to WebFetch. — [data_use](https://www.sports-reference.com/data_use.html)
- Stated rate limit conflicts between copies of the bot-traffic page: one copy (updated 29 May 2024) says 20 requests a minute; another copy lists FBref and Stathead as blocked above ten requests a minute. Blocks last up to a day. Both seen only through search snippets; the live page redirected and was not read. — [aws copy](https://aws.sports-reference.com/bot-traffic.html), [pfref copy](https://static.pfref.com/bot-traffic.html)
- Sports Reference previously withdrew its advanced (Opta) data after a data-agreement dispute (headline only seen). — [Awful Announcing](https://amp.awfulannouncing.com/soccer/sports-reference-pulls-advanced-data-agreement-violation-dispute.html)
- FBref and ESPN disagree on Scottish assist counts (McPake 6 vs 7), from the earlier X report. — [FBref](https://fbref.com/en/comps/40/Scottish-Premiership-Stats)
- Verdict: rate limit exists (10 or 20 a minute), but terms on reuse unread and the site is behind Cloudflare challenges for our requests. Not sustainable as checked.

**Understat** (understat.com; EPL, Bundesliga, LaLiga, Serie A; not Scotland)
- Every page, including /robots.txt, /terms and the EPL league page, returned HTTP 200 with the same 26,719-byte page reading "We will come back soon". The site is down or in maintenance on 28 Nov 2026. — [understat.com](https://understat.com/league/EPL/2026)
- Verdict: unavailable; no robots, no terms readable. Its shot data was known for a "last action" field (cross, rebound etc.), but this could not be checked today.

**worldfootball.net** (all five leagues)
- robots.txt blocks Claude by name: `User-agent: Claude-User` / `Disallow: /`, and the same for ClaudeBot, anthropic-ai and Claude-Web. It also sets `Content-Signal: search=yes,ai-train=no,use=reference` for everyone and disallows `/json/` and `/xml/`. — [robots.txt](https://www.worldfootball.net/robots.txt)
- Verdict: blocked. Not fetched further.

**Soccerway** (soccerway.com; all five leagues)
- Now run by Livesport s.r.o., Prague (the Flashscore company). Terms 2.2: "You may not use the Site for any commercial purpose." 2.9: "no extraction (copying) or utilization (making available to the public) of Database Content". 2.10: you may not "use the content of the website by embedding, aggregating, scraping or recreating it without our express consent". — [terms](https://www.soccerway.com/terms-of-use/)
- robots.txt allows most football paths for `*` (disallows /standings/, /draw/, /newsfeed/). — [robots.txt](https://uk.soccerway.com/robots.txt)
- Verdict: banned in writing. Dead.

**BeSoccer** (besoccer.com)
- robots.txt returned HTTP 403 "Forbidden" to a plain request. Terms not found by search. — [robots.txt](https://www.besoccer.com/robots.txt)
- Verdict: blocked; terms unread. Not sustainable.

**OneFootball** (onefootball.com)
- robots.txt allows match pages (disallows only /admin, /magazine, /network, /wordpress). — [robots.txt](https://onefootball.com/robots.txt)
- Terms page not found (404 at /en/terms-of-service; search found only scraper vendors). — [search result](https://apify.com/abotapi/onefootball-com-scraper)
- Verdict: terms unread. Unknown, not cleared.

**LiveScore.com** (livescore.com)
- robots.txt: `User-agent: *` `Allow: /` but `Disallow: /api/`. Blocks ChatGPT-User from news only; Claude not named. — [robots.txt](https://www.livescore.com/robots.txt)
- Operator: LiveScore Limited, Gibraltar (from its advertising terms). User terms of use not found (404). — [ad terms](https://www.livescore.com/en/terms-advertising-sales/)
- Verdict: its data API path is disallowed in robots; terms unread. Not sustainable.

**365Scores** (365scores.com)
- robots.txt has `User-agent: *` with path rules; Claude not named. Terms URL tried returned a "Page not found" page. A scraper vendor says the site's backend is a public REST API needing no key, which says nothing about permission. — [robots.txt](https://www.365scores.com/robots.txt), [Apify](https://apify.com/crawlerbros/365scores-scraper)
- Verdict: terms unread. Not cleared.

**ESPN, non-commentary pages** (espn.com / espn.co.uk; all five leagues)
- robots.txt: `User-agent: anthropic-ai` `Disallow: /`; for everyone it disallows `/soccer/commentary`, `/soccer/matchstats`, `/soccer/lineups`, `/soccer/video` (and the /football/ equivalents). Claude-User is not named. — [robots.txt](https://www.espn.com/robots.txt)
- site.api.espn.com/robots.txt returns "Access Denied" (HTTP 403). — [api robots](https://site.api.espn.com/robots.txt)
- Disney terms (which cover ESPN) 2.B(x) bar you to "access, monitor, copy or extract the Disney Products using a robot, spider, script, or other automated means", including "web scraping" or "contributing to any collection of data, data set or database"; 2.A: "for your personal, noncommercial use only". — [Disney terms](https://disneytermsofuse.com/english/)
- Disclosure: one request to ESPN's scoreboard endpoint was made before the Disney terms were read; it returned HTTP 200 but nothing was parsed or used.
- Verdict: banned in writing. Dead.

**football-data.org** (free tier)
- Free plan: "10 calls/minute", "12 competitions", "Scores delayed", "Fixtures", "Schedules delayed", "League Tables". "Goal scorers", "Line-ups & Subs" and "Bookings / Cards" start at the "Free + Deep Data" plan, "€29,- /mo". — [pricing](https://www.football-data.org/pricing)
- Free list: Premier League, Bundesliga, Serie A, La Liga (plus others); Scottish Premiership not in the free list. — [coverage](https://www.football-data.org/coverage)
- The match resource does have `goals[].assist` (null on a penalty in the docs example; "Youssouf Koné" as assister on a Troyes goal), but no plan lists assists by name and the free plan has no goals at all. — [match docs](https://docs.football-data.org/general/v4/match.html)
- Unregistered clients get 100 calls a day and only area and competition lists. — [policies](https://docs.football-data.org/general/v4/policies.html)
- Verdict: free tier has no scorers or assists; paid tier is €29/month. Not free.

**openfootball** (github.com/openfootball/football.json)
- Licence is CC0 1.0 (public domain). — [LICENSE](https://raw.githubusercontent.com/openfootball/football.json/master/LICENSE.md)
- 2026-27 folder has de.1, en.1, es.1, it.1 (no Scotland). en.1.json has 380 matches, 0 with goal details; each match carries only round, date, time, teams and ht/ft score (e.g. Arsenal 3-0 Coventry, 21 Aug 2026). Last commit 22 Sep 2026. — [en.1.json](https://raw.githubusercontent.com/openfootball/football.json/master/2026-27/en.1.json)
- Verdict: free and open, but scores only, updated by hand weeks behind. Useless for assists.

**StatsBomb open data** (github.com/statsbomb/open-data)
- Full event data (passes, shots, deflections), so build-up is there. But the league seasons in it are historical: e.g. Premier League 2003/04 and 2015/16, La Liga to 2020/21, Serie A 2015/16 (from its competitions.json). Last repo commit seen 22 Sep 2026. — [competitions.json](https://raw.githubusercontent.com/statsbomb/open-data/master/data/competitions.json)
- Use requires agreeing to a user agreement (LICENSE.pdf, not read: no PDF reader to hand); StatsBomb asks users to credit it and its logo; framed for "research projects and genuine interest in football analytics". — [repo](https://github.com/statsbomb/open-data), [free data](https://statsbomb.com/what-we-do/hub/free-data)
- Verdict: free, but no current seasons. Only useful for testing our assist rules offline, and only if the user agreement allows that.

### Inferences
- The pattern from earlier reports holds: sites with good per-goal data guard it, by terms or by bot walls. Nothing here changes the conclusion that our own Sportmonks feed is the only free, legal machine source.
- Several sites (OneFootball, 365Scores, LiveScore) were not ruled out on terms, only not cleared. Each would need its terms read by a person in a browser before any use.

### Gaps
- SofaScore, WhoScored, FBref (data use), BeSoccer, OneFootball, LiveScore and 365Scores terms text could not be read with allowed tools.
- FBref's current rate limit (10 or 20 a minute) is unconfirmed.
- StatsBomb's user agreement text unread.
- No real goal example could be shown from any stat site legitimately.

## Is there a free community or open initiative that publishes goal build-up?

### Takeaway
None found. The open projects (openfootball, StatsBomb open data) either carry no goal details or carry only past seasons.

### Cited findings
- openfootball 2026-27 carries scores only, no scorers or assists. — [en.1.json](https://raw.githubusercontent.com/openfootball/football.json/master/2026-27/en.1.json)
- StatsBomb open data has no current league seasons. — [competitions.json](https://raw.githubusercontent.com/statsbomb/open-data/master/data/competitions.json)

### Inferences
- A community effort would have to be our own: league members flagging and arguing a doubtful goal, with the admin's hand call as the final word.

### Gaps
- Wikidata/Wikipedia match pages, Reddit match threads and fan wikis were not checked in this pass.

## Ranked shortlist for the dubious goals panel (stat sites only)

1. None usable live. Keep Sportmonks (already paid) plus the admin's hand call.
2. StatsBomb open data: offline rule testing only, after reading its user agreement.
3. openfootball: no value for assists (scores only).
4. To clear by a person reading terms in a browser, low hope: OneFootball, 365Scores, LiveScore.
5. Dead: Soccerway, ESPN (terms ban), worldfootball.net (robots blocks Claude), football-data.org (no free scorers), Understat (down), SofaScore, WhoScored, FBref, BeSoccer (bot walls, terms unread).
