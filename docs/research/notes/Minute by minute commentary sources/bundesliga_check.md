# Bundesliga commentary sources: skeptic's check

Checked 28 Nov 2026 with curl, WebSearch and WebFetch only. No browser. I didn't fetch any page whose robots file blocks ClaudeBot or Claude-User, or whose own notice bans bots. For those I used search snippets only.

## Contents
- Summary
- Per-source verdicts
- Gap goals (Bremen 3-3 Gladbach, 27 Nov), re-checked
- Sources the notes missed

## Summary
- No source here is SCRIPT-OK. I found no reason to upgrade any of them.
- **The ZDFheute ticker text is not ZDF's own.** ran.de's ticker for the same match has the same text, word for word. Both pages are built on the same widget platform (`isdc/v3`). The ran page's code names "Heimspiel" components, so the supplier is probably Heimspiel Medien. That is my inference; neither page names a supplier. ZDF and ran therefore count as one source, not two. Any licence would come from the supplier, not ZDF.
- ZDF's coverage of every match holds up on a second match, played today: Mainz 2-1 Union, 28 Nov. All 3 goals have their build-up described, and the passer is named each time.
- gladbachlive.de (DuMont) fills ZDF's gap on the 38' goal: "Nach einer Flanke von Ludovit Reis landet der Ball bei Eren Dinkci". It also names Sander as the shooter on the handball.
- On the handball, three separate sources say the shot was Sander's: the ZDF/ran ticker, gladbachlive, and werder.de (search snippet). The "Scally" line comes only from a search snippet, and two searches credited it to different pages (Sportschau, then bundesliga.com).

## Per-source verdicts

### ZDFheute Liveticker: PERSON-ONLY holds (details corrected)
- Build-up re-checked by curl of the page (HTTP 200, 828 KB). All six quotes in the notes match the page word for word, for example 85': "Eine von Schmetgens von links verlängert Füllkrug clever am linken Fünfereck. Der Ball rutscht zu Dinkçi". A second match, my own: Mainz-Union, 28 Nov, 85': "Amiris zirkelt den Ball aus dem halblinken Korridor per rechtem Innenrist an das ferne Fünfereck. Tietz stiehlt sich im Rücken Friedrichs davon" ([page](https://www.zdfheute.de/sport/fussball-bundesliga/1-fsv-mainz-05-1-fc-union-berlin-liveticker-bundesliga-highlights-saison-2026-27-102.html)). Its 37' goal names "Imeris Eckstoßflanke", and its 90+2' goal names "Amiri".
- Robots ([robots.txt](https://www.zdfheute.de/robots.txt)): no Claude agent is named, and there is no `*` group, so Claude is not blocked. The notes left out one thing: the bots that are blocked include `GPTBot` and `ChatGPT-User` (OpenAI's crawler and its on-demand user agent), and they are blocked from exactly `Disallow: /sport/fussball-bundesliga` and `/sport/fussball-2-bundesliga`. That shows ZDF does not want AI agents on these ticker pages.
- Terms ([zdf.de/nutzungsbedingungen](https://www.zdf.de/nutzungsbedingungen)), confirmed word for word: "Die Vervielfältigung, Änderung, Verbreitung oder Speicherung von Informationen oder Daten ... bedarf der vorherigen schriftlichen Zustimmung des ZDF" and "Das Online-Angebot darf ausschließlich zu privaten, nichtkommerziellen Zwecken unter Einhaltung des Urheberrechts benutzt werden."
- Speed: confirmed. Bremen-Gladbach 85' was logged at 22:16 and 90'+2 at 22:22. Mainz-Union 90'+2 was logged at 17:21, with a 15:30 kick-off.
- Coverage: confirmed on 2 of 2 matches tried (one Friday, one Saturday). A guessed URL for HSV-Bayern returned 404, probably because the slug is different. Not proven for all nine games.
- Correction: the notes guessed this was a ZDF-written ticker. It is syndicated (see ran.de below).

### kicker.de: PERSON-ONLY confirmed; build-up unverifiable
- Robots ([robots.txt](https://www.kicker.de/robots.txt)): `User-agent: ClaudeBot` `Disallow: /`, the same for `Claude-SearchBot`, `anthropic-ai` and `Claude-Web`. `Claude-User` is not named. Not fetched.
- Terms: the notes said "not read". The robots file itself says: "The use of robots or other automated means to access this site or to collect or mine data without the express permission is strictly prohibited." That settles it.
- Build-up: no kicker text on the 27 Nov goals appeared in two searches. The search index only had older tickers. Unverifiable.

### Sportschau: PERSON-ONLY confirmed; build-up claim downgraded
- Robots ([robots.txt](https://www.sportschau.de/robots.txt)): "# Anthropic / User-agent: claudebot / Disallow: /" (confirmed). It also has a legal notice: "This restriction does not apply to automated access for the sole purpose of retrieval-augmented generation (RAG) or grounding, provided that such access complies with the technical directives specified in this file". ClaudeBot is disallowed, so that exception doesn't let us in. Permission requests go to fragen@sportschau.de, if Craig ever wants to ask.
- Build-up: the Scally snippet is not reliable evidence. In my search, the same line ("Regeer einen Schuss von Joe Scally im eigenen Strafraum mit dem Arm blockte") was credited to bundesliga.com's Spielbericht, not to Sportschau. A Sportschau-only search found the report summarising the 38' goal as coming after a cleared cross. The ticker text itself never appeared. Unverifiable.

### bundesliga.com: PERSON-ONLY confirmed
- Robots ([robots.txt](https://www.bundesliga.com/robots.txt)): `ClaudeBot`, `Claude-SearchBot`, `Claude-Web`, `anthropic-ai` and `AnthropicCrawler` are all `Allow: /`. The same file also says: "Any automated programmes, applets, bots or similar technologies must not be used to access, analyse or download the content distributed under this domain or any subdomain." I honoured that notice and did not fetch.
- Terms (search snippet of [terms-of-use-services](https://www.bundesliga.com/en/bundesliga/info/terms-of-use-services)): these terms are for services you need to register for. They repeat the bot ban and list "live tickers" among the uses that are not allowed.
- Build-up: the match report (not the ticker), as a search summary only, says the 2:3 came from a flicked-on cross by Mick Schmetgens and the 3:3 from an unlucky touch off Sander. Whether the ticker itself describes build-up is unverifiable.

### sport1.de: PERSON-ONLY confirmed, and the terms are now found
- Robots ([robots.txt](https://www.sport1.de/robots.txt)): `User-agent: *` `Allow: /`, with no Claude rule (confirmed).
- Terms: the notes got a 404 at `/nutzungsbedingungen`. The real page is [sport1.de/news/unternehmen/nutzungsbedingungen](https://www.sport1.de/news/unternehmen/nutzungsbedingungen). It applies "mit natürlichen Personen zu nicht kommerziellen Zwecken" and says: "Eine Vervielfältigung oder anderweitige Nutzung bedarf für jeden Einzelfall der ausdrücklichen Zustimmung des Rechteinhabers". So reuse needs sport1's consent each time, and PERSON-ONLY stands on the terms, not only on missing information.
- Build-up: the ticker text isn't in the HTML I got back (HTTP 200, 387 KB). Füllkrug appears only in player data. I didn't probe its internal API. Unverifiable.

### deichstube.de and other Ippen sites: PERSON-ONLY holds (robots claim corrected)
- Robots ([robots.txt](https://www.deichstube.de/robots.txt)): the notes quoted `user-agent: * Disallow: /`, but that is not the rule for Claude-User. A separate group lists `User-agent: Claude-SearchBot` and `User-agent: Claude-User` with `Allow: /`. ClaudeBot isn't listed, so it falls under `*`, which is `Disallow: /`. The file's opening notice still says: "The use of robots or other automated means to access www.deichstube.de or collect or mine data without the express permission of www.deichstube.de is strictly prohibited." Not fetched.
- Build-up: a search summary says its report describes a long ball from Friedl, a Gladbach player's flick-on, and a Füllkrug volley. That is a paraphrase, not a quote. Unverifiable.

### gladbachlive.de / express.de / ksta.de (DuMont): PERSON-ONLY, now read
- Robots ([robots.txt](https://www.gladbachlive.de/robots.txt)): `ClaudeBot`, `Claude-SearchBot`, `Claude-User` and `Claude-Web` sit in one group that blocks only `/_i18n/` and dpa paths (confirmed). The ticker page is not a dpa path, so I fetched it (HTTP 200).
- Build-up, from [the ticker](https://www.gladbachlive.de/news/liveticker-werder-bremen-vs-borussia-moenchengladbach-1427213):
  - 24': "Philipp Sander bringt den Ball aufs Tor, doch Youri Regeer blockt den Schuss im Strafraum mit der Hand."
  - 38': "Nach einer Flanke von Ludovit Reis landet der Ball bei Eren Dinkci, der die Verwirrung im Strafraum nutzt und abzieht."
  - 78': "Nach einem schnellen Konter zieht Franck Honorat ab" (no passer named).
  - 85' and 90+2': goal line only ("Niclas Füllkrug erzielt den Ausgleich zum 3:3.").
  - So it describes build-up on 2 of the 6 goals. It is strong where ZDF is weak.
- Speed: live, with a minute on each entry but no clock time.
- Coverage: Gladbach matches only (express.de and ksta.de cover Köln).
- Terms: the [AGB page](https://www.gladbachlive.de/agb) and the express.de and ksta.de AGB pages load their text by script, so I couldn't read them. Footer: "Copyright 2026 DuMont Rheinland, Köln". With the terms unread it can't be SCRIPT-OK, so it stays PERSON-ONLY.

### fussballdaten.de / weltfussball.de: PERSON-ONLY confirmed (minor correction)
- [weltfussball robots](https://www.weltfussball.de/robots.txt): `User-agent: ClaudeBot` `Disallow: /` and `User-agent: Claude-User` `Disallow: /` (confirmed).
- [fussballdaten robots](https://www.fussballdaten.de/robots.txt) blocks `ClaudeBot`, `Claude-SearchBot`, `Claude-Web` and `anthropic-ai`, but does **not** name `Claude-User`. That is a small error in the notes. It is still blocked for ClaudeBot, so not fetched. Build-up unverifiable.

### t-online, FAZ, SZ, Spiegel, Weser-Kurier, RP, Spox, NDR, Radio Bremen, Transfermarkt: PERSON-ONLY confirmed
- [t-online](https://www.t-online.de/robots.txt): `User-agent: ClaudeBot` `Disallow: /`. Its notice says: "The use of robots or other automated means to access t-online.de or collect or mine data without the express permission of t-online.de is strictly prohibited."
- [Spiegel](https://www.spiegel.de/robots.txt): "# TLP-7042: Testweise Freischaltung Claude-User fuer ausgewaehlte Bereiche", with `Allow` only for sections such as `/ausland/` (confirmed).
- [Weser-Kurier](https://www.weser-kurier.de/robots.txt): `ClaudeBot` `Disallow: /` (confirmed). Its notice names "nwzonline.de", an apparent copy-paste, but it plainly applies to the site.
- I spot-checked these three. The others I didn't re-fetch.
- Build-up: not read. Unverifiable.

### NO entries (not required, spot notes)
- sport.de: robots `*` doesn't block match pages. It shares the `ma12193945` id with Sportschau and ran.de, so it is probably the same supplier.
- werder.de: a search snippet of its match report says "Philipp Sander draufhielt und sofort ein Handspiel reklamierte". I didn't fetch it: Vercel bot check.

## Gap goals, re-checked
- **Diks pen 27' (handball):** ZDF's 24' entry is confirmed: "Sanders Schuss aus rund 14 Metern kommt an den rechten Arm von Reeger". ran.de has the identical text, so that is the same source. gladbachlive is a second, separate source naming Sander. werder.de (snippet) is a third. The Scally version comes only from snippets, credited once to Sportschau and once to bundesliga.com. **On balance: Sander, 3 sources to 1, but the clip still settles it.**
- **Dinkçi 38':** ZDF names no crosser. gladbachlive names **Ludovit Reis**. ZDF names Chiarodia as the defender whose clearance failed.
- **Honorat 46' and 78':** ZDF confirmed (Uno; Mohya).
- **Dinkçi 85':** ZDF confirmed (Schmetgens delivers, Füllkrug flicks on). bundesliga.com's report summary agrees on Schmetgens.
- **Füllkrug 90+2':** ZDF confirmed (Friedl's long ball, Sander's flick). The "Langer Ball Friedl, Sander steigt am Strafraumrand frei hoch" snippet: I couldn't find which page it came from.

## Sources the notes missed
- **ran.de ticker** (`ran.joyn.de/sports/ticker/ma<id>-<home>-<away>`): word for word the same as ZDF, with clock times. Robots blocks `/liveticker/` but not `/sports/ticker/`. The footer links Joyn's [AGB](https://www.joyn.de/agb): "ausschließlich die Nutzung zu privaten Zwecken"; "Eine Nutzung für geschäftliche ... Zwecke ist unzulässig". PERSON-ONLY. Its value is proving the ZDF text is syndicated.
- **The data supplier behind ZDF and ran** (probably Heimspiel Medien, inferred from the code): the only route to licensed use of this text. That would cost money and needs an email, so it's Craig's call.
- **ESPN commentary** (English, `espn.com/soccer/commentary/_/gameId/401884720`): [robots](https://www.espn.com/robots.txt) `User-agent: *` `Disallow: /soccer/commentary`. Blocked, not fetched.
- **OneFootball match page** ([match 2702964](https://onefootball.com/en/match/2702964)): robots allows it. I fetched it: it lists scorers only, with an empty secondary text and no commentary. Not useful.
- **FotMob**: robots allows pages but `Disallow: /api/*`, which is where its commentary loads from. Not usable.
- **Sky Sports (skysports.com) Bundesliga live commentary**: robots `*` allows most paths. Content and terms unchecked. Worth one follow-up.
- **Flashscore.de**: robots has no Claude rule. Ticker unchecked.
- **n-tv.de**: `claudebot` `Disallow: /`. **sportbuzzer.de**: `claudebot` `Disallow: /`. **derwesten.de** (Funke, Schalke and BVB): every Claude agent `Disallow: /`.
- **Sky Sport DE** and **Sofascore**: robots returned 403. Not read.
- **worum.org on X**: "Diks traf in Minute 27 per Elfmeter nach einem Handspiel von Regeer". No shooter named.
