# Scottish Premiership: minute-by-minute and commentary sources that describe goal build-up

Researched 28 Nov 2026 with WebSearch, WebFetch and curl only (no browser). Robots files fetched with curl on 28 Nov. Test round: matchday 14, 21-22 Nov 2026 (matchday 15 is being played today, 28 Nov).

Test gap goals picked from matchday 14:
- **Ryan Naderi 88'/89', Motherwell 1-2 Rangers, 21 Nov.** The Opta-style text logs it as a Moormann own goal; the build-up was a Bouanani shot blocked by Moormann, then Naderi's off-target shot deflected in off Moormann.
- **Alex Oxlade-Chamberlain 33', Celtic 4-1 St Mirren, 21 Nov.** The Opta-style text gives no assist; Yang's low cross took a deflection ("a nick") before it reached him.
- **Killian Phillips penalty 70', same match.** Control case for "penalty won": Calvin Ramsay was fouled by keeper Sam Johnstone.

## 1. Which sources describe how each goal was made (with real quotes)?

### Takeaway
The Opta-fed live commentary on every game (seen on Sporting Life, and the same text Sportmonks carries) names the shot, the block and the fouled player, but it leaves exactly our gap goals blank or calls them own goals. Journalist text (Sky Sports reports, club reports such as St Mirren's) is what explains them, for example "after the Austrian had blocked a shot from Badredine Bouanani". None of the narrative sources may be scripted: every one either blocks Claude in robots.txt or bans scraping and reuse in its terms. So for the Scottish league they are person-only sources for the panel.

### Cited Findings

**Opta auto-commentary (Sporting Life match pages, `sportinglife.com/football/live/{id}/{slug}/commentary`)**
- It covers every Premiership game. All six matchday-14 games seen on its 21 Nov fixtures page had commentary pages, including the smaller clubs (Kilmarnock v Aberdeen, Falkirk v St Johnstone, Dundee v Hearts, Hibs v Dundee United) — [Sporting Life fixtures 21 Nov](https://www.sportinglife.com/football/fixtures-results/2026-11-21)
- About 110 lines per game: 111 on Motherwell v Rangers and 109 on Celtic v St Mirren (counted from the page's embedded JSON) — [Motherwell v Rangers commentary](https://www.sportinglife.com/football/live/231952/motherwell-vs-rangers/commentary); [Celtic v St Mirren commentary](https://www.sportinglife.com/football/live/231881/celtic-vs-st-mirren/commentary)
- **Naderi gap goal.** In time order, the lines are: "Attempt blocked. Badredine Bouanani (Rangers) left footed shot from the right side of the box is blocked." → "Attempt missed. Ryan Naderi (Rangers) left footed shot from the centre of the box misses to the left following a corner." → "Own Goal by Martin Moormann, Motherwell. Motherwell 1, Rangers 2." So the text holds the blocked shot and Naderi's shot, but it scores the goal as an own goal and names no assister — [Sporting Life](https://www.sportinglife.com/football/live/231952/motherwell-vs-rangers/commentary)
- **Oxlade-Chamberlain gap goal.** "Goal! Celtic 1, St. Mirren 0. Alex Oxlade-Chamberlain (Celtic) right footed shot from the centre of the box to the bottom right corner." There is no assist line, and the line before it is a St Mirren attempt. Yang's cross is not mentioned — [Sporting Life](https://www.sportinglife.com/football/live/231881/celtic-vs-st-mirren/commentary)
- **Penalty won (control).** "Penalty St. Mirren. Calvin Ramsay draws a foul in the penalty area." / "Penalty conceded by Sam Johnstone (Celtic) after a foul in the penalty area." / "Goal! Celtic 4, St. Mirren 1. Killian Phillips (St. Mirren) converts the penalty…" — [Sporting Life](https://www.sportinglife.com/football/live/231881/celtic-vs-st-mirren/commentary)
- **Assisted goals (control).** "Goal! Motherwell 1, Rangers 1. Jake Girdwood-Reich (Motherwell) … Assisted by Tom Sparrow with a cross following a corner." / "Emmanuel Fernandez (Rangers) header … Assisted by Kim Min-Su with a cross following a corner." / "Findlay Marshall (Aberdeen) … Assisted by Ayoub Mouloua following a fast break." — [Motherwell v Rangers](https://www.sportinglife.com/football/live/231952/motherwell-vs-rangers/commentary); [Kilmarnock v Aberdeen](https://www.sportinglife.com/football/live/231954/kilmarnock-vs-aberdeen/commentary)
- The site credits Opta: "Football data provided by" above the Opta logo — [Sporting Life terms](https://www.sportinglife.com/terms-and-conditions)
- The same Opta wording appeared on older Sky Sports match pages in search snippets ("Penalty St. Mirren. Samuel Ramos draws a foul in the penalty area"), so Sky's match "live" tab carries the same Opta text — [Sky Sports St Mirren v St Johnstone live](https://www.skysports.com/football/st-mirren-vs-st-johnstone/live/558342) (snippet only; the page loads its commentary by script, so curl got no lines from the Celtic v St Mirren live tab)

**Sky Sports match reports (`skysports.com/football/news/{id}/{slug}`)**
- **Naderi gap goal:** "Naderi's shot from eight yards went in off Martin Moorman after the Austrian had blocked a shot from Badredine Bouanani." Published Sat 21 Nov 2026, 22:18 — [Sky Sports report](https://www.skysports.com/football/news/13610588/motherwell-1-2-rangers-ryan-naderi-strikes-late-to-snatch-scottish-premiership-victory-at-fir-park)
- Same report: "Tom Sparrow sends in Motherwell's first cross and Jake Girdwood-Reich volleys home"; "Emmanuel Fernandez … nodding in from a corner" — [Sky Sports report](https://www.skysports.com/football/news/13610588/motherwell-1-2-rangers-ryan-naderi-strikes-late-to-snatch-scottish-premiership-victory-at-fir-park)
- A search summary of other reports adds: "despite the effort being well off target, Moormann couldn't get out of the way in time, with the ball deflecting past the keeper" (outlet not identified in the snippet) — [search result set incl. Sky/newsbeep](https://www.newsbeep.com/us/925247/)

**Sky Sports live blog (`skysports.com/football/live-blog/{id}/{slug}`)**
- There was a blog for Motherwell v Rangers, headlined "Naderi scores late winner for Rangers vs Motherwell" and stamped 21 Nov 2026 22:23. Its entries load by script: WebFetch got "Sorry, this blog is currently unavailable", and curl got only the headline. I have no entry quotes — [Sky live blog](https://www.skysports.com/football/live-blog/13611162/motherwell-vs-rangers-live-scottish-premiership-score-updates-news-prediction-line-ups-and-how-to-stream)
- A search summary for Celtic v St Mirren carried live-text-style lines: "Hyun-jun Yang beats Declan John and sends in a low cross. It falls to Alex Oxlade-Chamberlain to fire in." and "PENALTY TO ST MIRREN! Johnstone clatters into Ramsay as he comes out to make a save." I could not find the page these came from (an exact-phrase search found nothing), so treat them as unverified. They read like Sky's or BBC's live text — search summary for "Celtic v St Mirren 21 November 2026 report goals" (sources listed: [Celtic FC](https://www.celticfc.com/news/2026/november/21/celtic-to-the-four-against-st-mirren/), [St Mirren](https://www.stmirren.com/news/match-report-celtic-v-st-mirren-21-nov), [Sky](https://www.skysports.com/football/news/13610580/celtic-4-1-st-mirren-scottish-premiership-champions-ease-to-victory-against-buddies), [Dave](https://dave.sport/news/celtic-vs-st-mirren-match-report-november-2026/))

**Club match reports**
- **St Mirren (stmirren.com), Oxlade-Chamberlain gap goal:** Yang beat Declan John and sent a low ball in; "It took a nick before falling for Oxlade-Chamberlain who fired into the net." Penalty: "Phillips pulled a goal back for Saints from the penalty spot after Calvin Ramsay was fouled by Johnstone." Dated 21 Nov 2026, no time given — [St Mirren report](https://www.stmirren.com/news/match-report-celtic-v-st-mirren-21-nov)
- **Celtic (celticfc.com):** report published 21 Nov 2026, 5:11 pm, about 20 minutes after a 3pm game ended. The body loads by script; neither WebFetch nor curl got the goal text — [Celtic FC report](https://www.celticfc.com/news/2026/november/21/celtic-to-the-four-against-st-mirren/)
- **Hearts (heartsfc.co.uk)** posts match reports, for example "match-report-aberdeen-1-0-heart-of-midlothian" (from 2025, not tested for build-up) — [Hearts report](https://www.heartsfc.co.uk/blogs/news/match-report-aberdeen-1-0-heart-of-midlothian)

**Other narrative reports**
- **Dave (dave.sport):** "the full-back sent in a low cross for McCowan, who hit it first time to beat Jacob Chapman"; "St Mirren earned a penalty after Sam Johnstone caught Calvin Ramsay." It gives no detail on the Oxlade-Chamberlain goal ("put Celtic ahead in the 33rd minute"). Published 21 Nov 2026, 18:25 — [Dave report](https://dave.sport/news/celtic-vs-st-mirren-match-report-november-2026/)
- **STV (news.stv.tv)** writes the PA-style report. On the 5 Sep Rangers 1-0 Motherwell game: "The early substitute dispossessed Alex Paulsen as the Motherwell goalkeeper attempted to dribble the ball past him outside his box." Published 5 Sep 2026, 17:32. I did not test it on matchday 14 — [STV report](https://news.stv.tv/sport/naderi-hands-rangers-third-consecutive-victory-as-shankland-off-injured)
- **VAVEL** had a "live score" page with a timeline for Motherwell v Rangers (not fetched) — [VAVEL](https://www.vavel.com/en-us/soccer/2026/11/21/1280079-motherwell-vs-rangers-live-score-scottish-premiership.html)

**SPFL match centre (spfl.co.uk)**
- It embeds Opta widgets, for example `match_summary`, set to show goals and cards. Earlier research found no narrative text there — [SPFL results](https://spfl.co.uk/league/premiership/results) (from the earlier notes, `research_notes/Set piece assist sources beyond X/scottish_premiership.md`)

**BBC Scotland live text**
- Blocked for Claude, so not fetched. Two searches aimed at BBC live text for these games returned no BBC snippet with build-up wording. Earlier notes found BBC pages list "Assists" per goal (an official field) plus prose reports.

### Inferences
- For the Scottish league, the Opta-style line text (which Sportmonks also sells us) will not settle the gap goals. They are exactly the cases Opta logs as own goals or leaves without an assist, for example a deflected cross or a blocked shot that is then deflected in. But the lines before a goal do supply clues our rules can use: "Attempt blocked. Bouanani…" one line before Naderi's shot is the "rebound after a block" pattern.
- A person on the panel gets the answer fastest from the Sky Sports match report (out about 30 minutes after full time on the Rangers game) and the home or away club's report (Celtic's about 20 minutes after full time). The St Mirren report gave the "nick" detail that no other text source carried.
- Sporting Life adds nothing a script could not already get from Sportmonks' commentary, because both are Opta-type text. For a person, it is a quick way to see the line order.

### Gaps
- No quote from the Daily Record, Football Scotland, Scottish Sun, Herald, Glasgow Times, Scotsman, Press and Journal, Evening Times or Premier Sports live blogs for these goals. Searches did not surface their live blogs for matchday 14, and robots files block several of them (below). Whether they describe build-up for every game is unverified.
- No direct quote from Sky's or BBC's live text: the pages load by script or are blocked. The "Yang beats Declan John" lines could not be traced to a page.
- Rangers TV, Celtic TV and the clubs' live text (as opposed to match reports) were not found or tested.
- No reliable dated source for how fast Opta lines appear on Sporting Life. They are live during the match, but the speed was not measured.

## 2. Speed, completeness, access, robots and terms per source

### Takeaway
No narrative Scottish source is SCRIPT-OK. Reach titles (Daily Record, Football Scotland) and the Herald group block ClaudeBot. The Herald and Glasgow Times block Claude-User too, and the Scottish Sun blocks all bots. Sky, Sporting Life and the SPFL leave robots open, but their terms ban bots or scraping. The Scotsman's robots file threatens a £650-per-page charge. Club sites mostly leave robots open, but their terms were not checked.

### Cited Findings
- **Sporting Life:** its robots.txt has only Host and Sitemap lines and no Disallow, so nothing is blocked — [robots](https://www.sportinglife.com/robots.txt). But its terms say "Data capture including, but not limited to, screen scraping is expressly prohibited", "Content and data are supplied for personal use" and "You agree not to use our site for any commercial or business purposes" — [Sporting Life terms](https://www.sportinglife.com/terms-and-conditions). → PERSON-ONLY.
- **Sky Sports:** robots.txt blocks AhrefsBot, CCBot, GPTBot and Yandexbot, but has no Claude rule and only disallows `/football/live-blog-beta10293alsk/` — [robots](https://www.skysports.com/robots.txt). Sky's terms ban "robots, bots, spiders, crawlers … for any purpose" — [Sky terms](https://www.sky.com/help/articles/skycom-terms-and-conditions) (from the earlier report). → PERSON-ONLY.
- **Daily Record and Football Scotland (Reach):** `User-agent: ClaudeBot` / `Disallow: /`, with anthropic-ai and Claude-Web also disallowed. Claude-User is not named, so it falls under `User-agent: *`, which only disallows paths such as `/topics/*` — [Daily Record robots](https://www.dailyrecord.co.uk/robots.txt); [Football Scotland robots](https://www.footballscotland.co.uk/robots.txt). Reach's site terms could not be fetched (reachplc.com refused). → PERSON-ONLY (not cleared for scripts).
- **The Herald and Glasgow Times (Newsquest):** a group that includes ClaudeBot, Claude-SearchBot, Claude-Web, anthropic-ai and (line 132) Claude-User is set to `Disallow: /` — [Herald robots](https://www.heraldscotland.com/robots.txt); [Glasgow Times robots](https://www.glasgowtimes.co.uk/robots.txt). → PERSON-ONLY (fetching is blocked; the site may also be paywalled for readers).
- **The Scottish Sun (News Group):** `User-agent: *` / `Disallow: /` — [robots](https://www.thescottishsun.co.uk/robots.txt). One summary says News Group prohibits automated access and text or data mining — [letsdatascience summary](https://letsdatascience.com/news/publisher-blocks-automated-data-mining-access-a07fca77) (secondary source). → PERSON-ONLY.
- **The Scotsman (Iconic Media Group):** robots allows most paths under `*`, but its header says "Use of this site's content for AI training, dataset creation, or bulk extraction is NOT permitted without written agreement and payment of £650 per page viewed" and "Automated access constitutes acceptance of the contract…" — [robots](https://www.scotsman.com/robots.txt). → PERSON-ONLY; never script it.
- **Press and Journal and The Courier (DC Thomson):** `User-agent: *` / `Disallow:` (nothing disallowed) and no Claude rule — [P&J robots](https://www.pressandjournal.co.uk/robots.txt); [Courier robots](https://www.thecourier.co.uk/robots.txt). Their website terms could not be found (the guessed URL returned 404, and search found only ad and purchase terms) — [DC Thomson sitemap](https://www.dcthomson.co.uk/sitemap/). Not cleared.
- **SPFL:** robots is `User-agent: *` / `Disallow:` — [robots](https://spfl.co.uk/robots.txt). Its terms say reuse without consent "is strictly forbidden" — [SPFL terms](https://spfl.co.uk/pages/terms-of-use) (from the earlier report). → PERSON-ONLY, and it has little build-up text anyway.
- **STV:** `User-agent: *` disallows only `/wp-admin/` on news.stv.tv — [robots](https://news.stv.tv/robots.txt). Terms not checked.
- **Celtic FC:** `User-agent: *` / `Allow: /` / `Disallow: /newsstory/` (the `/news/` reports are allowed) — [robots](https://www.celticfc.com/robots.txt). Rangers.co.uk, Hearts and Hibs have no Claude rule ([Rangers](https://www.rangers.co.uk/robots.txt), [Hearts](https://www.heartsfc.co.uk/robots.txt)). St Mirren's report fetched fine. Club terms were not checked.
- **Premier Sports:** robots.txt answered with a 302 redirect, not followed. Not assessed.
- **Speeds seen:** Celtic report 17:11 after a 15:00 game; Dave 18:25; Sky's Motherwell v Rangers report 22:18 and its live blog stamp 22:23, for an evening game (the kick-off time came from a search summary, about 20:00). Opta lines appear live.

### Inferences
- Verdicts: Sporting Life, PERSON-ONLY; Sky reports and live blog, PERSON-ONLY; club reports, PERSON-ONLY until their terms are read (robots allows them); Daily Record and Football Scotland, PERSON-ONLY; Herald, Glasgow Times, Scottish Sun and Scotsman, PERSON-ONLY with fetching off-limits; SPFL, PERSON-ONLY with little value; P&J and Courier, unresolved (robots open, terms unread).
- The most useful single person link for each Scottish gap goal is the Sky Sports match report, which covers every Premiership game, plus both clubs' reports. The panel should show Sportmonks' Opta lines for the two minutes before the goal next to those links.

### Gaps
- Terms for Reach, DC Thomson, STV and the club sites are unread, so no source here is confirmed SCRIPT-OK.
- Whether Sky Sports writes a report for every Premiership game (all six on matchday 14) was not checked one by one. Sky's fixtures page listed match pages for every fixture: [Sky scores-fixtures](https://www.skysports.com/scottish-premiership-scores-fixtures).
