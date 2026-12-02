# Video and automated review

**Contents:** 1. YouTube Data API v3: quota, cost, and what it allows · 2. Captions of official highlights · 3. YouTube RSS feeds (no key) · 4. Automated frame analysis (Claude or any AI watching the video) · 5. Human-in-the-loop panel: embed the official highlight, commissioner ticks the assister · 6. Other video sources: broadcasters, clubs, TikTok, Instagram · Ranked shortlist for the panel (video part)

Scope: video ways to "VAR" an assist for free and sustainably. Checked 28 Nov 2026 with WebFetch, WebSearch and curl only (no browser tools, no accounts, no keys).

## 1. YouTube Data API v3: quota, cost, and what it allows

### Takeaway
The API is fine for *finding* an official highlight video (cheap: 1 unit per call for uploads lists and video details) but gives nothing about the build-up, and its policies forbid downloading or splitting the video, so it can never feed automated frame analysis.

### Cited Findings
- Default quota: "a default quota allocation of 100 search.list calls, 100 videos.insert calls, and 10,000 units per day combined for all other endpoints"; search.list now has "their own quota buckets ... default daily limit of 100 per day. The quota cost is 1 per call." Page last updated 2026-11-12. — [Quota costs](https://developers.google.com/youtube/v3/determine_quota_cost?hl=en)
- Same page: videos.list, playlistItems.list and channels.list cost 1 unit each; captions.list costs 50. — [Quota costs](https://developers.google.com/youtube/v3/determine_quota_cost?hl=en)
- Going past 10,000 units needs a compliance audit against the API terms first. — [Quota and Compliance Audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits?hl=en)
- Developer Policies III.E.1.a: you must not "download, import, backup, cache, or store copies of YouTube audiovisual content without YouTube's prior written approval". — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- III.I.7: must not "separate, isolate, or modify the audio or video components of any YouTube audiovisual content". — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- III.E.6: must not "directly or indirectly, scrape". — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- III.E.4.h: must not "access or use API Data to create new or derived data or metrics" (section L says derived-metrics rules apply to audited analytics developers). — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- API statistics may be stored "for no longer than 30 calendar days" (III.E.4.c), so stored video ids/titles need refreshing or deleting. — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- Real example of scale: five leagues, ~50 matches a week. Finding each highlight = 1 playlistItems.list per channel per poll + 1 videos.list per match; even polling 10 channels every 10 minutes for 12 hours is ~720 units a day, far under 10,000. (Arithmetic from the quota page figures above.)

### Inferences
- Use playlistItems.list on each official channel's uploads list (1 unit) rather than search.list (100 a day cap), then match the title to the fixture.
- Needs a free Google Cloud project and API key; I did not create one (forbidden by my brief). No price per call appears on the quota page, so it looks free, but see Gaps.
- It is not a pay-per-token AI key, so it does not break Craig's rule; still Craig's call to create it.

### Gaps
- No official page found that states the YouTube Data API is "free of charge"; the quota page lists no prices and no billing step, but I could not quote a "free" line.

## 2. Captions of official highlights

### Takeaway
Dead end. The official API only downloads captions for videos you can edit, and the unofficial caption paths are blocked in YouTube's robots.txt and banned by its terms.

### Cited Findings
- captions.download: "This method requires the user to have permission to edit the video"; costs 200 units; needs an OAuth scope. — [captions.download](https://developers.google.com/youtube/v3/docs/captions/download)
- YouTube robots.txt, User-agent: *, includes "Disallow: /timedtext_video", "Disallow: /api/", "Disallow: /youtubei/" (the paths caption tools use). — [youtube.com/robots.txt](https://www.youtube.com/robots.txt)
- YouTube Terms: you must not "access the Service using any automated means (such as robots, botnets or scrapers)" except public search engines per robots.txt, prior written permission, or as law allows. — [YouTube Terms](https://www.youtube.com/static?template=terms&gl=GB)
- Our own `yt-transcript` skill uses yt-dlp (its SKILL.md says "Needs `yt-dlp`"), which is the unofficial route above, so it is fine for Craig reading one video on request but not for a scheduled job. — local file /Users/craigball/.claude/skills/yt-transcript/SKILL.md

### Inferences
- Even if readable, highlight packages are usually 2-3 minute edits with sparse commentary; whether commentators name the passer is unproven.

### Gaps
- Could not legitimately check whether highlight commentary names the passer (no cached football transcripts; fetching captions would breach the terms above).

## 3. YouTube RSS feeds (no key)

### Takeaway
The channel RSS feed, often used to spot new uploads without a key, is disallowed for all bots, so it is out.

### Cited Findings
- youtube.com/robots.txt, User-agent: *: "Disallow: /feeds/videos.xml". — [youtube.com/robots.txt](https://www.youtube.com/robots.txt)

### Inferences
- The Data API (section 1) is the only allowed way for a script to spot a new highlight video.

### Gaps
- None.

## 4. Automated frame analysis (Claude or any AI watching the video)

### Takeaway
Not allowed and not free at scale. Downloading or splitting frames breaks the policies above; a bot watching YouTube in a browser is "automated means" under the Terms; and running an AI over many videos on a schedule would need a pay-per-use API key, which Craig's rule rules out.

### Cited Findings
- Download/store ban (III.E.1.a), component-split ban (III.I.7) and scraping ban (III.E.6). — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- Automated-means ban. — [YouTube Terms](https://www.youtube.com/static?template=terms&gl=GB)
- Developer Policies have no clause that permits analysing audiovisual content (WebFetch summary of the page found none). — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)

### Inferences
- The earlier "Claude VAR in the browser" (5-10 minutes a goal) is a one-off research act, not a sustainable panel; scheduling it would be automated access and would sit outside the Claude subscription's chat use.
- Flag: any server-side AI review of video = pay-per-token API key = NOT free under Craig's rule.

### Gaps
- No written YouTube permission route for this use was looked for.

## 5. Human-in-the-loop panel: embed the official highlight, commissioner ticks the assister

### Takeaway
This is the sustainable version. Embedding the official YouTube player is allowed under the API terms with simple rules, needs no download, and a human watching is not automated access.

### Cited Findings
- "Embedded players must have a viewport that is at least 200px by 200px" (480x270 recommended for 16:9). — [Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)
- "You must not display overlays, frames, or other visual elements in front of any part of a YouTube embedded player". — [Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)
- Autoplay only when more than half the player is visible; only one autoplaying player per page. — [Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)
- "These rules are an integral part of the YouTube API Terms of Service". — [Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)
- The embedded player "collects and shares some basic user data with YouTube" (III.E.4.i), so the site's privacy notice must say so. — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)

### Inferences
- Panel flow: Sportmonks marks a goal as no/doubtful assist → script finds the official highlight via the Data API (or the commissioner pastes the link) → panel shows the embed next to the goal minute, Sportmonks' commentary text and candidate players (the last touches the feed names) → commissioner ticks one, with a reason chip (last pass, rebound, deflection, penalty won, handball, set piece). Fits Craig's standing "admin can always override" answer.
- Cost grows with dubious goals, not teams: 12 of 271 PL goals in GW1-11 were gaps (from the brief), roughly 1 a gameweek in the PL; across five leagues perhaps 5-10 a week, about 1-2 minutes each for a person once the clip is in front of them.
- Embed controls (start time) are not covered by the RMF page; the standard `start` parameter is documented elsewhere (not checked).
- Geo-blocks remain: some official channels are blocked for us at times (from the brief), so the embed may not play for a UK commissioner; the panel must allow a pasted link from another official source.

### Gaps
- Whether each official channel leaves "embedding allowed" switched on was not checked (owners can turn embedding off).

## 6. Other video sources: broadcasters, clubs, TikTok, Instagram

### Takeaway
TikTok and Instagram block Claude and bots outright; broadcasters (Sky, TNT, DAZN) are human-viewing only. Clubs' sites may hold useful match reports but Real Madrid's returned an error page to our fetcher.

### Cited Findings
- TikTok robots.txt lists ClaudeBot, Claude-User and Claude-SearchBot with "Disallow: /". — [tiktok.com/robots.txt](https://www.tiktok.com/robots.txt)
- Instagram robots.txt: "User-agent: ClaudeBot / Disallow: /" and "User-agent: * / Disallow: /". — [instagram.com/robots.txt](https://www.instagram.com/robots.txt)
- ESPN UK robots.txt: "User-agent: anthropic-ai / Disallow: /". — [espn.co.uk/robots.txt](https://www.espn.co.uk/robots.txt)
- Sky Sports, DAZN, TNT Sports, premierleague.com and spfl.co.uk robots files name no Claude block (curl, 28 Nov); bundesliga.com robots even says "User-agent: anthropic-ai / Allow: /", but its legal notice bans bots (earlier report). — [skysports.com/robots.txt](https://www.skysports.com/robots.txt), [bundesliga.com/robots.txt](https://www.bundesliga.com/robots.txt)
- Sky Sports holds online highlights rights to all 380 PL games, posted to its YouTube channel, site and app "around 15 to 30 minutes after a match" (search summary, not a primary page). — [Goal](https://www.goal.com/en-gb/news/premier-league-highlights-full-match-replays/blt7236868af8da3734)
- Sky also posts free highlights of every Scottish Premiership game on YouTube and its platforms (search summary). — [Sky Group](https://skygroup.sky/article/how-to-watch-the-2026-27-scottish-premiership-season-on-sky-sports)
- No official SPFL YouTube highlights channel was confirmed. — [search summary of Sky/SPFL pages](https://www.skysports.com/football/news/11790/13551122/scottish-premiership-2026-27-fixtures-dates-schedule-every-match-across-opening-weekend-live-on-sky-sports)
- Real example attempt: Diomande's goal for Real Madrid at Racing (1 Nov 2026, LaLiga GW11, after a corner, no assist on laliga.com). Real Madrid's robots.txt allows news pages, but both its report pages returned an error page ("Sorry, an error has occurred") to WebFetch, so no build-up could be read; not pushed further. — [realmadrid.com report](https://www.realmadrid.com/de-DE/news/fussball/erste-mannshaft/berichte/cronica-racing-rm-j11-liga-01-11-2026), [laliga.com match](https://www.laliga.com/es-EG/partido/temporada-2026-2027-laliga-ea-sports-r-racing-club-real-madrid-11)

### Inferences
- For the PL and Scotland the embed panel should look first at Sky Sports' YouTube channels, for LaLiga/Bundesliga/Serie A at the leagues' own channels (lags from the brief: ~20 min BL/LaLiga, 10-50 min Serie A, 1h15-2h30 Scotland).

### Gaps
- Sky Sports' and TNT's site terms of use were not read.
- No real goal's build-up was confirmed from a video source in this pass (doing so would need watching, which is the panel's job).

## Ranked shortlist for the panel (video part)

1. Embedded official highlight + commissioner tick (human VAR). Free, allowed, all five leagues where a channel exists; minutes to hours after the goal.
2. YouTube Data API to find the highlight automatically (1 unit/call, 10,000/day). Free key (not created), allowed for metadata; gives no assist data itself.
3. Captions: ruled out (owner-only API; robots block; Terms ban automated access).
4. RSS feeds: ruled out (robots "Disallow: /feeds/videos.xml").
5. Automated frame analysis by AI: ruled out (download/split bans, automated-means ban, needs pay-per-use key).
6. TikTok, Instagram: ruled out (robots block Claude/all bots).
