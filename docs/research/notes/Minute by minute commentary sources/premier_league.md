# Premier League minute-by-minute and commentary sources

Researched 28 Nov 2026 with WebSearch, WebFetch and curl only (no browser). robots.txt files fetched the same day; quotes below are the exact lines. Gap goals tested: Milenković OG 30' (Brentford 2-0 Forest, 31 Oct), Muniz 83' (Fulham 1-1 Newcastle, 7 Nov), Wilson 19'/32' (Man Utd 0-2 Brentford, 28 Nov).

## Which PL sources describe how each goal was made?

### Takeaway
The written match report is the most reliable build-up text a fetch can actually read: Sky Sports' report and the scoring club's report both named Ouattara's cross for the Milenković own goal, and Sky named "Palacios' pass" for the Muniz goal. The live texts (Sky live page, premierleague.com live blog) load by script after the page opens, so a plain fetch sees nothing; they are for a person's eyes.

### Cited Findings
- Milenković OG 30': Sky Sports report: "Ouattara is released from Caoimhin Kelleher's long-range ball and his cross is diverted into the box by Milenkovic." — [Sky Sports report](https://www.skysports.com/football/brentford-vs-n-forest/report/559526)
- Same goal, Brentford's own report: Ouattara "skipped past Murillo on his way into the Forest penalty area" before "his low cross from the byline was inadvertently turned into his own net by Milenković." — [Brentford FC report](https://www.brentfordfc.com/en/news/match-reports-brentford-2-nottingham-forest-0-premier-league-31-10-2026-igor-thiago)
- Thiago 76' (control): "Hickey fizzed an inch-perfect pass out to Jaidon Anthony ... The striker's shot deflected off Milenković and struck the underside of the crossbar" — [Brentford FC report](https://www.brentfordfc.com/en/news/match-reports-brentford-2-nottingham-forest-0-premier-league-31-10-2026-igor-thiago); Sky: "Thiago makes it 2-0 after being set up by substitute Jaidon Anthony." — [Sky Sports report](https://www.skysports.com/football/brentford-vs-n-forest/report/559526)
- Muniz 83': Sky report: "Palacios' pass deflected into the path of Muniz." It does not name the Newcastle player it hit. — [Sky Sports report](https://www.skysports.com/football/fulham-vs-newcastle/report/559538). A search snippet attributed to Sky's live text: Muniz turns home "with the outside of his boot after Palacios' pass deflects into his path" (snippet only; the live page itself did not load for a fetch). — [Sky Sports live](https://www.skysports.com/football/fulham-vs-newcastle-united/live/559538)
- Muniz 83', Newcastle's own report gives no build-up: Muniz "bundled home a leveller after something of a scramble on the edge of the six-yard box." — [Newcastle United report](https://www.newcastleunited.com/en/news/fulham-a-2627-match-report)
- Muniz 83', PA agency copy (via Irish News / LiveScore): Muniz "poked home from close range with the help of a deflection"; Irish News ties it to Dan Burn's fall. Search snippets only. — [LiveScore (Hayters)](https://www.livescore.com/en/news/football/premier-league/muniz-rescues-point-for-fulham-against-newcastle-following-murphys-stunner-hayters/), [Irish News](https://www.irishnews.com/sport/soccer/matthias-jaissle-not-amused-by-slapstick-moment-as-newcastle-draw-at-fulham-KLT5CQM7HFKVBOGWQDKCN5QRIE/)
- Sources disagree on the Muniz deflection: a search summary of Flashscore said it was "a stab off Burn"; Sky names only Palacios' pass; Craig's video read says it came off Newcastle's #23. Flashscore was not fetched (scraping banned, known). — [Flashscore](https://www.flashscore.co.uk/news/munoz-on-target-as-fulham-rescue-point-against-wobbly-newcastle/Qa1Cfekg/)
- Sky's report also carries a "key moments" list that can contradict its own text: it says Murphy's goal came from "a loose pass from Cesar Palacios" in the body but "Murphy makes the most of Berge's loose pass" in the list. — [Sky Sports report](https://www.skysports.com/football/fulham-vs-newcastle/report/559538)
- premierleague.com live blog (Reporting tab): a plain fetch returned only navigation and footer, no entries; the text is loaded by script from the league's API. So the task's quotes ("Damsgaard then curls a delightful pass forward into Dango Ouattara, who squares for Wilson") could not be re-checked by fetch. — [PL matchweek blog](https://www.premierleague.com/en/matchweek/2026_12/blog/saturday?tab=reporting)
- Sky live pages for both test matches, fetched after the game, showed "Sorry, this blog is currently unavailable" and only the scorer list ("N Milenkovic (30' og)"). — [Sky live Brentford v Forest](https://www.skysports.com/football/brentford-vs-n-forest/live/559526)

### Inferences
- For a cross before an own goal and a deflected pass, the PL texts that load name the passer or crosser, but not who the ball hit. Who deflected it still needs the clip.
- The PL's own live blog and Sky's live text are probably the fastest build-up text, but only a person in a browser can read them.

### Gaps
- Wilson 19'/32' (28 Nov): no search index result yet for that day; the PL blog could not be read by fetch. Untested beyond the quote the task gave.
- Guardian MBM, Telegraph, Independent and Standard live blogs: no copy for the test matches turned up in search, so no quotes. Not proven either way.
- Opta Analyst: a Cloudflare challenge page, so not read.
- Club live text (match-centre ticker) on brentfordfc.com / newcastleunited.com not tested; only their reports.

## How fast, and how complete?

### Takeaway
Live texts publish as the goal happens; written reports landed about 1.5 to 2 hours after kick-off ended on the test days. Reports cover every PL match (Sky, both clubs); live blogs depend on the outlet.

### Cited Findings
- Sky report for Brentford v Forest (Sat 31 Oct) stamped "Saturday 31 October 2026, 18:38 UK"; the Fulham v Newcastle report "Saturday 7 November 2026 19:01, UK"; the Sky live blog header for that game read 17:27. — [Sky report 559526](https://www.skysports.com/football/brentford-vs-n-forest/report/559526), [Sky report 559538](https://www.skysports.com/football/fulham-vs-newcastle/report/559538)
- Club reports carry a date only ("31 Oct 26", "07 Nov 26"), no time. — [Brentford FC](https://www.brentfordfc.com/en/news/match-reports-brentford-2-nottingham-forest-0-premier-league-31-10-2026-igor-thiago), [Newcastle United](https://www.newcastleunited.com/en/news/fulham-a-2627-match-report)
- Sky's report pages link an "As it happened" live blog and a "Live Updates" tab per match. — [Sky report 559526](https://www.skysports.com/football/brentford-vs-n-forest/report/559526)
- The earlier report found the scoring club's final report wording about an hour after full time. — Free assist sources for dubious goals (project report, 28 Nov)

### Inferences
- If kick-offs were 15:00 or 17:30 (not checked), Sky's reports landed roughly 1 to 2 hours after full time.
- The scoring club's report is the most likely to describe its own goal well; the conceding club's (Newcastle on Muniz) may skip it.

### Gaps
- Kick-off times of the test matches not checked, so exact lag after full time is an estimate.
- Whether every PL match gets a Sky live blog (vs only TV games) was not checked.

## May a script read them, or only a person? (robots and terms)

### Takeaway
No PL commentary source cleared as SCRIPT-OK. Club sites and the Independent/Standard/Telegraph robots files let Claude in, but club terms limit use to personal use and the newspaper terms were not read. Reach papers, the Mail, Guardian, Athletic, Times, Sun and talkSPORT block Claude or all bots in robots.txt.

### Cited Findings
- premierleague.com robots: "User-agent: *" with only query-parameter blocks (e.g. "Disallow: /*match="); the blog path is allowed. Terms ban "creating a database" without "prior written approval" (known). — [PL robots](https://www.premierleague.com/robots.txt), [PL terms](https://www.premierleague.com/en/terms-and-conditions)
- Sky Sports robots: "User-agent: *" blocks "/live-score-centre" and "/api/" but not /football/.../live or /report; only CCBot, GPTBot, AhrefsBot, Yandexbot named. Sky terms ban "robots, bots, spiders, crawlers ... for any purpose" (known). — [Sky robots](https://www.skysports.com/robots.txt), [Sky terms](https://www.sky.com/help/articles/skycom-terms-and-conditions)
- Guardian robots: a group listing "User-agent: ClaudeBot", "Claude-SearchBot", "Claude-User" ends "Disallow: /". — [Guardian robots](https://www.theguardian.com/robots.txt)
- The Athletic (nytimes.com): "User-agent: Claude-User / Disallow: /". — [NYT robots](https://www.nytimes.com/robots.txt)
- Daily Mail: group with "User-agent: Claude-User" ... "Disallow: /". — [Mail robots](https://www.dailymail.co.uk/robots.txt)
- The Times: "User-agent: * / Disallow: /" and "does not permit the unlicensed use of our content for large language models". — [Times robots](https://www.thetimes.com/robots.txt)
- talkSPORT: "User-agent: * / Disallow: /" with the same LLM line. — [talkSPORT robots](https://talksport.com/robots.txt)
- The Sun: "User-agent: * / Disallow: /"; Claude-User in a blocked group. — [Sun robots](https://www.thesun.co.uk/robots.txt)
- Reach plc papers (Mirror, Chronicle Live, MEN, Liverpool Echo, Nottingham Post, football.london): "User-agent: ClaudeBot / Disallow: /", also anthropic-ai and Claude-Web; Claude-User is not named, but rules here say treat a ClaudeBot block as a block. Not fetched. — [Chronicle Live robots](https://www.chroniclelive.co.uk/robots.txt), [Mirror robots](https://www.mirror.co.uk/robots.txt), [MEN robots](https://www.manchestereveningnews.co.uk/robots.txt)
- Telegraph robots: search bots blocked by name, then "User-agent: * / Allow: /"; Claude not named. Terms not read; much of its live text is behind a subscription. — [Telegraph robots](https://www.telegraph.co.uk/robots.txt)
- Independent robots: "User-agent: *" blocks admin/api paths and "*?page=" (live blog pagination); only Nutch blocked. Terms page URL tried returned 404, so terms unread. — [Independent robots](https://www.independent.co.uk/robots.txt)
- Evening Standard robots: "User-agent: *" blocks "/api/" only; terms page tried returned 404. — [Standard robots](https://www.standard.co.uk/robots.txt)
- TNT Sports robots: "User-agent: ClaudeBot / Crawl-delay: 1" (allowed). Terms not read. — [TNT robots](https://www.tntsports.co.uk/robots.txt)
- Opta Analyst robots returned a Cloudflare "Just a moment..." page (HTTP 403). — [theanalyst.com robots](https://theanalyst.com/robots.txt)
- Club sites: Brentford, Newcastle, Man Utd "User-Agent: * / Allow: /"; Fulham and Forest name only meta-externalagent and ozone. Club terms (Arsenal example) limit use to "personal, non-commercial use" (known). — [Brentford robots](https://www.brentfordfc.com/robots.txt), [Newcastle robots](https://www.newcastleunited.com/robots.txt), [Arsenal terms](https://www.arsenal.com/terms-and-conditions-of-use)

### Inferences
- Classification for the panel: premierleague.com live blog, Sky live text and reports, club reports, Independent, Standard, Telegraph, TNT = PERSON-ONLY (readable by a person; scripts barred by terms or terms unread). Guardian, Athletic, Mail, Reach papers = PERSON-ONLY for a human (free to read, except the Athletic which is paid = NO), but closed to Claude. Times, Telegraph live text behind subscription, Athletic = NO for free use. talkSPORT and the Sun: robots block all bots; a person can read them but they rarely run full MBM (not checked).
- Script reads of PL build-up text therefore stay limited to Sportmonks' own commentary, as the earlier report found.

### Gaps
- Independent, Standard, Telegraph and TNT terms on automated reading were not found; they might be SCRIPT-OK but are unproven.
- BBC live text: blocked for Claude (known); no snippet found for the test goals.
