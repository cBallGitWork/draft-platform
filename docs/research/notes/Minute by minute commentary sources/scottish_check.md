# Check of the Scottish Premiership notes (scottish.md)

Checked 28 Nov 2026 with curl, WebSearch and WebFetch only (no browser). Every robots file was fetched again today. Times are UTC, which is UK time in November.

## Short version

- **No source becomes SCRIPT-OK without a caveat.** The only near miss is Dave (dave.sport). Its robots file welcomes Claude-User by name, and its terms ban only copying "at volume" and full republication. But its reports add little build-up beyond the assist field.
- **Two "unverified" items are now verified.** The "Yang beats Declan John" lines come from Sky's own Celtic v St Mirren report, in its minute-by-minute section. Sky's live blog does describe the Naderi goal: the text sits in the page's embedded data, posted about a minute after the goal.
- **Celtic's report contradicts St Mirren's.** Celtic says Yang cut the ball back to Oxlade-Chamberlain, with no deflection. St Mirren says it "took a nick". STV says it "ultimately fell for" him. The sources disagree on exactly our gap goal.
- **Missed:** Motherwell FC's report. It is the unnamed source of the "well off target" line on the Naderi goal. Also missed: TNT Sports live text, PA copy and VAVEL (list at the end).
- **Daily Record now sends AI agents to a pay gate.** With a Claude-User agent, its pages redirect to `tollbit.dailyrecord.co.uk` and return HTTP 402 (payment required). Its robots file also changes with the user agent.

## Source by source

### 1. Sporting Life commentary (Opta lines): corrected; PERSON-ONLY stands
- Build-up re-checked from the page (111 lines, Motherwell v Rangers). The 88' lines, oldest first, are: "Corner, Rangers. Conceded by Oscar Priestman." → "Attempt blocked. Badredine Bouanani (Rangers) left footed shot from the right side of the box is blocked." → "Attempt missed. Ryan Naderi (Rangers) left footed shot from the centre of the box misses to the left following a corner." → "Own Goal by Martin Moormann, Motherwell. Motherwell 1, Rangers 2." This matches the notes.
- **Correction (Oxlade-Chamberlain):** the line before "33' Goal! Celtic 1, St. Mirren 0. Alex Oxlade-Chamberlain…" is "32' Yang Hyun-Jun (Celtic) wins a free kick in the attacking half." (then "Foul by Paul Nsio"). It is not a St Mirren attempt.
- **Correction (penalty):** the foul lines carry 67', not 70': "67' Penalty St. Mirren. Calvin Ramsay draws a foul in the penalty area." The goal line is 70'.
- Lines carry the match minute, not a clock time. Speed is still unmeasured.
- Robots: only `Host:` and `Sitemap:` lines, no Disallow ([robots](https://www.sportinglife.com/robots.txt)). Terms, quoted exactly: "Data capture including, but not limited to, screen scraping is expressly prohibited." and "Content and data are supplied for personal use." ([terms](https://www.sportinglife.com/terms-and-conditions)). PERSON-ONLY.

### 2. Sky Sports match reports: corrected; PERSON-ONLY stands
- Naderi quote confirmed word for word: "Naderi's shot from eight yards went in off Martin Moorman after the Austrian had blocked a shot from Badredine Bouanani." ([report](https://www.skysports.com/football/news/13610588/motherwell-1-2-rangers-ryan-naderi-strikes-late-to-snatch-scottish-premiership-victory-at-fir-park))
- **New:** each report has a minute-by-minute key-moments section. From the Celtic v St Mirren report: "33: GOAL CELTIC! Hyun-jun Yang beats Declan John and sends in a low cross. It falls to Alex Oxlade-Chamberlain to fire in." and "68: PENALTY TO ST MIRREN! Johnstone clatters into Ramsay as he comes out to make a save." So the notes' "untraceable" lines are Sky's ([report](https://www.skysports.com/football/news/13610580/celtic-4-1-st-mirren-scottish-premiership-champions-ease-to-victory-against-buddies)).
- **Speed correction:** `datePublished` is 21:50 (Motherwell v Rangers) and 16:50 (Celtic v St Mirren), so about full time. The notes' 22:18 is `dateModified`, a later edit.
- Coverage of all six games: unverifiable. I found no Sky report for the smaller matchday-14 games. Search returned only older seasons.
- Robots: `User-agent: *` disallows `/football/live-blog-beta10293alsk/` and other paths, none of them `/football/news/`. No Claude group (GPTBot and CCBot are blocked) ([robots](https://www.skysports.com/robots.txt)). Terms 2.8, quoted exactly: "you may not use any robots, bots, spiders, crawlers, devices, scripts or other data gathering or extraction software and/or tools, whether automated or manual, to access, acquire, copy, monitor, scrape, data mine, or aggregate any Content or any portion of the Sky Service for any purpose" ([terms](https://www.sky.com/help/articles/skycom-terms-and-conditions)). PERSON-ONLY.

### 3. Sky Sports live blog: corrected (build-up now verified); PERSON-ONLY stands
- The entries are in the page's embedded LiveBlogPosting data, so curl does get them. The entry stamped 2026-11-21T21:47:33 reads: "THEY HAVE FOUND A WAY!!!!A ball drops to Naderi after a bit of pinball and he smacks one towards goal from the angle. Moormann sticks a leg out, in attempt to make another block, but sends the ball past his own goalkeeper. It was probably just about on target so Naderi will claim it." ([blog](https://www.skysports.com/football/live-blog/13611162/motherwell-vs-rangers-live-scottish-premiership-score-updates-news-prediction-line-ups-and-how-to-stream))
- Speed: it follows the "88: … THREE minutes added on" entry stamped 21:47:25, so it went up within about a minute of the goal.
- Coverage: one blog per TV game. Not every game.
- Sky's Opta "live" tab was not re-tested (it loads by script). Unverifiable beyond the older snippets.
- Same robots and terms as above. PERSON-ONLY.

### 4. Club reports: corrected; PERSON-ONLY stands
- St Mirren quote confirmed: "Hyunjun Yang beat Declan John down the right side and sent a low ball into the box. It took a nick before falling for Oxlade-Chamberlain who fired into the net." ([report](https://www.stmirren.com/news/match-report-celtic-v-st-mirren-21-nov))
- **Correction (Celtic):** the body is in the page's embedded data and curl gets it: "The Korean pulled away from St Mirren's Declan John before cutting the ball back to Oxlade-Chamberlain, who produced a tidy finish from 12 yards out". There is no deflection, which contradicts St Mirren. The `datePublished` of 17:11:16 is confirmed ([report](https://www.celticfc.com/news/2026/november/21/celtic-to-the-four-against-st-mirren/)).
- Robots: St Mirren "User-agent: * / Allow: /". Celtic "User-agent: * / Allow: / / Disallow: / Disallow: /newsstory/ / Disallow: /newsroom/ / Disallow: /stories/" (the notes left out `/newsroom/` and `/stories/`; `/news/` is open).
- Celtic terms, quoted exactly: copying is allowed "for the sole purpose of using this website as a research and information resource", and "Any other use of materials on this website including modification, distribution, or republication are strictly prohibited." ([terms](https://www.celticfc.com/help-and-faqs/website-terms-of-use)). Showing extracts in our app would be distribution, so PERSON-ONLY.
- St Mirren terms: no page found (`/terms`, `/terms-and-conditions`, `/legal` all 404). Unverifiable.

### 5. Dave (dave.sport): corrected; borderline SCRIPT-OK at low volume, but low value
- Robots names Claude-User and ClaudeBot under "# AI assistants and AI search engines: welcome" with `Allow: /`. News pages are open ([robots](https://dave.sport/robots.txt)).
- Terms, quoted exactly: "You may share links and short extracts with attribution. You may not republish our content in full, or copy it at volume by automated means, without our written permission." and "You agree not to misuse the site, including by … scraping it at volume" ([terms](https://dave.sport/terms/)). Reading a handful of pages a matchday and showing a link plus a short extract is not forbidden. Bulk reading is.
- Build-up is weak. The McCowan quote is confirmed. On Kilmarnock 2-4 Aberdeen it says only "Ayoub Mouloua supplied Marshall to score in the 86th minute". It does add one detail the assist field lacks: "he had capitalised on a mistake by Marius Müller". There is nothing on the Oxlade-Chamberlain goal.
- Dave's Scottish live blogs are "Verified AI Coverage" feed lines, for example "89' Olwethu Makhanya scores for Rangers. Assist: Badredine Bouanani." There is no build-up, and blogs exist only for some weeks (match weeks 10 and 11; none for 14) ([blog](https://dave.sport/live/match-week-11-scottish-premiership-live-october-2026/)).
- Coverage: reports exist for Celtic v St Mirren, Kilmarnock v Aberdeen, Dundee v Hearts and Falkirk v St Johnstone. Motherwell v Rangers was not found at the guessed address.
- Speed: 18:21 and 18:25 for 3pm games, about 1.5 hours after full time.
- Pages say "Live for 7 days", so they may disappear.

### 6. STV: corrected (now tested on matchday 14); PERSON-ONLY stands
- "Yang was instrumental in the 33rd-minute opener, racing past Declan John and drilling a low pass which ultimately fell for Oxlade-Chamberlain to stroke into the bottom corner." / "Johnstone blew his chance of a clean sheet when he crashed into Calvin Ramsay as he came off his line to punch the ball." Published 17:34:38 ([report](https://news.stv.tv/sport/alex-oxlade-chamberlain-on-target-as-celtic-ease-past-st-mirren)).
- The September quote and its time (16:32 UTC, which is 17:32 BST) are confirmed.
- This is PA Media copy: the same headline appears on the Irish News and the Express & Star.
- Robots confirmed: "User-agent: * / Disallow: /wp-admin/". Terms ([stv.tv terms](https://www.stv.tv/policies/terms-of-use), written mainly for STV Player) say: "You agree to use the Services only for your own personal and non-commercial use" and "You may not reproduce, distribute, perform publicly or communicate to the public any Content except as provided below." PERSON-ONLY.

### 7. Daily Record and Football Scotland (Reach): corrected; PERSON-ONLY stands, and scripts would hit a pay gate
- The robots file changes with the user agent. With plain curl it contains "User-agent: ClaudeBot / Disallow: /" (also anthropic-ai and Claude-Web). With a Claude-User agent the same URL returns a short file with no Claude lines and "User-agent: * / Allow: /". Claude-User is named in neither.
- Terms: a request with a Claude-User agent redirects to `https://tollbit.dailyrecord.co.uk/terms-conditions` and returns **HTTP 402**. That is a paid-access gate for bots, and I did not go past it. Scripted reading would cost money.
- Build-up: still unverifiable. Search found no matchday-14 live blog.

### 8. Herald and Glasgow Times: confirmed
- Line 132 "User-agent: Claude-User", inside a group ending "Disallow: /" (both files are identical).

### 9. Scottish Sun: confirmed
- "User-agent: * / Disallow: /".

### 10. Scotsman: confirmed
- The file says, exactly: "Use of this site's content for AI training, dataset creation, or bulk extraction is NOT permitted without written agreement and payment of £650 per page viewed." and "Automated access constitutes acceptance of the contract published at https://mediaconcierge.co.uk/ai-usage-contract-v1". Never script it; even a single bot fetch is risky.

### 11. Press and Journal and The Courier: unverifiable
- Robots confirmed open ("User-agent: * / Disallow:" in the Yoast block). The notes left out that GPTBot is blocked. No Claude group.
- Terms not found, and build-up never tested.

### 12. SPFL: confirmed
- Robots "User-agent: * / Disallow:". Terms, quoted exactly: "Any other reproduction, modification or republication in any form or by any means, via the internet or otherwise without the prior written consent of the Scottish Professional Football League is strictly forbidden." ([terms](https://spfl.co.uk/pages/terms-of-use))

### 13. BBC Scotland live text: corrected (the reason, not the verdict)
- BBC robots disallows ClaudeBot, Claude-Web, anthropic-ai and Claude-SearchBot, but does not name Claude-User. So "blocks Claude site-wide" is not quite right.
- The file's header bans it anyway: "Please use our site like a human, not a robot." and "No retrieval-augmented generation (RAG), AI-powered search, agentic AI or grounding using BBC content". PERSON-ONLY. I did not fetch the pages.
- Build-up: unverifiable. Search found no BBC page for these games.

### 14. Premier Sports: unverifiable
- The robots address now ends at a 404 after its redirect. No live text found. "NO" is reasonable.

## Missed sources

- **Motherwell FC** (motherwellfc.co.uk). Report "Motherwell 1-2 Rangers", RSS time 21 Nov 23:08: "Naderi swung a leg at the ball and, despite the effort being well off target, Moormann couldn't get out of the way in time, with the ball deflecting past the keeper." This is the outlet the notes could not name. Robots "User-agent: * / Disallow:". Terms unread. ([report](https://www.motherwellfc.co.uk/2026/11/21/motherwell-1-2-rangers-5/))
- **TNT Sports live text** (tntsports.co.uk/…/live.shtml). It has a Celtic v St Mirren 2026-27 page. curl got HTTP 403, so it is untested. Robots has "User-agent: ClaudeBot / Crawl-delay: 1" only. ([page](https://www.tntsports.co.uk/football/scottish-premiership/2026-2027/celtic-st.-mirren_mtc21881872/live.shtml))
- **PA Media reports**, carried by STV, the Irish News and the Express & Star. There is one write-up per game across many sites; their terms were not checked.
- **Other club sites.** Aberdeen (afc.co.uk, robots "User-Agent: * / Allow: /") and Hibernian (open) post match reports. Not tested for build-up.
- **VAVEL timeline.** Robots says "User-agent: ClaudeBot / Allow: /". Not fetched or tested.
- **Event feeds** (FotMob, Flashscore, LiveScore, ESPN, Sofascore, Football Web Pages): Opta-style lines at best. ESPN blocks only anthropic-ai, and FotMob's robots allows everything except `/api/`. None tested.
- **Sportmonks commentaries** (already paid for). This is likely the same Opta text as Sporting Life. Not checked here (no key used).
