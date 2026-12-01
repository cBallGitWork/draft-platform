# Open APIs, RSS and community text as free assist sources

Checked 28 Nov 2026 with curl and WebSearch only. No browser, no accounts, no keys. Robots files fetched live; the lines quoted are as served that day.

## Q1. Which open APIs, RSS feeds and community sources allow automated use, and what do they say about build-up?

### Takeaway
None of the sources in this scope gives a usable, terms-friendly assist for the dubious goals. The two that allow scripts (Wikipedia's API, Bluesky's public API) carry scorer and minute only, never the passer. The ones with rich build-up text (Guardian minute-by-minute, Reddit match threads, regional papers' live blogs) are shut by robots rules, a non-commercial licence or a closed API.

### Cited Findings

**Guardian Open Platform (content.guardianapis.com)**
- Two key types. Developer: "This key is for any non-commercial usage of the content, such as student dissertations, hackathons, nonprofit app developers. Up to 1 call per second. Up to 500 calls per day ... Free for non-commercial usage." Commercial: "for all use cases by commercial enterprises and developers wishing to utilise Guardian journalism in any manner. In addition to app development and publishing content on third party sites ... Price dependent on usage." — [Guardian Open Platform access](https://open-platform.theguardian.com/access/)
- A copy of the terms quoted in search says content may be shown to end users "strictly for their personal and non-commercial use only"; a forum user reads section 6(g) as banning "machine learning, text mining, and data analysis" with API content (secondary, not read first-hand). — [inkl copy of terms](https://www.inkl.com/news/terms-and-conditions-585d930a-46a2-4889-90d0-cf075865e192); [guardian-api-talk](https://groups.google.com/g/guardian-api-talk/c/-f0In1lD_7E)
- The terms page itself sits on theguardian.com, whose robots file lists `User-agent: Claude-User` (with ClaudeBot, Claude-SearchBot, anthropic-ai) in a blocked group, and opens with: "Any other uses are not permitted, incl. but not limited to: for large language models (LLMs), machine learning and/or artificial intelligence-related purposes ... and/or for any commercial purposes." So the terms page and all live blogs were not fetched. — [theguardian.com/robots.txt](https://www.theguardian.com/robots.txt)
- The public demo key `api-key=test` now returns HTTP 401 `{"message":"Unauthorized"}` (tried on a football minute-by-minute search), so no real example could be pulled without registering a key. — [content.guardianapis.com/search](https://content.guardianapis.com/search)
- Leagues: no source found on which leagues get minute-by-minute; the task background says mainly big PL games. Not verified.

**Reddit (r/soccer goal posts and match threads)**
- www.reddit.com/robots.txt: `User-agent: *` / `Disallow: /`. Not fetched. — [reddit robots.txt](https://www.reddit.com/robots.txt)
- Data API Terms: "If you are interested in using the Data APIs for commercial purposes, research in excess of rate limits, or for any use that is not expressly permitted under the Data API Terms, then you will need to enter into a separate agreement with Reddit." Also bans using data to "derive revenues ... unless there is express written approval from Reddit", and "Reddit reserves the right to charge fees for future use". — [Reddit Data API Terms](https://redditinc.com/policies/data-api-terms)
- Since the Responsible Builder Policy (Nov 2025), a Reddit admin wrote that "self-service access to Reddit's public data API will be closed" and every builder must "request approval before gaining access"; reviews aim for "a 7 day turnaround" (mirrored r/redditdev post). — [r/redditdev mirror](https://r.datuan.dev/r/redditdev/comments/1oug31u/introducing_the_responsible_builder_policy_new/noc31sg)
- Match threads' event list is headed "MATCH EVENTS | via ESPN", with "Goal!" lines followed by an "Assisted by" sentence (seen on third-party mirrors, not first-hand). — [r/soccer match thread wiki mirror](https://r.datuan.dev/r/soccer/wiki/matchthreads)

**Bluesky (public AppView API; firehose / Jetstream)**
- public.api.bsky.app/robots.txt: "Crawling the public parts of the API is allowed. HTTP 429 ("backoff") status codes are used for rate-limiting. Up to a handful concurrent requests should be ok." `User-agent: *` / `Allow: /`. — [public.api.bsky.app/robots.txt](https://public.api.bsky.app/robots.txt)
- `app.bsky.feed.searchPosts` without sign-in returned HTTP 403; `app.bsky.actor.searchActors` and `app.bsky.feed.getAuthorFeed` worked with no account. — [public API](https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=goalgate79.bsky.social)
- Real example: @goalgate79.bsky.social ("Just goals ... Instant goals. Every match.") posted "GOAL: WELBECK OPENS THE SCORING FOR BRIGHTON!!! Brighton 1-0 Liverpool" at 2026-03-21T13:03:49Z. Scorer and score only, no assist and no minute; its last post was 21 Mar 2026 ("Follow on @thread"), so it has gone quiet. @bundesliga.bsky.social ("Generated feed based on Bundesliga scores") posts only the day's fixtures each morning. @laligaextra last posted Jan 2025. — [goalgate79 feed](https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=goalgate79.bsky.social), [bundesliga.bsky.social feed](https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bundesliga.bsky.social)
- Bluesky's docs say "funded projects and organizations depending on the firehose" should pay infrastructure providers or run their own Relay; Jetstream is not formally part of the protocol. The full developer guidelines page now redirects to bsky.network and returned "Page Not Found", so no first-hand quote on commercial reuse. — [Jetstream blog](https://docs.bsky.app/blog/jetstream); [developer guidelines (moved)](https://docs.bsky.app/docs/support/developer-guidelines)
- Commercial use of Bluesky trademarks needs prior written permission (search summary). — [Bluesky trademark policy](https://bsky.social/about/support/trademarks)

**Mastodon**
- mastodon.social/robots.txt blocks `anthropic-ai` and `ClaudeBot` from everything. Each instance sets its own rules. — [mastodon.social/robots.txt](https://mastodon.social/robots.txt)

**Wikipedia / Wikidata**
- en.wikipedia.org robots: the `*` group allows `/w/api.php?action=mobileview&` and `/api/rest_v1/`; no Claude-named block found. The Action API was read with a descriptive User-Agent. — [en.wikipedia.org/robots.txt](https://en.wikipedia.org/robots.txt)
- Real example: "2026–27 Newcastle United F.C. season", EFL Cup v Everton (29 Oct 2026, 3–1) lists "Garner {{goal|34}}", "Hackney {{goal|45}}", "Barry {{goal|69}}", "Burn {{goal|88}}": scorer and minute, no assister. The page's only "assist" is a season-total Assists column header. The Premier League 2026–27 article has zero mentions of "assist". — [Wikipedia API: Newcastle season](https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=2026%E2%80%9327_Newcastle_United_F.C._season)
- Edit speed: Newcastle's article was edited "/* Matches */ round 11" at 2026-11-21T21:09Z, and match and results edits ran 19:27–19:29Z that day: same evening, by volunteers, with no timing guarantee. — [revision history via API](https://en.wikipedia.org/w/api.php?action=query&prop=revisions&titles=2026%E2%80%9327_Newcastle_United_F.C._season&rvprop=timestamp|comment|user&rvlimit=12&format=json)

**Google News RSS**
- news.google.com robots: `User-agent: *` `Disallow: /`, with only home, topics, publications and stories allowed (no `/rss`), and a separate group for `anthropic-ai`, `ClaudeBot`, `Claude-Web`: `Disallow: /`. Not fetched. — [news.google.com/robots.txt](https://news.google.com/robots.txt)

**BBC (extends the earlier report, which said BBC's terms were unchecked)**
- www.bbc.co.uk/robots.txt blocks `ClaudeBot`, `Claude-Web`, `anthropic-ai` and `Claude-SearchBot` from all paths (`Disallow: /`). The BBC match-page "Assists" block from the earlier report therefore fails the robots test before its terms come in. — [bbc.co.uk/robots.txt](https://www.bbc.co.uk/robots.txt)

**Regional papers (robots only; terms pages mostly unreachable)**
- Scotland: Daily Record blocks `ClaudeBot`, `anthropic-ai` and `Claude-Web` with `Disallow: /` ([robots](https://www.dailyrecord.co.uk/robots.txt)). The Herald lists `anthropic-ai`, `Claude-Web`, `ClaudeBot` and `Claude-SearchBot` in a blocked group ([robots](https://www.heraldscotland.com/robots.txt)). The Scottish Sun blocks everyone: `User-agent: *` `Disallow: /` ([robots](https://www.thescottishsun.co.uk/robots.txt)). The Scotsman and the Press and Journal have no Claude block in robots, but the Scotsman terms page returned 403 and P&J terms weren't read ([Scotsman robots](https://www.scotsman.com/robots.txt), [P&J robots](https://www.pressandjournal.co.uk/robots.txt)).
- Germany: Spiegel blocks `Claude-User`, `Claude-SearchBot`, `Claude-Web`, `ClaudeBot` ([robots](https://www.spiegel.de/robots.txt)). Sportbuzzer blocks `ClaudeBot` ([robots](https://www.sportbuzzer.de/robots.txt)). t-online.de (which runs live tickers for PL games) blocks `ClaudeBot` and states: "t-online.de expressly reserves the right to use its content for commercial text and data mining (§ 44 b UrhG)" ([robots](https://www.t-online.de/robots.txt)). Sport1 has no Claude block; its terms page URL guessed returned 404 ([robots](https://www.sport1.de/robots.txt)).
- Spain: Mundo Deportivo blocks `ClaudeBot` ([robots](https://www.mundodeportivo.com/robots.txt)). Sport.es has no Claude block; terms not read ([robots](https://www.sport.es/robots.txt)).
- Italy: Corriere dello Sport, Tuttosport and Sky Sport Italia have no Claude block in robots; terms not read ([CdS](https://www.corrieredellosport.it/robots.txt), [Tuttosport](https://www.tuttosport.com/robots.txt), [Sky Sport](https://sport.sky.it/robots.txt)).
- UK: Sky Sports has no Claude block, but disallows `/live-score-centre` and `/api/` for all bots; its website terms weren't found by search ([robots](https://www.skysports.com/robots.txt)). Sky is the SPFL's exclusive live broadcaster in the UK ([Sky Sports](https://www.skysports.com/football/news/11781/13449401/scottish-premiership-games-involving-celtic-rangers-hearts-hibs-aberdeen-st-mirren-dundee-utd-dundee-on-sky-sports)).
- Like sites ban scraping in writing: Squawka bars "any automated system or software to extract data from this website for commercial purposes"; Soccerway bars "scraping" without consent (search summaries). — [Squawka](https://www.squawka.com/en/?p=1078153); [Soccerway terms](https://gh.soccerway.com/terms)

### Inferences
- Speed after a goal: Bluesky goal posts came within minutes (going by the post time of a lunchtime kick-off), and Wikipedia edits within hours. Neither names the passer, so speed doesn't help the panel.
- Reddit match threads and ESPN-relay bots copy the same official (Opta-style) assist that Sportmonks already gives. They would be blank on exactly the goals we care about, even if access were allowed.
- The Guardian developer key is free only for non-commercial use. A start-up fantasy site showing the evidence to users is most likely "app development ... by commercial enterprises", which means the paid key (usage-priced, so not free under Craig's rule). Treat it as not usable unless the site is clearly non-commercial and Guardian agrees.
- Most of the robots-allowed regional sites (Scotsman, P&J, Sport1, Sport.es, Corriere dello Sport, Tuttosport, Sky Sport Italia, Sky Sports UK) are allowed by robots only. Their terms are the real test, and similar sites ban scraping in writing. None should be built on before its terms are read.
- The only lawful way to use the human-written build-up text these outlets publish is written permission. For a ~80-team site, asking one outlet per league (e.g. Sky Sports for PL and SPFL) is more realistic than reading many.

### Gaps
- Guardian: exact terms text (on a Claude-blocked domain), which leagues get minute-by-minute, and a real example. The demo key no longer works and registering a key was out of bounds.
- Reddit: no first-hand look at a 2026-27 r/soccer goal post or match thread (robots blocks all bots); format known only from mirrors.
- Bluesky: full developer guidelines text (page moved, 404), and whether any active account posts assists for our five leagues. Post search needs sign-in.
- Mastodon: no football goal bots looked for on other instances.
- Terms of Sky Sports, Scotsman, P&J, Sport1, Sport.es, Corriere dello Sport, Tuttosport and Sky Sport Italia: not read (pages not found or 403). Whether their live text names the passer or the extras is also unverified.
- RSS feeds that allow reuse: none found. The Guardian, BBC and Google News all block Claude in robots.
- SofaScore and WhoScored terms: outside this scope, still unchecked.

## Q2. Ranked shortlist for the dubious goals panel (this scope only)

### Takeaway
Nothing here belongs in the panel as an assist source. At most, Wikipedia's API can cross-check scorer and minute. The next step worth doing is reading Sky Sports' terms, or writing to ask.

### Cited Findings
- 1. Wikipedia Action API: free, allowed, scorer and minute only, edits within hours. Use it only to cross-check a goal's scorer and minute. — [Wikipedia API example](https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=2026%E2%80%9327_Newcastle_United_F.C._season)
- 2. Sky Sports UK (PL, SPFL): allowed by robots except `/live-score-centre` and `/api/`. Terms unread, so this is a lead to check, not a source. — [robots](https://www.skysports.com/robots.txt)
- 3. Bluesky public API: allowed and free. No assists, and the goal accounts found have gone quiet. — [robots](https://public.api.bsky.app/robots.txt)
- 4. Guardian Open Platform: free only for non-commercial use (1/s, 500/day), and its website blocks Claude-User. — [access](https://open-platform.theguardian.com/access/)
- Ruled out: Reddit ([robots](https://www.reddit.com/robots.txt), [terms](https://redditinc.com/policies/data-api-terms)), Google News RSS ([robots](https://news.google.com/robots.txt)), BBC ([robots](https://www.bbc.co.uk/robots.txt)), Daily Record, Herald, Scottish Sun, Spiegel, Sportbuzzer, t-online, Mundo Deportivo, and mastodon.social (robots, above).

### Inferences
- Within this scope, the panel's evidence has to come from what we already own: the Sportmonks event timeline and commentary, plus the YouTube "VAR" check by hand from earlier work. Open text sources add nothing the panel can lawfully show today.

### Gaps
- Whether Sky Sports' commentary names the build-up for the gap goals (own goals after a cross, deflections). No page was fetched to check.
