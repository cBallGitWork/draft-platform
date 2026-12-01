# Wires, international outlets, data widgets and social: minute-by-minute text that tells how a goal was made

Researched 28 Nov 2026 with WebSearch, WebFetch and curl only (no browser). robots.txt files were fetched with a Claude-User agent and parsed; saved copies are in the session scratchpad (`robots/`, `robots2/`, `terms/`). Search-engine coverage of November 2026 Bundesliga, LaLiga and Serie A matches was very thin: searches for the Bremen 3-3 Gladbach, Real Madrid 2-1 Celta, Juventus v Venezia and Atalanta 4-4 Inter gap goals returned only older fixtures, so most non-PL gap goals could not be tested in this lane.

## Which cross-league outlets publish build-up text, and does it beat what we already have?

### Takeaway
The free, robots-open live text found here (Vavel, Sporting Life, LiveScore news, Goal.com live lists) either repeats the Opta-style "Assisted by X" line we already get from Sportmonks or gives less. None told the Dango cross or the Muniz deflection better than the wire-style match reports. The narrative build-up we want sits in wire match reports (PA Media copy) and club reports, all person-only or blocked.

### Cited Findings
**Gap goal tests (PL)**
- Milenković OG 30', Brentford 2-0 Forest, 31 Oct 2026. Vavel's live page (minute updates, US Eastern clock stamps, "Updated October 31, 2026, 12:53 pm ET") said only: "Nikola Milenković sends the ball into his own net, handing Brentford the lead." No cross named. Its Thiago line did name a passer: "Jaidon Anthony provides the assist". Live page put both goals one minute later than the scoreboard (31'/77' vs 30'/76') — [Vavel live](https://www.vavel.com/en-us/soccer/2026/10/31/1277404-brentford-vs-nottingham-forest-live-score-premier-league.html)
- The same OG in wire-style reports (search snippets; Irish News blocks Claude, so not fetched): Ouattara "skipped past Murillo on his way into the Forest penalty area before his low cross from the byline was inadvertently turned into his own net by Milenković" — [Irish News (PA copy, snippet)](https://www.irishnews.com/sport/soccer/igor-thiago-on-target-as-brentford-end-barren-run-by-beating-hapless-forest-5O7A45BV7FL3JGFY2UMBSCEIXU/); same story on [Flashscore news](https://www.flashscore.co.uk/news/thiago-on-target-as-brentford-inflict-more-damage-on-nottingham-forest/W8SPMiiA/) (Flashscore bans scraping, already known). This is the one source type in my lane that named the cross.
- Muniz 83', Fulham 1-1 Newcastle, 7 Nov 2026. LiveScore's news copy (byline Dan Bennett, "Hayters" in the URL slug): "substitute Muniz poked home from close range with the help of a deflection" — no dribbler, no deflecting player named — [LiveScore news](https://www.livescore.com/en/news/football/premier-league/muniz-rescues-point-for-fulham-against-newcastle-following-murphys-stunner-hayters/). Search snippets of other reports named Palacios' cross/pass deflecting off Burn — [Irish News snippet](https://www.irishnews.com/sport/soccer/matthias-jaissle-not-amused-by-slapstick-moment-as-newcastle-draw-at-fulham-KLT5CQM7HFKVBOGWQDKCN5QRIE/), [Sky Sports report (snippet)](https://www.skysports.com/football/fulham-vs-newcastle/report/559538). Note: the Sky snippet says "Palacios"; the task note says Fulham #17 dribbled; I did not verify the shirt number.

**Sporting Life live commentary = Opta's auto text**
- Footer: "Football data provided by" + Opta logo. Lines are the same machine shape as Sportmonks: "Goal! Fulham 2, Newcastle United 0. Tom Cairney (Fulham) left footed shot from outside the box to the top left corner ... Assisted by Harry Wilson following a corner." (24 May 2026 match; the 7 Nov 2026 page was not indexed) — [Sporting Life commentary](https://www.sportinglife.com/football/live/209244/fulham-vs-newcastle-united/commentary)
- Terms: "Data capture including, but not limited to, screen scraping is expressly prohibited." and "Content and data are supplied for personal use." — [Sporting Life terms](https://www.sportinglife.com/terms-and-conditions). robots.txt has no user-agent groups at all (only Host and Sitemaps), so robots allows.
- Search snippets show Opta-style lines on Sporting Life for Serie A too, e.g. "Weston McKennie (Juventus) right footed shot from outside the box is blocked. Assisted by Dusan Vlahovic." (older Venezia v Juventus fixture, not the 22 Nov 2026 one) — [Sporting Life Venezia v Juventus](https://www.sportinglife.com/football/live/192214/venezia-vs-juventus/commentary)

**Goal.com live lists**
- Goal.com runs live blogs as "lists" (e.g. Inter v Atalanta, 14 Mar 2026). Its goal lines were thin: Esposito's goal "aided by a mistake from Carnesecchi"; Krstovic "a tap-in"; minute stamps on some updates only. No passer named — [Goal.com live list](https://www.goal.com/en/lists/inter-v-atalanta-live-1-0-pio-esposito-breaks-the-deadlock/blt18575159cb8b55b8). robots: `User-agent: * / Allow: /` — [goal.com robots](https://www.goal.com/robots.txt). Terms page URL tried (/en-gb/terms-and-conditions) returned 404; terms not read.
- The 22 Nov 2026 Atalanta 4-4 Inter live list was not found by search.

**Wires**
- AP News robots blocks Claude by name: `User-agent: Claude-User / Disallow: /` (also ClaudeBot, anthropic-ai, Claude-SearchBot) — [apnews.com/robots.txt](https://apnews.com/robots.txt)
- Reuters robots: `User-agent: *` then `Allow: /plus/` and `Disallow: /` — [reuters.com/robots.txt](https://www.reuters.com/robots.txt)
- ANSA robots: `User-agent: Claudebot / Disallow: /` (also Claude-Web, anthropic-ai); Claude-User not named, so `*` rules apply (sport paths not disallowed) — [ansa.it/robots.txt](https://www.ansa.it/robots.txt). Not tested for content.
- AFP (afp.com) and EFE (efe.com) robots returned 403 / a JavaScript "Checking search engine crawler" challenge; not fetched further.
- PA Media copy appears free-to-read on Irish News (robots blocks ClaudeBot/anthropic-ai/Claude-Web, `Disallow: /`) and Flashscore news (terms ban scraping). LiveScore news republishes Hayters/Independent copy — [LiveScore news](https://www.livescore.com/en/news/football/premier-league/muniz-rescues-point-for-fulham-against-newcastle-following-murphys-stunner-hayters/). dpa text was not found freely published in this lane.

**Other outlets (robots only, content untested)**
- Sports Mole: robots `*` allows match paths (blocks /fwd/, /go/, /esi/) — [robots](https://www.sportsmole.co.uk/robots.txt); has "live-updates ... _su.html" MBM pages (seen in search: [Sports Mole live](https://www.sportsmole.co.uk/football/live-updates/venezia-vs-juventus_game_19155446_su.html)); 2026 gap-goal pages not found; terms URL tried 404.
- WhoScored robots allows (`*` blocks only /accounts/, /predictions/, /users/) — [robots](https://www.whoscored.com/robots.txt); earlier report: plain requests blocked at the door.
- OneFootball robots allows match paths — [robots](https://onefootball.com/robots.txt); terms "only for your personal use" (earlier report).
- LiveScore robots: `Allow: /`, `Disallow: /api/` — [robots](https://www.livescore.com/robots.txt); terms URL tried 404, terms still unread.
- 365Scores robots disallows `/1*` and `/2*` paths (match ids) — [robots](https://www.365scores.com/robots.txt).
- SofaScore, Eurosport (.com/.co.uk/.de), Stats Perform, L'Équipe: robots.txt itself returned 403 "Access Denied".
- ESPN: `Disallow: /football/commentary`, `/soccer/commentary`, `/football/matchstats` for `*`; `anthropic-ai` fully blocked — [espn.co.uk robots](https://www.espn.co.uk/robots.txt).
- Sky Sports robots disallows `/live-score-centre`; Sky terms ban bots (earlier report).
- Guardian robots: `User-agent: Claude-User` group → `Disallow: /` — [robots](https://www.theguardian.com/robots.txt).
- talkSPORT: `User-agent: * / Disallow: /` — [robots](https://www.talksport.com/robots.txt).
- Yahoo Sports UK: ClaudeBot/Claude-Web/anthropic-ai `Disallow: /`; Claude-User not named — [robots](https://uk.sports.yahoo.com/robots.txt). Its match pages carry commentary (seen in search titles) but untested.
- Telegraph `Allow: /` but paywalled; Football365, 90min, Scotsman, footballwebpages.co.uk, supersport.com robots allow; content untested.
- Germany: kicker, t-online, fussballdaten, NDR, Radio Bremen, Express/KStA block ClaudeBot (Express/KStA name Claude-User too); spox blocks ClaudeBot. Spain: Mundo Deportivo blocks ClaudeBot, sport.es blocks Claude-User. Italy: Corriere dello Sport / Tuttosport `*` blocks `/live/widget/` and `/live/matchcentre/*`; Claude not named. Scotland: Herald names Claude-User in its AI block list; Daily Mail names Claude-User too.

### Inferences
- Every outlet whose live text is machine-made (Sporting Life, Yahoo, likely Sports Mole and Vavel's shot lines) is Opta- or similar-fed, so on a goal where Sportmonks has no assist it will most likely also have none. These add no new names, only a second copy.
- The descriptive sentence we want ("his low cross from the byline was inadvertently turned into his own net") comes from human-written wire match reports, landing within about an hour of full time. They are person-only at best.
- Vavel is the only robots-open live page found with human-ish goal updates, and it was thinner than our feed on the OG.

### Gaps
- Bundesliga, LaLiga, Serie A and Scottish gap goals: no 2026 pages were indexed for any outlet in my lane, so no build-up quotes could be collected for Diks, Dinkçi, Füllkrug, Buchanan, Navarro OG, Espí, Grimaldo, Woltemade, Sučić or Kessié.
- Terms for goal.com, LiveScore, Sports Mole, Vavel (legal notice had no robot/scrape clause) not settled; Vavel's only line found: "©2026 VAVEL.com All Rights Reserved."
- dpa, EFE, AFP, ANSA free text pages: not found or not reachable.

## Data widgets (Opta / Stats Perform, Sportradar): can we embed a provider's play-by-play widget?

### Takeaway
No free route found. Sportradar sells widget licences through sales; Opta's widgets are part of paid Stats Perform contracts. Neither is free.

### Cited Findings
- Sportradar widget docs: "Interested in licensing Sportradar Widgets? Contact our sales team for pricing and licensing options." (search snippet) — [Sportradar widgets docs](https://widgets.media.sportradar.com/docs/index.html)
- Sportradar's publisher terms require showing the widget "as provided" and not editing its code without written consent (search snippet) — [Sportradar widget terms for publishers](https://developer.sportradar.com/sportradar-updates/page/widget-terms-and-conditions-for-publishers)
- Opta's FAQ describes widgets as embeddable modules for live scores and match stats (snippet); no public free-use terms found — [Stats Perform Opta FAQ](https://www.statsperform.com/stats-perform-faqs-opta-brand)

### Inferences
- Even if licensed, an Opta widget would show the same Opta commentary lines as Sporting Life, so it would not fill our gap goals.

### Gaps
- Exact Opta widget prices and terms not public.

## Social, Wikipedia and video

### Takeaway
Reddit is closed to bots; Mastodon and Bluesky are open but no minute-by-minute account with build-up was found; Wikipedia gives scorer and minute only (earlier report).

### Cited Findings
- Reddit robots: `User-agent: *` / `Disallow: /` — [reddit.com/robots.txt](https://www.reddit.com/robots.txt). A search for the Muniz r/soccer goal post returned no Reddit result at all, so even snippets are unavailable.
- mastodon.social robots blocks ClaudeBot (`Disallow: /`) in an AI-bot list; Claude-User is not named, so the `*` group (blocks only /media_proxy/, /interact/, a domain-block API) applies — [mastodon.social/robots.txt](https://mastodon.social/robots.txt). No football MBM account was looked for in depth.
- YouTube robots for `*` disallows `/api/`, `/comment`, `/feeds/videos.xml` — [youtube.com/robots.txt](https://www.youtube.com/robots.txt). Highlight titles name scorers, not build-up (earlier report covers the YouTube player and search API).
- Wikipedia: earlier report — scorer and minute only.

### Inferences
- Social adds speed, not build-up. Bluesky's goalbot.dev (earlier report) is still the only open social feed covering all five leagues.

### Gaps
- Threads robots (301 redirect) not resolved. No free radio/TV commentary transcript source was found in the time allowed.
