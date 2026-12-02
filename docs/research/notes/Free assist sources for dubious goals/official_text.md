# Official league, club and broadcaster text

Checked 28 Nov 2026 with curl/WebFetch/WebSearch only; no browser. Test goal used throughout: Newcastle 2-2 Arsenal, PL, Sat 21 Nov 2026, 17:30 UK. Thiaw's 62' goal is the dubious kind: "Dan Burn ... nodded the ball towards goal. A scramble saw Willock's attempt parried by Raya but Thiaw made sure from close range" (club report). Under our rules that is Willock's assist (saved shot, rebound scored).

## 1. League sites (premierleague.com, spfl.co.uk, bundesliga.com, laliga.com, legaseriea.it)

### Takeaway
All five league sites are dead for a script. Four ban it in their terms, and the fifth (laliga.com) limits content to personal, non-commercial use. Their robots files mostly allow crawling, but the terms win. Bundesliga even has a live-ticker RSS, but its robots file itself bans bots by law.

### Cited Findings
- **premierleague.com**: robots.txt has `User-agent: *` with only query-parameter disallows, so match pages aren't blocked ([robots](https://www.premierleague.com/robots.txt)). But the terms say the site "must not be used in any other way, including for commercial purposes, and you may not otherwise reproduce, re-utilise or redistribute it (including, by way of example, creating a database ... that includes material downloaded ... from the Website or App), or frame or deep-link to it ... without our prior written approval." They also allow links "to the home page only" ([PL terms](https://www.premierleague.com/en/terms-and-conditions)). Verdict: killed. Even a deep link from our panel to a PL match page needs approval, on the letter of the terms. Not fetched: the match centre and its pulselive data API.
- **spfl.co.uk**: robots.txt is `User-agent: * / Disallow:` (allow all) ([robots](https://spfl.co.uk/robots.txt)). The terms allow downloads only "for your own private and personal use. Any other reproduction, modification or republication in any form or by any means, via the internet or otherwise without the prior written consent of the Scottish Professional Football League is strictly forbidden" ([SPFL terms of use](https://spfl.co.uk/pages/terms-of-use)). Its match data is Opta widgets on the SPFL's licence (earlier report). Verdict: killed.
- **bundesliga.com**: robots.txt names ClaudeBot, Claude-SearchBot, anthropic-ai and others with `Allow: /`. It also lists `Sitemap: https://www.bundesliga.com/rss/en/rss-liveticker.rss` (an English live-ticker RSS) and a German one. The same file carries a legal reservation: "Pursuant to Section 44b (3) UrhG ... Any automated programmes, applets, bots or similar technologies must not be used to access, analyse or download the content distributed under this domain or any subdomain" ([robots](https://www.bundesliga.com/robots.txt)). The earlier report found the same ban in the Rechtliche Hinweise. Verdict: killed, despite the RSS. I did not fetch the RSS, because the reservation forbids bot access.
- **laliga.com**: robots allows `/partido/*` with `Crawl-delay: 30` ([robots](https://www.laliga.com/robots.txt)). The legal notice says: "Los Contenidos a los que el Usuario acceda a través de la Web son para su uso personal y no comercial" (contents are for personal, non-commercial use). It also says the user "únicamente puede utilizar el material ... para su uso personal y privado, quedando prohibido su uso con fines comerciales" (personal and private use only, commercial use banned) ([aviso legal](https://www.laliga.com/aviso-legal/legal-web)). It has no explicit anti-bot clause. The live commentary adds "Asistencia de X" after most goals, but skipped a corner goal (Diomande at Racing) (earlier report, [laliga.com match](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-r-racing-club-real-madrid-11)). Verdict: grey to no. Reading it for our site's panel is arguably commercial use; there is no feed, and a 30-second crawl delay.
- **legaseriea.it**: robots allows `/` ([robots](https://www.legaseriea.it/robots.txt)), but the terms ban "data mining, robot" and data extraction (earlier report, [Lega terms](https://www.legaseriea.it/terms-and-conditions)). Verdict: killed.

### Inferences
- The league sites carry Opta-grade text (laliga.com's "Asistencia de"), but they have the same blanks as our feed, and their terms close them anyway. They add nothing Sportmonks lacks.

### Gaps
- No real goal example was taken from premierleague.com, bundesliga.com or legaseriea.it. Their terms or robots reservations forbid automated reading, so I didn't fetch match data.
- I found no official "open data" offer from the DFL/Bundesliga or LaLiga for live or current-season events. Search budget ran out before I could confirm either way. Treat this as unconfirmed, not as "none exists".

## 2. Broadcasters (Sky Sports live text, DAZN)

### Takeaway
Sky Sports' robots file lets ordinary bots, Claude included, read match and report pages; it blocks only `/api/`, `/live-score-centre` and named AI crawlers (GPTBot, CCBot). But the minute-by-minute text isn't in the page: it loads by script. The fixed text that is there (key moments, report) doesn't name build-up, and once contradicted the club. Sky's website terms weren't found. DAZN blocks `/highlight/` in robots.

### Cited Findings
- Sky robots.txt: `User-agent: *` with `Disallow: /api/`, `Disallow: /live-score-centre`, `Disallow: /hub/`. `GPTBot` and `CCBot` are `Disallow: /`. No Claude entry ([robots](https://www.skysports.com/robots.txt)).
- **Sky match page, real example**: https://www.skysports.com/football/newcastle-united-vs-arsenal/8698813886964344232 (fetched 28 Nov). Its "key moments" read "49: GOAL! Barnes equalises after Martin Odegaard's error" and "62: GOAL! Thiaw completes a stunning turnaround, firing Newcastle into a 2-1 lead." There is no passer, rebound or corner, and the scorers are listed as "H Barnes (49') M Thiaw (62')" ([Sky match](https://www.skysports.com/football/newcastle-united-vs-arsenal/8698813886964344232)).
- The Sky live blog's JSON-LD (`LiveBlogPosting`) held only the last 10 updates, all post-match quotes. Their times ran 19:36-20:13 UTC, and "Report: Madueke rescues point for Arsenal at Newcastle" came at 20:01, about 34 minutes after full time. The goal entries load by script, and I didn't chase them ([Sky live blog](https://www.skysports.com/football/live-blog/13610880/newcastle-vs-arsenal-live-premier-league-match-updates-free-highlights-news)).
- Sky's Barnes line ("after Martin Odegaard's error") differs from the club's ("William Osula gained possession high up the field ... finding the run of Barnes") ([NUFC report](https://www.newcastleunited.com/en/news/arsenal-h-report-26-27)).
- Sky terms: footer links to https://www.sky.com/help/articles/skycom-terms-and-conditions, which rendered as headings only; skysports.com/terms-and-conditions returns 404 ([Sky terms page](https://www.sky.com/help/articles/skycom-terms-and-conditions)).
- DAZN robots: `Disallow: /app/`, `/amp/`, `/highlight/`, `/*?` ([robots](https://www.dazn.com/robots.txt)). DAZN content sits behind a subscription. Terms not checked.

### Inferences
- Sky covers PL and SPFL (and some others) and names scorers fast. But for the goals we care about, its quick text is vaguer than the club's, and it can disagree. Low value for the panel, and the terms are unknown.

### Gaps
- Sky's skysports.com usage terms (their text wasn't reachable). Sky's live-commentary data source (loaded by script; it may sit under the disallowed `/api/`). DAZN terms.

## 3. Club websites (match reports, live blogs, RSS)

### Takeaway
Club match reports are the best official text found. They name the build-up in plain words, rebounds and corners included, and appear at or near full time. Newcastle's robots file allows all bots. But the clubs' website-use terms weren't found, and coverage means about 96 different sites and layouts across five leagues.

### Cited Findings
- **Real example, the Thiaw goal**: "Dan Burn - captain on his 200th appearance ... was left unmarked from a corner and nodded the ball towards goal. A scramble saw Willock's attempt parried by Raya but Thiaw made sure from close range. There was a VAR check for a potential offside, but it was cleared." Barnes: "William Osula gained possession high up the field and took his time before finding the run of Barnes." Eze: "finishing well after being slipped in by Kai Havertz." The JSON-LD `datePublished` is 2026-11-21T19:27:00Z, the same minute as the club's full-time Bluesky post ([NUFC report](https://www.newcastleunited.com/en/news/arsenal-h-report-26-27)).
- Newcastle robots: `User-Agent: * / Allow: /` with a sitemap ([robots](https://www.newcastleunited.com/robots.txt)). Its /en/terms page links only ticketing, streaming and hospitality terms; no website-use terms were found ([NUFC terms index](https://www.newcastleunited.com/en/terms)).
- Other clubs' robots: Arsenal `Allow: /` except search and auth paths ([robots](https://www.arsenal.com/robots.txt)). Celtic `Allow: /` but `Disallow: /newsstory/`, `/newsroom/`, `/stories/`, and it publishes a `googlenews.xml` feed ([robots](https://www.celticfc.com/robots.txt)). Rangers' robots blocks only admin and search paths ([robots](https://www.rangers.co.uk/robots.txt)). Real Madrid blocks `/*.json$` ([robots](https://www.realmadrid.com/robots.txt)). Inter allows all ([robots](https://www.inter.it/robots.txt)). FC Bayern's robots.txt returned HTTP 403 to curl ([fcbayern.com](https://www.fcbayern.com/robots.txt)).

### Inferences
- For a "dubious goals" panel, the club report of the scoring side is the most likely official text to name the rebound or corner. A human-in-the-loop design fits within these robots files: store the report link and a short quote, never copy the article. Whether each club's terms allow even that is unverified.
- Club reports are written by the club's media team, not an official scorer. They are evidence, not a ruling.

### Gaps
- Website-use terms for any club (not found for Newcastle). How many of the ~96 clubs publish same-night English or local-language reports in a findable spot. Whether reports exist as RSS (only Celtic's googlenews.xml was seen).

## 4. Official club and league social posts (Bluesky, X, Threads)

### Takeaway
Bluesky is the one official social source a script may read for free. Its robots file and API say crawling the public API is allowed. Newcastle's verified account posted each goal within about 1-2 minutes, two of them with the goal clip. But the posts don't name the passer, and few clubs or leagues are active there. X returns 402 (earlier report). Threads wasn't checked.

### Cited Findings
- public.api.bsky.app robots: "Crawling the public parts of the API is allowed. HTTP 429 ('backoff') status codes are used for rate-limiting. Up to a handful concurrent requests should be ok." and `User-agent: * / Allow: /` ([API robots](https://public.api.bsky.app/robots.txt)). The bsky.app robots says the same, pointing bulk users to the AT Protocol firehose ([bsky.app robots](https://bsky.app/robots.txt)). No key or account is needed for `app.bsky.feed.getAuthorFeed`.
- **Real example**: `newcastleunited.com` (verification "valid"), 21 Nov 2026 UTC, with kick-off at 17:30. "Goal. Eze. [0-1] 33'" came at 18:03:04, text only. "HARVEY BARNEEEEESSSSSSSSS!!!!!!" came at 18:36:48 with an embedded video. "OHHHHHHHHHHH YESSSSSSSSSSSSSSSSS!!!!!!!!!!!!!!" (Thiaw) came at 18:49:41 with video. "Arsenal are level. [2-2] 78'" came at 19:05:12. Full time came at 19:27:06 ([Bluesky API feed](https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=newcastleunited.com&limit=100)). None names a passer.
- Searching actors found these accounts. "spflofficial.bsky.social" (SPFL) had 0 posts. "seriea.bsky.social" describes itself as "Il profilo non ufficiale" (the unofficial profile). "bundesliga-en.bsky.social", "skysportspl.bsky.social" and "celticfc.bsky.social" had 0 posts. "officialfpl.bsky.social" is "Unofficial ... automatically reposting 'OfficialFPL'", with its last post on 29 Nov 2024 ([searchActors](https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors?q=SPFL)).
- X: every page returned HTTP 402 to scripts (earlier report, "Fantasy assist accounts on X").

### Inferences
- The Bluesky clip is the most useful find for the "VAR" step. An official, free, legally readable video of the goal is posted within about 2 minutes, well before YouTube highlights (20 min to 2.5 h). An admin could watch it in the panel through Bluesky's own embed, without rehosting it. Coverage is the catch: probably a minority of the 96 clubs.

### Gaps
- Bluesky's developer guidelines page returned 404 at bsky.social/about/support/developer-guidelines, so I only quote the robots text. The ToS still needs reading before building.
- How many clubs in the five leagues post goals on Bluesky (only Newcastle checked). Threads' API needs an app and token, and wasn't checked.

## Ranked shortlist for the panel (official text only)

1. **Club Bluesky goal posts (with clip)**, via the public AT Protocol API. Free, allowed by robots, about 1-2 minutes after the goal. Names no passer, but the clip lets the admin check by eye. Coverage is thin.
2. **Club match reports**: link plus short quote, read by a person or matched by script on the minute or scorer. Best build-up wording (the Thiaw rebound named), out by full time. Robots usually allow it; terms not found, so check per club before automating.
3. **Sky Sports match page**: robots allows it, and scorers appear fast. Build-up text is vague or contradictory, and the terms are unknown. Low value.
4. **laliga.com commentary**: names "Asistencia de" but misses the hard goals; personal-use-only terms. No.
5. **premierleague.com, spfl.co.uk, bundesliga.com (incl. live-ticker RSS), legaseriea.it**: terms ban it. Killed.
