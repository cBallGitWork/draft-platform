# Skeptic check: official league, club and broadcaster text

Re-checked 28 Nov 2026 with curl, WebFetch and WebSearch only. No browser, no accounts, no keys. Each robots file and terms page was fetched fresh, and the line quoted was found in the fetched text. Test goal: Newcastle 2-2 Arsenal, 21 Nov 2026.

## Verdicts at a glance

| Source | Free | Terms and robots | Names the build-up | Speed | Overall |
|---|---|---|---|---|---|
| 1. Club Bluesky goal posts | Confirmed | Confirmed, and the ToS gap is now closed | Confirmed: no passer named, clip attached | Confirmed: 0-2 min | **Confirmed**, but coverage is thinner than "a minority" |
| 2. Club website match reports | Confirmed | **Corrected**: Arsenal and Rangers terms exist and limit use to personal, non-commercial | Confirmed | **Corrected**: the text we read was edited 69 min after full time | **Corrected**: a person reads it and we link to it, never a script that quotes it |
| 3. Sky Sports match page | Confirmed | **Refuted**: Sky's terms ban bots outright | Confirmed (vague, disagrees twice) | Report confirmed at about 34 min; "live" can't be checked | **Refuted** for a script |
| 4. laliga.com commentary | Confirmed | Confirmed (personal use only, 30 s crawl delay) | Confirmed, including the missed corner goal | Can't check | **Confirmed**: no |
| 5. PL, SPFL, Bundesliga, Lega Serie A | Confirmed | Confirmed: all four ban it | Not fetched | n/a | **Confirmed**: killed |

## 1. Club Bluesky goal posts: confirmed

- **Free**: confirmed. `GET https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=newcastleunited.com&limit=100` returned HTTP 200 with no key or account.
- **Robots**: confirmed. https://public.api.bsky.app/robots.txt: "Crawling the public parts of the API is allowed. HTTP 429 ("backoff") status codes are used for rate-limiting. Up to a handful concurrent requests should be ok." then `User-agent: * / Allow: /`.
- **Terms (the gap they left)**: the guidelines page exists. The old link redirects to https://bsky.network/docs/developer-guidelines/. It bans spam ("Generating automated or bulk interactions..."). It does not bar reading. One duty applies to us if we store posts: "All services must have a method for deleting content a user has requested to be deleted." The Bluesky ToS (https://bsky.social/about/support/tos) has no scraping or automated-access clause; the only line on reuse is "Bluesky does not control how others may use your Content." The clip itself is the club's or league's footage, so play it through Bluesky's own player, never rehost it.
- **Names the build-up**: confirmed that it doesn't. The 21 Nov posts read "Goal. Eze. [0-1] 33'" (text only), "HARVEY BARNEEEEESSSSSSSSS!!!!!!" (video), "OHHHHHHHHHHH YESSSSSSSSSSSSSSSSS!!!!!!!!!!!!!!" (video, 18:49:41Z) and "MALICK PUTS US IN FRONT!!!!! 🤩" (image, 18:51:28Z). The account shows `verifiedStatus: valid`. No post names a passer.
- **Speed**: confirmed. The kick-off post came at 17:30:06Z and Eze 33' at 18:03:04Z, which is 0-1 min after the goal. The half-time post (18:16:42Z) puts the restart at about 18:32, so Barnes 49' (18:36:48Z) and Thiaw 62' (18:49:41Z) also fit 0-2 min. Exact goal clock times weren't available, so this is consistent rather than proven.
- **Coverage (corrected detail)**: the counts are right. getProfile gives spflofficial 0 posts, bundesliga-en 0, celticfc 0, and seriea "Il profilo non ufficiale". skysportspl has 1 post, not 0. I also checked further accounts. Several clubs' verified accounts are dormant: Tottenham's last post was June 2025, Brighton's and Aberdeen's May 2026, BVB's and AC Milan's (unverified) September 2024. FC St. Pauli (verified) posts daily, but its 28 Nov game was away at Dresden, so it is probably not in our five leagues this season. Among top-flight clubs in the five leagues, Newcastle is still the only active one found. Coverage is "near none", not "a minority".

## 2. Club website match reports: corrected

- **Free**: confirmed (HTTP 200, no login).
- **Robots**: confirmed for all five as stated. Newcastle: `User-Agent: * / Allow: /`. Arsenal blocks only profile, auth and search paths. Rangers blocks only admin, search and user paths. Inter: `User-agent: * / Disallow:`. Celtic: `Disallow: /newsstory/`, `/newsroom/`, `/stories/` (these beat its `Allow: /`).
- **Terms: corrected.** "Website-use terms not found for any club" is wrong. Two of the four clubs with open robots files do publish terms, and both restrict use:
  - Arsenal, https://www.arsenal.com/terms-and-conditions-of-use: "on a single device strictly for your personal, non-commercial use", and you must not "publicly display, perform, or distribute or otherwise use the Materials for any public or commercial purpose".
  - Rangers, https://cdn.rangers.co.uk/sites/default/files/2026-07/Website_Terms_and_Conditions.pdf (linked from rangers.co.uk/terms-and-conditions): "You may not use any part of this site for any commercial purpose or gain without our prior written consent." Also: "Copying or reproducing all or part of the images, materials, or content appearing on this Site is prohibited unless permission has been granted in writing." Linking is allowed: "You may link to our site, provided that you do so in a way that is fair and legal".
  - Inter: the only terms page found (https://www.inter.it/en/terms-and-conditions) is for the InterTV service. It bans "using robots, crawlers and similar applications to collect and analyse content". Whether that covers news pages is unclear.
  - Newcastle: confirmed that none were found. https://www.newcastleunited.com/en/terms lists only ticketing, membership, streaming and similar terms, and the report page's footer links only to the privacy and cookie policies.
  - What follows: their "store a link and short quote" plan is not safe either. Showing a quote on our site is public display under Arsenal's terms and copying under Rangers'. The safe design is a person reading the report, plus a link.
- **Names the build-up**: confirmed. The live page contains "A scramble saw Willock's attempt parried by Raya but Thiaw made sure from close range. There was a VAR check for a potential offside, but it was cleared", plus "William Osula gained possession high up the field and took his time before finding the run of Barnes" and "finishing well after being slipped in by Kai Havertz" (https://www.newcastleunited.com/en/news/arsenal-h-report-26-27).
- **Speed: corrected.** `datePublished` is 2026-11-21T19:27:00.000Z as stated, but the same JSON-LD has `dateModified` 2026-11-21T20:36:00.100Z. The text we read is the 20:36 version. The report was up at full time, but whether the build-up wording was there at 19:27 can't be checked. Plan for "by about an hour after full time".

## 3. Sky Sports match page: refuted for a script

- **Free**: confirmed.
- **Robots**: confirmed as quoted. `User-agent: *` disallows `/api/`, `/live-score-centre`, `/hub/` and others. `CCBot` and `GPTBot` get `Disallow: /`. There is no Claude entry.
- **Terms: refuted.** The text exists. The match page's footer links to https://www.sky.com/help/articles/skycom-terms-and-conditions. The page renders by script, but its raw HTML holds the full text. Scope: "These Terms and Conditions shall apply to Your use of Sky's websites, platforms, services, products and apps including sky.com (a "Sky Service")". Clause 2.8: "you may not use any robots, bots, spiders, crawlers, devices, scripts or other data gathering or extraction software and/or tools, whether automated or manual, to access, acquire, copy, monitor, scrape, data mine, or aggregate any Content or any portion of the Sky Service for any purpose". Clause 2.7 limits copying to "personal non-commercial home use". This puts Sky in the same bucket as the league sites: killed.
- **Example**: confirmed. The page reads "62: GOAL! Thiaw completes a stunning turnaround, firing Newcastle into a 2-1 lead" and "49: GOAL! Barnes equalises after Martin Odegaard's error". A second clash with the club, which they missed: Sky's "33: GOAL! Eze fires Arsenal ahead ... after a mistake by Lewis Hall" against the club's "slipped in by Kai Havertz".
- **Speed**: the report timing is confirmed. Live-blog JSON-LD: "Report: Madueke rescues point for Arsenal at Newcastle" at 20:01:14, about 34 min after the 19:27 full time. The stamps carry no offset, but UK time equals UTC in November. "Scorers live" can't be checked after the match.

## 4. laliga.com commentary: confirmed (no)

- **Terms**: confirmed in https://www.laliga.com/aviso-legal/legal-web. "Los Contenidos a los que el Usuario acceda a través de la Web son para su uso personal y no comercial" (content is for personal, non-commercial use). Also "únicamente puede utilizar el material ... para su uso personal y privado, quedando prohibido su uso con fines comerciales" (personal and private use only; commercial use banned). Robots: `Allow: /partido/*` and `Crawl-delay: 30`.
- **Example**: confirmed with one fetch of the Racing v Real Madrid page; the commentary is in the static HTML. Bellingham's goal: "¡Gooooool! Racing de Santander 0, Real Madrid 2. ... Asistencia de Arda Güler después de un pase en profundidad." (assist named). Diomande's goal: "¡Gooooool! Racing de Santander 0, Real Madrid 3. Yan Diomande (Real Madrid) remate con la derecha desde fuera del área a la escuadra izquierda tras un saque de esquina." (corner noted, no assist line).
- **Speed**: "Live" can't be checked after the match.

## 5. League sites: confirmed (killed)

- PL: confirmed in https://www.premierleague.com/en/terms-and-conditions: "you may not otherwise reproduce, re-utilise or redistribute it (including, by way of example, creating a database ... that includes material downloaded or otherwise obtained from the Website or App), or frame or deep-link to it". Links are allowed to "the home page only". Its robots file doesn't block match pages, though it does block `/*match=` query strings.
- SPFL: confirmed in https://spfl.co.uk/pages/terms-of-use: "Any other reproduction, modification or republication in any form or by any means, via the internet or otherwise without the prior written consent of the Scottish Professional Football League is strictly forbidden." Its robots file is `Disallow:` (allow all).
- Bundesliga: confirmed in https://www.bundesliga.com/robots.txt. It has the live-ticker RSS sitemaps and `Allow: /` for ClaudeBot, Claude-SearchBot and anthropic-ai. It also says: "Any automated programmes, applets, bots or similar technologies must not be used to access, analyse or download the content distributed under this domain or any subdomain." The RSS was not fetched.
- Lega Serie A: confirmed in https://www.legaseriea.it/terms-and-conditions, clause 5.2: "non è consentito utilizzare data mining, robot o simili dispositivi di acquisizione o estrazione" (data mining, robots or similar extraction tools are not allowed).

## What changes for the panel

- Only Bluesky survives as a script source, and in our five leagues that means Newcastle today.
- Club reports become something a person reads, with a link. Our site must not quote them, at least for Arsenal and Rangers.
- Sky moves from "low value" to "barred".
