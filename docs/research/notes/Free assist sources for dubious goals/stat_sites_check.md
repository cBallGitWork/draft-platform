# Skeptic check: stat sites and open data

Checked 28 Nov 2026 with curl, WebFetch and WebSearch only. No browser, no accounts, no keys, no bot checks passed. Plain curl user agent. Raw files kept in the session scratchpad (`chk/`).

Disclosure: I fetched OneFootball's terms page at static.onefootball.com once before reading that host's robots.txt, which says `User-agent: *` / `Disallow: /`. One legal page, read once, not fetched again.

## Verdicts

| # | Source | Verdict | What changed |
|---|---|---|---|
| 1 | Sportmonks + admin hand call | confirmed (assist field); speed and "only legal route" not re-checked | none |
| 2 | StatsBomb open data | corrected | User agreement read: bars commercial use; asks for registration |
| 3 | openfootball | corrected | Auto-updated, not by hand; stale since 22 Sep (50 of 380 scores) |
| 4 | OneFootball / 365Scores / LiveScore | corrected | OneFootball terms found and ban it; LiveScore terms page exists but is unreadable |
| 5 | FBref | corrected | Opta advanced data pulled Jan 2026; data-use page says no tools built on scraped data |
| 6 | SofaScore / WhoScored / BeSoccer | confirmed | WhoScored now behind Cloudflare, not Incapsula |
| 7 | Understat | confirmed | none |
| 8 | football-data.org | confirmed | none |
| 9 | Soccerway | confirmed | robots also disallows /live/ |
| 10 | ESPN | confirmed | none |
| 11 | worldfootball.net | confirmed | none |

## Evidence

### 1. Sportmonks (already paid) — confirmed, partly
- Assists: the events include has `related_player_id`, described as "Assist provider (can be null if unassisted)". The docs' example is a Grimaldo goal with `related_player_name: "Christian Kofane"`, 23rd minute, 1-0. — https://docs.sportmonks.com/football/tutorials-and-guides/tutorials/includes/events
- "Already paid": from the project's own records, not re-checked.
- Unverifiable here: the "Live" speed claim, and that it is "the only legal machine route" (a negative; this pass found nothing that contradicts it).

### 2. StatsBomb open data — corrected
- Free: yes. Files download from raw.githubusercontent.com with no key.
- Terms: the user agreement (LICENSE.pdf, "last updated 8 September 2023") was readable. The researcher had not read it. It is tighter than "aimed at research, credit required":
  - 1.2.2: the user may not "commercially exploit the data or any analysis derived from the use of the Service".
  - 1.2.1: may not "distribute, reproduce, sell or in any way provide the data to any external or third party".
  - 1.4: any published analysis must carry the StatsBomb logo.
  - 2.2: "asks that all Users provide details of their personal information (name and email address only) before they access the Service". That is a registration step, which our rules (no accounts) avoid.
  - https://raw.githubusercontent.com/statsbomb/open-data/master/LICENSE.pdf
- Effect: offline testing of our assist rules inside the product is arguably commercial use (1.2.2) and needs registration first (2.2). Not cleared for us without Craig's call; at best a personal-research use.
- Leagues: confirmed past seasons only. competitions.json has no 2026 season. Present: PL 2003/04 and 2015/16; La Liga 1973/74 and 2004/05 to 2020/21; Serie A 1986/87 and 2015/16; 1. Bundesliga 2015/16 and 2023/24 (the researcher missed 2023/24). No Scottish Premiership. — https://raw.githubusercontent.com/statsbomb/open-data/master/data/competitions.json
- Real example (names the assist and the build-up): Newcastle 1-1 Aston Villa, 19 Dec 2015 (match 3754136). Coloccini scores at 37'; the shot's key pass is Siem de Jong's low pass, flagged `goal_assist: true`, play pattern "From Corner". Jordan Ayew equalises at 60' from Veretout's high pass, also "From Corner". — https://raw.githubusercontent.com/statsbomb/open-data/master/data/events/3754136.json
- Speed: not live; confirmed.

### 3. openfootball football.json — corrected
- Licence CC0 1.0: confirmed (LICENSE.md opens "CC0 1.0 Universal"). — https://raw.githubusercontent.com/openfootball/football.json/master/LICENSE.md
- Leagues: 2026-27 folder has de.1, en.1, en.2, es.1, fr.1, it.1, nl.1, pt.1. No Scotland: confirmed.
- No goal details: confirmed. en.1.json has 380 matches, and the only keys are date, round, score, team1, team2, time. Arsenal FC 3-0 Coventry City FC, 21 Aug 2026 (ht 2-0), score only. — https://raw.githubusercontent.com/openfootball/football.json/master/2026-27/en.1.json
- Speed claim corrected: not hand-updated. The last commit (22 Sep 2026) is a script run, "auto-update week 39 / day 265". Only 50 of 380 matches carry a score, so the file has been stale for over two months. — https://api.github.com/repos/openfootball/football.json/commits?per_page=1

### 4. OneFootball / 365Scores / LiveScore — corrected
- OneFootball is not "not cleared"; it is banned in writing. Terms of use, "Status: October 2024":
  - 7.2: "The Platforms are only for your personal use." It continues: "under no circumstances may you use them to do or promote business", and "any form of processing, editing, and/or duplication of the content" is "strictly prohibited".
  - 7.4: you may not "copy, record, or save the Platforms and their content either in whole or in part".
  - https://static.onefootball.com/legal/terms-of-use/en
  - robots.txt for onefootball.com allows match pages (disallows only /admin, /magazine, /network, /wordpress): confirmed. Robots does not override the terms. — https://onefootball.com/robots.txt
- 365Scores: unverifiable. Its terms live at https://www.365scores.info/pages/terms (linked from its App Store listing). The page is JavaScript only: curl and WebFetch got an empty shell. robots.txt has one `User-agent: *` group, does not name Claude, and allows `/*/match/*`: confirmed. — https://www.365scores.com/robots.txt
- LiveScore: unverifiable. The researcher's "terms not found (404)" is wrong: https://www.livescore.com/en/terms/ returns 200 and is titled "Terms of Use for LiveScore.com", but the clauses load by script, and neither curl nor WebFetch saw them. robots.txt: `User-agent: *`, `Allow: /`, `Disallow: /api/`: confirmed. — https://www.livescore.com/robots.txt
- Assist names, speed: not checked for any of the three (no allowed route to a match page's data). Unverifiable.

### 5. FBref (Sports Reference) — corrected
- robots.txt is behind a Cloudflare challenge: confirmed. Response is HTTP 403, header `cf-mitigated: challenge`, page title "Just a moment...". — https://fbref.com/robots.txt
- data_use.html, bot-traffic.html and termsofuse.html all returned HTTP 403 to curl: confirmed.
- New: the data-use page (seen through a search snippet only, not fetched) says "you should not create websites or tools based on data you scrape from Sports Reference or any of our sites ... without our permission". If that wording holds, a dubious-goals panel built on FBref is barred in writing, not just "not sustainable". — https://www.sports-reference.com/data_use.html
- New: "Opta-sourced assists" is out of date. Opta ended FBref's data feed and demanded deletion. Advanced stats (xG, progressive passing) were removed on 20 Jan 2026 (Awful Announcing, 23 Jan 2026). Reports say basic scores and goal tallies remain; whether per-goal assists in match reports survive is unverifiable. — https://awfulannouncing.com/soccer/sports-reference-pulls-advanced-data-agreement-violation-dispute.html
- Rate limit, 10 vs 20 a minute: still conflicting. The 10-a-minute copy names FBref; the 20 copy appears to cover "our other sites". Snippets only. Leans 10 for FBref; unverifiable. — https://static.pfref.com/bot-traffic.html , https://aws.sports-reference.com/bot-traffic.html

### 6. SofaScore / WhoScored / BeSoccer — confirmed
- SofaScore robots.txt: HTTP 403, body `{"error": {"code": 403, "reason": "Forbidden" }}`. The terms page is also HTTP 403 (server Varnish). — https://www.sofascore.com/robots.txt
- WhoScored robots.txt allows all but /accounts/, /predictions/, /users/: confirmed. The TermsOfUse page is HTTP 403, now with `server: cloudflare`. The researcher's Incapsula point came from a third-party library's docs and is out of date or incomplete. — https://www.whoscored.com/robots.txt
- BeSoccer robots.txt and /terms: HTTP 403, body "Forbidden". — https://www.besoccer.com/robots.txt
- Terms text for all three: unread (blocked), as the researcher said.

### 7. Understat — confirmed
- The home page, /robots.txt and /league/EPL/2026 all return HTTP 200 with the same 26,719-byte page, titled "Understat.com" and reading "We will come back soon". — https://understat.com/

### 8. football-data.org — confirmed
- The pricing page reads: Free "€0,00 /mo", "12 competitions Scores delayed Fixtures Schedules delayed League Tables 10 calls/minute". "Goal scorers" first appears at "Free + Deep Data €29,- /mo". — https://www.football-data.org/pricing
- The free list includes the Premier League, Bundesliga, Serie A and Primera Division, but not Scotland. Scotland is in the paid coverage table ("Scotland Premier League LEAGUE"). — https://www.football-data.org/coverage
- The match docs example is confirmed: Payet penalty `"assist": null`, and the Touzghar goal at 90' with `"assist": { "id": 811, "name": "Youssouf Koné" }`. — https://docs.football-data.org/general/v4/match.html
- Note: even the free tier needs a registered key, which our rules avoid.

### 9. Soccerway — confirmed
- Operator Livesport s.r.o., Prague. Terms say: "you are not permitted to use the content of the website by embedding, aggregating, scraping or recreating it without our express consent", and "no extraction (copying) or utilization (making available to the public) of Database Content ... is permitted". — https://www.soccerway.com/terms-of-use/
- Extra: uk.soccerway.com/robots.txt also disallows `/live/`, `/full-time/` and `/scheduled/` for all agents. — https://uk.soccerway.com/robots.txt

### 10. ESPN — confirmed
- robots.txt: `User-agent: anthropic-ai` / `Disallow: /`, and for all agents `/soccer/commentary`, `/soccer/matchstats`, `/soccer/lineups` and the /football/ equivalents. — https://www.espn.com/robots.txt
- Disney terms (which list ESPN) bar you to "access, monitor, copy or extract the Disney Products using a robot, spider, script, or other automated means, including ... web scraping". Use is "for your personal, noncommercial use only". — https://disneytermsofuse.com/english/

### 11. worldfootball.net — confirmed
- robots.txt: `User-agent: Claude-User` / `Disallow: /`, plus ClaudeBot, anthropic-ai and Claude-Web. Also `Content-Signal: search=yes,ai-train=no,use=reference`, and `/json/` and `/xml/` are disallowed. — https://www.worldfootball.net/robots.txt

## What this changes in the ranking
- The headline holds: no stat site in this list is a free, legal, live machine source for assists. Sportmonks plus the admin's hand call stays first.
- OneFootball moves from "to clear" to dead (terms 7.2 and 7.4). Only 365Scores and LiveScore remain to clear by a person reading the terms in a browser.
- StatsBomb is weaker than stated: its agreement bars commercial use and asks for sign-up. Offline rule testing needs Craig's call, not just "after reading the agreement".
- FBref is worse than stated: the data-use wording (snippet) bars tools built on scraped data, and its Opta data was pulled in Jan 2026.
