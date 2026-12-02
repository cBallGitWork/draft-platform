# Skeptic check: Video and automated review

Re-checked 28 Nov 2026 with WebFetch, WebSearch and curl only. No browser, no accounts, no keys. YouTube itself was only touched for robots.txt (its Terms ban automated access), so nothing that needs watching or a YouTube page was checked.

## Verdicts

| # | Source | Verdict | One line |
|---|---|---|---|
| 1 | Embedded official highlight + commissioner ticks (human VAR) | Corrected | Free and allowed, but Serie A highlights look geo-blocked in the UK; PL speed now has a dated page; other speeds and "embedding on" unverifiable; no real assist example |
| 2 | YouTube Data API v3 to find the video | Corrected | Free-looking and cheap as claimed; the 30-day storage rule covers all API data, not only statistics (III.E.4.c/d) |
| 3 | YouTube captions | Confirmed | Owner-only API, robots blocks, Terms ban automated means |
| 4 | YouTube channel RSS | Confirmed | `Disallow: /feeds/videos.xml` under `User-agent: *` |
| 5 | Automated AI frame analysis | Corrected | Conclusion stands, reason was wrong: Gemini's free tier *can* read a public YouTube URL at no charge, but its terms forbid the free tier for UK users |
| 6 | TikTok / Instagram | Confirmed | Both robots files block Claude |

## 1. Embedded official highlight + commissioner tick

- Free: confirmed. YouTube Terms (GB): "You may also show YouTube videos through the embeddable YouTube player." (https://www.youtube.com/static?template=terms&gl=GB). The Required Minimum Functionality page needs no API key to embed; the player identifies the site through the HTTP Referer (https://developers.google.com/youtube/terms/required-minimum-functionality).
- Terms quotes: confirmed verbatim on the RMF page: "Embedded players must have a viewport that is at least 200px by 200px"; "You must not display overlays, frames, or other visual elements in front of any part of a YouTube embedded player" (the sentence goes on "including player controls"); "These rules are an integral part of the YouTube API Terms of Service".
- Names assists: unverifiable. No real goal was checked (needs watching). Their notes say so too.
- Leagues and geo: corrected.
  - PL and Scotland on Sky: confirmed. Sky Group, 2026/27: "Free-to-watch highlights of every Scottish Premiership game on Sky Sports' digital platforms, YouTube, Sky Q and Sky Glass." (https://skygroup.sky/article/how-to-watch-the-2026-27-scottish-premiership-season-on-sky-sports)
  - Serie A: likely refuted for a UK commissioner. football-italia lists the United Kingdom (and Italy) under "Countries where Serie A highlights are not available on YouTube (geoblocked)" (https://football-italia.net/how-to-watch-serie-a-highlights-on-youtube/, undated, © 2026). So a UK commissioner probably cannot play the Serie A channel's embed; the panel needs a pasted link from a UK rights holder.
  - Bundesliga: the league's own page (31 Jul 2026) says the UK gets all matches "shortly after full-time" in the bundesliga.com match centre; it says nothing about YouTube (https://www.bundesliga.com/en/bundesliga/news/video-highlights-when-how-to-watch-34425). YouTube availability in the UK: unverifiable.
  - LaLiga: UK highlights rights sit with Sky, BBC and others (search results); whether the LaLiga YouTube channel plays in the UK: unverifiable.
  - Whether each channel leaves embedding switched on: unverifiable without touching YouTube.
- Speed: corrected.
  - PL: confirmed from a dated page, not just a search summary. Goal.com, 14 Sept 2026: Sky uploads to the "Sky Sports Premier League YouTube channel" "around 15 to 30 minutes after a match has finished" (https://www.goal.com/en-gb/news/premier-league-highlights-full-match-replays/blt7236868af8da3734). Secondary source; Sky's own page gave no time. Same article: club channels take "around 24 to 48 hours".
  - Bundesliga ~20 min: unverifiable for YouTube. On bundesliga.com, outside the UK most Saturday-afternoon games wait until Monday/Tuesday 00:00 CEST; the UK is in the "shortly after" list.
  - LaLiga ~20 min, Serie A 10-50 min, Scotland 1h15-2h30: unverifiable (came from the earlier brief; no source found giving times).

## 2. YouTube Data API v3

- Free: confirmed as far as can be checked, still no "free" line. Quota page, API Services Terms and Getting Started list no price and no billing step. Getting Started: "You need a Google Account to access the Google Cloud console, request an API key, and register your application." The API Services Terms only mention payment in the liability cap (20.1(2), "THE AMOUNT PAID BY YOU TO YOUTUBE..."), so Google keeps the option to charge. A Google Cloud key is still Craig's call.
- Quota: confirmed. "a default quota allocation of 100 search.list calls, 100 videos.insert calls, and 10,000 units per day"; videos.list, playlistItems.list, channels.list 1 unit; captions.list 50 (https://developers.google.com/youtube/v3/determine_quota_cost?hl=en). The page showed me no "last updated 2026-11-12" date (their note had one; minor). Arithmetic: 10 channels x 6 polls/hour x 12 hours = 720 units, confirmed.
- Terms: corrected. The 30-day rule is not only for statistics. III.E.4.c (authorised data) "for no longer than 30 calendar days"; III.E.4.d (non-authorised data, which a plain API key returns) temporary storage "not longer than 30 calendar days" (https://developers.google.com/youtube/terms/developer-policies). So stored video ids and titles must be refreshed or deleted within 30 days. Risk to watch: III.E.4.h bans using API data "to create new or derived data or metrics"; linking a video id to a goal is probably not a metric, but it is untested.
- Names assists: confirmed none (titles and descriptions only).
- Speed: "as soon as the channel uploads" is plausible; not checked.

## 3. Captions

- Confirmed. captions.download: "This method requires the user to have permission to edit the video"; 200 units; scopes youtube.force-ssl or youtubepartner (https://developers.google.com/youtube/v3/docs/captions/download).
- robots (curl, 28 Nov), `User-agent: *`: "Disallow: /timedtext_video", "Disallow: /api/", "Disallow: /youtubei/" (https://www.youtube.com/robots.txt). Small correction: the caption endpoint tools use is `/api/timedtext`, blocked by `Disallow: /api/`, not by `/timedtext_video`.
- Terms: must not "access the Service using any automated means (such as robots, botnets or scrapers)"; exceptions are public search engines per robots.txt, prior written permission, or law (YouTube Terms, GB). Confirmed.

## 4. YouTube channel RSS

- Confirmed. robots.txt, `User-agent: *`: "Disallow: /feeds/videos.xml".

## 5. Automated AI frame analysis

- Free: corrected. Their reason ("needs a pay-per-use API key") misses a route: Gemini's API takes a public YouTube URL directly. Its docs say the YouTube URL feature "is available at no charge" in preview, free tier capped at 8 hours of YouTube video a day, public videos only, and "Pricing and rate limits are likely to change" (https://aistudio.google.com/docs/video-understanding). Google fetches the video itself, so our side would not download or split it.
- Terms: still ruled out, for a different reason. Gemini API terms: "You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom." (https://aistudio.google.com/docs/terms). Our league is in the UK, so the free tier cannot power the panel; paid = pay-per-use, which Craig's rule rules out. The free tier also uses inputs "to provide, improve" Google's products.
- The YouTube policy quotes are confirmed verbatim: III.E.1.a "download, import, backup, cache, or store copies of YouTube audiovisual content without YouTube's prior written approval"; III.I.7 "separate, isolate, or modify the audio or video components of any YouTube audiovisual content"; III.E.6 "directly or indirectly, scrape" (https://developers.google.com/youtube/terms/developer-policies).
- Names assists: unverifiable (nothing run).

## 6. TikTok / Instagram

- Confirmed (curl, 28 Nov).
  - TikTok: a block naming anthropic-ai, ClaudeBot, Claude-User and Claude-SearchBot (with others) ends "Disallow: /". For `User-agent: *` it also disallows "/embed/@" and "/embed/v2" (https://www.tiktok.com/robots.txt).
  - Instagram: "User-agent: ClaudeBot / Disallow: /" and, at the end, "User-agent: * / Disallow: /" (https://www.instagram.com/robots.txt).
- Not checked: a human-viewed embed (the same logic as item 1); out of scope.

## What changes for the panel

1. Human VAR via embed stays first, but needs a "paste a link" fallback from day one: Serie A's channel is probably blocked in the UK.
2. Only the PL lag (15-30 min, Sky) has a dated source. Treat the other leagues' lags as unknown until a real weekend is timed.
3. AI review of the clip is not free for a UK product (Gemini paid-only in the UK), so it stays out.
