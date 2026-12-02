# Check of open_media.md: open APIs, RSS and community text

Second pass by a sceptic, 28 Nov 2026. Re-checked with curl, WebSearch and live robots files only. No browser, no accounts, no keys.

## Verdicts in short

| Source | Verdict | What changed |
|---|---|---|
| Wikipedia | corrected | robots.txt does NOT allow the Action API; Wikimedia's Robot policy does, with limits. Example and "no passer" confirmed. Speed not checkable |
| Sky Sports UK | refuted | Sky's site terms ban bots and scraping "for any purpose" |
| Bluesky | corrected | An active bot network (goalbot.dev) posts goals for all five leagues, often with "Assist: X". The guidelines page exists |
| Guardian Open Platform | confirmed | Free key is non-commercial only; commercial key is priced by use |
| Reddit | confirmed | robots blocks all bots; commercial use needs a separate deal |
| Blocked group | corrected | Google News, BBC, Herald, Scottish Sun, Spiegel stand. Daily Record, Mundo Deportivo, Sportbuzzer, t-online and mastodon.social block ClaudeBot only, not Claude-User or all bots |

## 1. Wikipedia Action API: corrected

- **Free:** confirmed. No key needed.
- **Terms and robots:** the researcher's robots quote is misleading.
  - The only API line the `*` group allows is `Allow: /w/api.php?action=mobileview&`. That action no longer exists: the API answers `"Unrecognized value for parameter \"action\": mobileview."`
  - The same group then says `Disallow: /w/` and `Disallow: /api/`. So the `action=query` calls the researcher used are disallowed by robots.txt. ([robots](https://en.wikipedia.org/robots.txt))
  - Wikimedia's [Robot policy](https://wikitech.wikimedia.org/wiki/Robot_policy) does allow the Action API at a low rate: "If unauthenticated, keep the concurrency of your requests to 1 at a time, and below 5 requests per second overall." For volume it sends commercial users elsewhere: Wikimedia Enterprise "is the preferred choice for commercial, high-volume users of the APIs." The same policy also says "Honor every directive in our robots.txt", so the two documents clash.
  - A path robots.txt does allow is `/wiki/<Title>?action=raw`. I used it for the checks below. The Robot policy's website rules ask for "no query parameters", though.
  - The text licence is CC BY-SA 4.0 (page footer), so reuse needs attribution and share-alike.
- **Names assists or build-up:** confirmed it doesn't. Matches carry only `{{goal|min}}` for each goal. "Assist" turns up only as a season-total table: a column header on Newcastle's page, and a `===Assists===` section on Bayern's.
- **Example:** confirmed. Everton 3–1 Newcastle, EFL Cup, 29 Oct 2026: "Garner {{goal|34}}", "Hackney {{goal|45}}", "Barry {{goal|69}}", "Burn {{goal|88}}". No passer. ([raw](https://en.wikipedia.org/wiki/2026%E2%80%9327_Newcastle_United_F.C._season?action=raw))
- **Leagues:** confirmed for all five. 2026–27 season pages exist with goal marks: Celtic 79, Aberdeen 66, Bayern 90, Real Madrid 81, Inter 75, Brentford 70.
- **Speed:** unverifiable. Edit history is only available through `/w/api.php` or `/api/`, and robots.txt disallows both. The page footer shows only "last edited on 27 November 2026, at 15:05".

## 2. Sky Sports UK: refuted

- **Robots:** quote confirmed. `User-agent: *` has `Disallow: /live-score-centre` and `Disallow: /api/`. There is no Claude group; GPTBot and CCBot are blocked. ([robots](https://www.skysports.com/robots.txt))
- **Terms:** found, and they rule Sky out.
  - The skysports.com/football footer links to [sky.com terms](https://www.sky.com/help/articles/skycom-terms-and-conditions). These "apply to Your use of Sky's websites, platforms, services, products and apps including sky.com (a 'Sky Service')".
  - Clause 2.8: "you may not use any robots, bots, spiders, crawlers, devices, scripts or other data gathering or extraction software ... to access, acquire, copy, monitor, scrape, data mine, or aggregate any Content or any portion of the Sky Service for any purpose". The only way round it is Sky's "express written authorisation".
  - Clause 2.7 limits material to "Your own personal non-commercial home use".
- **Free:** only with Sky's written permission.
- **Names assists, speed, example:** unverifiable. No match page was fetched, because the terms bar it.

## 3. Bluesky public API: corrected

- **Free, no account:** confirmed. `getAuthorFeed`, `getProfile` and `searchActors` work without signing in; `searchPosts` returns 403.
- **Robots:** confirmed: "Crawling the public parts of the API is allowed ... Up to a handful concurrent requests should be ok." ([robots](https://public.api.bsky.app/robots.txt))
- **Guidelines:** corrected, the page is not a 404. The old link redirects to [bsky.network/docs/developer-guidelines](https://bsky.network/docs/developer-guidelines/), which loads. Its rules cover spam ("Generating automated or bulk interactions"), reporting tools, contact details, and "All services must have a method for deleting content a user has requested to be deleted." It has no ban on reading.
- **Leagues:** refuted ("no active account"). The goalbot.dev network posts live today, 28 Nov 2026, as `epl`, `scottish-premiership`, `bundesliga`, `laliga` and `seriea.goalbot.dev`. Its profile calls it a "somewhat experimental live football events bot".
- **Names assists:** refuted ("scorer and score only"). Its goal posts often carry an assist. Real examples:
  - "Callum Wilson 19' — Goal for Brentford. Manchester United 0–1 Brentford. Assist: Dango Ouattara." (2026-11-28T15:22:51Z)
  - "Joel Cotterill 45' — Goal for ST Johnstone. Dundee Utd 1–4 ST Johnstone. Assist: Sam Stanton."
  - "Oihan Sancet 27' — Goal for Athletic Club. Malaga 0–1 Athletic Club. Assist: Nico Williams."
  - Others have none, for example "Sean Longstaff 45' — Goal for Leeds. Leeds 2–0 Coventry."
  - In each bot's last 100 posts, these carried an assist: EPL 5, SPFL 3, Bundesliga 10, LaLiga 2, Serie A 6.
- **Speed:** confirmed, minutes.
  - Wilson's 19th-minute goal: kick-off was posted at 15:02:15 and the goal at 15:22:51, about two minutes later.
  - The researcher's Welbeck example is confirmed. Wikipedia gives a 12:45 kick-off and Welbeck at 14'; the post came at 13:03:49Z, about four minutes later.
- **Caveats:**
  - The assist line looks fed from a data provider, so it is the same official assist that Sportmonks gives, and blank where the feed has none. The upstream source is not stated on anything I read.
  - goalbot.dev's own website robots.txt blocks ClaudeBot, Claude-Web and anthropic-ai, and sets `Content-Signal: search=yes,ai-train=no,use=reference`. I read nothing more from that site.
  - Reusing a third party's relay of someone else's data carries that upstream licence risk.

## 4. Guardian Open Platform: confirmed

- **Access page quotes:** confirmed word for word.
  - Developer key: "This key is for any non-commercial usage ... Up to 1 call per second, Up to 500 calls per day ... Free for non-commercial usage".
  - Commercial key: "Price dependent on usage". So it is not free for a start-up site. ([access](https://open-platform.theguardian.com/access/))
- **Test key:** confirmed, `api-key=test` returns 401 `{"message":"Unauthorized"}`.
- **Website robots:** confirmed. Lines 81–84 put anthropic-ai, ClaudeBot, Claude-SearchBot and Claude-User in a group ending `Disallow: /` (line 102). The header says other uses are not permitted "for any commercial purposes". ([robots](https://www.theguardian.com/robots.txt))
- **Names assists, speed, leagues:** unverifiable.

## 5. Reddit: confirmed

- **Robots:** `User-agent: *` / `Disallow: /`. ([robots](https://www.reddit.com/robots.txt))
- **Data API Terms**, quote confirmed: "If you are interested in using the Data APIs for commercial purposes ... you will need to enter into a separate agreement with Reddit." Also "Reddit reserves the right to charge fees for future use". ([terms](https://redditinc.com/policies/data-api-terms))
- **Match-thread format:** unverifiable first-hand.

## 6. The blocked group: corrected in part

- **Google News RSS:** confirmed. `*` has `Disallow: /`, and no `/rss` allow. A separate group has anthropic-ai, ClaudeBot and Claude-Web with `Disallow: /`.
- **BBC:** confirmed, and stronger than stated.
  - robots.txt blocks ClaudeBot, Claude-Web, anthropic-ai and Claude-SearchBot.
  - The [terms](https://www.bbc.co.uk/usingthebbc/terms-of-use/), section 8, need permission for "Content from bbc.co.uk", "Metadata", and "Anything plucked from our services to develop or train artificial intelligence or to do computer analysis".
- **Herald:** confirmed. Claude-User is in a group ending `Disallow: /` (lines 132–133).
- **Scottish Sun:** confirmed. `User-agent: *` / `Disallow: /`.
- **Spiegel:** confirmed for sport. Claude-User is allowed only on /ausland/, /gesundheit/, /reise/ and similar, then `Disallow: /`.
- **Daily Record, Mundo Deportivo, Sportbuzzer, t-online:** corrected.
  - They block ClaudeBot (some also anthropic-ai and Claude-Web), not Claude-User.
  - Their `*` groups don't block sport pages. Mundo Deportivo blocks only old season paths, such as `/futbol/*/17-18/*`.
  - So the robots test alone doesn't rule out a site bot of our own. Their terms are the real gate, and none were read. t-online's robots states it "expressly reserves the right to use its content for commercial text and data mining (§ 44 b UrhG)", which is a legal opt-out.
- **mastodon.social:** corrected.
  - It blocks anthropic-ai and ClaudeBot under "You are not allowed to use the contents of this website for LLM training".
  - Its `*` group disallows only `/media_proxy/`, `/interact/` and `/api/v1/instance/domain_blocks`.
  - So it is not ruled out by robots for reading. No football source there was found either way.

## What this changes for the panel

- **New lead:** goalbot.dev on Bluesky is free, allowed by robots and live for all five leagues within minutes. It names an assist on some goals.
  - It looks like a relay of an official data feed. On our dubious goals it will most likely be blank, like Sportmonks.
  - Worth one test: compare its assist on our known gap goals with Sportmonks'. Before any reliance, ask its maker (@ajpiano.com) where the data comes from.
- **Sky Sports:** off the list. Its terms ban scripts outright.
- **Wikipedia:** still only a scorer-and-minute cross-check, through `/wiki/<Title>?action=raw` or the Robot policy's rate limits. It is not an assist source.
