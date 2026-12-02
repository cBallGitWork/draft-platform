# Check of premier_league.md (PL minute-by-minute and commentary)

Checked 28 Nov 2026, 16:20-17:00 UK, with WebSearch, WebFetch and curl only (honest Claude-User agent; no browser). Paths blocked to Claude were not fetched.

## Headline

- Nothing upgrades to SCRIPT-OK. Every source's terms either limit use to personal use, or could not be read.
- Three corrections matter: Sky's report does name Burn on the Muniz goal; the Telegraph blocks Claude-User; Man Utd v Brentford finished 0-3 (Ajer 82'), not 0-2.
- The best live build-up text found today is NBC Sports' live blog and VAVEL's minute-by-minute, both missed by the notes.

## Verdicts, source by source

### premierleague.com live blog (Reporting tab): PERSON-ONLY, confirmed; build-up quote unverifiable
- Fetch of `/en/matchweek/2026_12/blog/saturday?tab=reporting` (84 KB) holds only an empty shell: `<!-- Rendered by JS - live-blog/matchday-blog.jsx -->`, and the `live-blog-structured-data` JSON block is empty. The text comes from `api.premierleague.com` (named in the page config). I did not probe that API.
- The task's quote ("Damsgaard then curls a delightful pass forward...") got no search hit. The same build-up is confirmed elsewhere (NBC, below), so the claim is plausible but the PL wording is not checked.
- robots: `User-agent: *` with only query-parameter blocks (`Disallow: /*match=`, `/*source=`, `/*state=` and so on); `?tab=` is not blocked. Confirmed.
- Terms (fetched): "you may not otherwise reproduce, re-utilise or redistribute it"; bans "creating a database (electronic or otherwise) that includes material downloaded"; allows download "as is reasonable for your own private and personal use". No clause names robots or scraping. The database ban alone rules out a script that keeps the text. Confirmed.

### Sky Sports match report: PERSON-ONLY, confirmed, with a correction
- Milenković OG 30': report page (curl) has the key-moments line "30: GOAL ! Ouattara is released from Caoimhin Kelleher's long-range ball and his cross is diverted into the box by Milenkovic." Confirmed.
- Muniz 83': body says "Palacios' pass deflected into the path of Muniz and his inventive flick beat Lukas Hornicek with some help from Burn." **The notes cut off "with some help from Burn"**, so Sky does name a Newcastle player (Burn), not only the passer. That clashes with Craig's #23 reading.
- The line the notes credit to Sky's live text ("83: GOAL! Muniz turns home ... after Palacios' pass deflects into his path") is on the report page itself, in its key-moments list, as plain HTML.
- Murphy contradiction confirmed: body "a loose pass from Cesar Palacios", list "Murphy makes the most of Berge's loose pass".
- Speed: at 16:49 on 28 Nov (just after a 15:00 game) `/report/559561` returned 404, so not out yet. The notes' 18:38 / 19:01 timestamps fit a lag of about 1.5-2 h.
- robots: `User-agent: *` blocks `/live-score-centre`, `/api/` and others, but not `/football/.../report/`. Named bots fully blocked: AhrefsBot, CCBot, GPTBot, Yandexbot. Claude not named. Confirmed.
- Terms: the report page footer links `https://www.sky.com/help/articles/skycom-terms-and-conditions`, but that page loads its text by script and no search snippet gave the "robots, bots, spiders" line. **Terms quote unverifiable.** It stays PERSON-ONLY because the terms are unproven, not because I saw the ban.

### Sky Sports live text: PERSON-ONLY, confirmed
- The Man Utd v Brentford match page (fetched 16:49) shows "Sorry, this blog is currently unavailable", like the notes say. It has scorers only: C Wilson 19', 32', K Ajer 82'. Live page id 559561.
- Build-up for live entries: no direct quote. The quote the notes used turned out to be from the report page (above). Same robots and terms as the report.

### Scoring club's match report: PERSON-ONLY, confirmed
- Brentford (curl): "Ouattara received the ball on the right and skipped past Murillo on his way into the Forest penalty area before his low cross from the byline was inadvertently turned into his own net by Milenković." Confirmed.
- Newcastle (curl): "Muniz bundled home a leveller after something of a scramble on the edge of the six-yard box." Confirmed.
- robots: Brentford, Newcastle and Man Utd all have `User-agent: *` / `Allow: /`. Confirmed.
- Terms: Brentford's own terms page (first 100k of 270k characters read) has no robots clause. It does say "any recordings are for your personal, private and non-commercial use", which is about recordings, not site text. The notes' Arsenal quote was not re-read. Still PERSON-ONLY: there is no permission to reuse.
- Speed: the Man Utd v Brentford report was not published by 16:50.

### Guardian MBM: PERSON-ONLY, confirmed
- robots: line 84 `User-agent: Claude-User` sits in a group ending `Disallow: /`. Not fetched.

### Daily Mail: PERSON-ONLY, confirmed; stronger evidence
- robots line 111 `User-agent: Claude-User` (blocked group). The robots file also says: "Use of any device, tool, or process designed to data mine or scrape the content using automated means is prohibited without prior written permission from DMG MEDIA LIMITED."

### Telegraph: NO for Claude, **corrected**
- The notes say "Claude not named". Wrong: a long group naming `ClaudeBot`, `Claude-Web`, `Claude-SearchBot` and `Claude-User` ends `Disallow: /` (with only marketing paths allowed). Claude may not fetch it. A person can read it, but much of it sits behind a subscription.

### Reach plc papers: PERSON-ONLY, unverifiable today
- chroniclelive.co.uk/robots.txt returned HTTP 302 to my fetch, so I could not re-read the ClaudeBot line. Not fetched further.

### Independent: PERSON-ONLY, confirmed (terms still unread)
- The terms URL I tried (`/service/user-policies-a6184181.html`) redirects to the privacy policy, and search found no terms text. Still unproven.

### Evening Standard: PERSON-ONLY, confirmed
- robots: Claude not named. Terms not found.

### TNT Sports: PERSON-ONLY, confirmed
- robots: `User-agent: ClaudeBot` / `Crawl-delay: 1` (allowed). Terms not read.

### talkSPORT / The Sun: PERSON-ONLY, confirmed
- talkSPORT robots `User-agent: *` / `Disallow: /`.

### The Athletic, The Times, Opta Analyst: NO (not re-checked in depth)
- Not re-fetched. These are outside the SCRIPT-OK / PERSON-ONLY set, so left as the notes have them.

### PA copy via LiveScore / Irish News: PERSON-ONLY, partly checked
- Irish News robots: `User-agent: anthropic-ai` / `Disallow: /`, and Claude-User falls under `*`. LiveScore robots names no Claude agent. Terms on both are unread. The "help of a deflection" snippet was not re-checked.

## Gap goals, re-checked

- **Milenković OG 30'**: confirmed. Sky and Brentford both describe Ouattara's cross. Sky adds Kelleher's long ball.
- **Muniz 83'**: corrected. Sky names Palacios' pass and "some help from Burn". That is a third claim against Craig's #23 reading (Flashscore said Burn too; PA said "a deflection").
- **Wilson 19' / 32'** (28 Nov), build-up now confirmed by a live blog:
  - NBC Sports live, first goal: "Some lovely slick football between Damsgaard and Ouattara as the latter flicks the ball around the corner for Wilson."
  - NBC Sports live, second goal: Ouattara "puts the ball on a plate for veteran Wilson to tap home his second goal of the game."
  - VAVEL minute-by-minute: "Ouattara creates a play down the right flank and sets up the forward inside the box" (VAVEL times it 18'), and "On a counter-attack, Dango Ouattara sets up another play down the right flank" (31').
- **Ajer 82'** (missed by the notes): NBC says "the ball is knocked down to Ajer who takes a touch and slams home from close range", from a corner whose taker it doesn't name. VAVEL says "Dango Ouattara heads the ball down inside the box". The final score was 0-3, not 0-2.
- Minutes vary by source: VAVEL's entries say 18'/31' and its stats say 19'/32'. Times from text need checking against the feed.

## Sources the notes missed

- **NBC Sports live blogs** (nbcsports.com/soccer/live/...): real build-up, live, in English, quoted above. robots: `User-agent: *` with `Crawl-delay: 10`, blocks `/api/` and `/app/` only; Claude not named. NBCUniversal terms say "for your personal use" and "no element of the Content may be used or exploited in any way other than as part of the authorized NBCUniversal Services". PERSON-ONLY. Covers US TV games, not every match (not checked).
- **VAVEL live minute-by-minute** (vavel.com/en-us/soccer/...): names the passer for all three 28 Nov goals. robots has a `User-agent: ClaudeBot` group with `Allow: /` that blocks `/api/`, `/_next/` and search. Terms not found. PERSON-ONLY until the terms are read. Coverage per match not checked.
- **ESPN live updates and commentary**: the `/soccer/commentary` and `/football/commentary` paths are `Disallow` for `User-agent: *`, and `anthropic-ai` is fully blocked. The live-updates story fetch had no goal entries. Not usable by script; a person can read it.
- **BBC Sport live text**: robots blocks `ClaudeBot`, `Claude-Web`, `anthropic-ai` and `Claude-SearchBot` with `Disallow: /`. Not fetched. PERSON-ONLY.
- **allfootballapp.com / tribuna.com**: search snippets carry build-up (tribuna: Ouattara "outwitted Lisandro Martinez with a skill move before passing to Wilson"). Not fetched; terms unread.
- **premierleague.com match centre commentary** (Opta-style text, from the `sdp-prem-prod...pulselive.com/api` named in the page config): not tested. Same PL terms apply.
- **FotMob**: robots `Allow: /`, `Disallow: /api/*`. Its match ticker was not tested.
