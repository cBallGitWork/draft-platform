# Bundesliga Liveticker and commentary: which German sources describe each goal's build-up

Research date 28 Nov 2026. Tools: WebSearch, WebFetch, curl for robots files. No browser. No path fetched where robots blocks ClaudeBot or Claude-User. Test match throughout: Werder Bremen 3-3 Borussia Mönchengladbach, 27 Nov 2026 (11. Spieltag).

## Q1. Which German sources describe how each goal was made, and how fast?

### Takeaway
The best find is the **ZDFheute Liveticker** (zdfheute.de). It is written live, every entry has a match minute and a clock time, and it described the build-up of all six goals in Bremen 3-3 Gladbach, including the penalty's handball and both flick-ons. Robots lets Claude in, but ZDF's terms allow only private, non-commercial use and ban storing its content without written consent, so it is **PERSON-ONLY**. kicker, Sportschau, bundesliga.com, fussballdaten.de and deichstube.de all have tickers too, but each is blocked by robots or terms. None of the German sources checked is SCRIPT-OK.

### Cited findings: ZDFheute Liveticker (the strongest source)
- URL pattern: `https://www.zdfheute.de/sport/fussball-bundesliga/<home>-<away>-liveticker-bundesliga-highlights-saison-2026-27-100.html` (some end `-102.html`). ZDF's sitemap already lists a page for every fixture pairing of the season, Bundesliga and 2. Bundesliga (seen in the sitemap index: e.g. `1-fc-koeln-werder-bremen-liveticker-...-102.html`, `1-fc-union-berlin-1-fsv-mainz-05-liveticker-...-100.html`) — [ZDFheute sitemap](https://www.zdfheute.de/sitemap-zdfheute.xml). So coverage is every match, not only big games.
- Language German. Free, no login. Plain page (server-rendered HTML; the ticker text was in the HTML curl got back, 828 KB). Widgets load from `sportapi.zdf.de`. Footer credit: "Quelle: ZDF" — [ZDFheute ticker](https://www.zdfheute.de/sport/fussball-bundesliga/werder-bremen-borussia-moenchengladbach-liveticker-bundesliga-highlights-saison-2026-27-100.html).
- Speed: live. Each entry carries minute and clock time; the goal entries sit at the goal's own minute: "85′ | 22:16 | Tooor für Werder Bremen, 2:3 durch Eren Dinkçi"; "90′ +2 | 22:22 | Tooor für Werder Bremen, 3:3 durch Niclas Füllkrug" — [ZDFheute ticker](https://www.zdfheute.de/sport/fussball-bundesliga/werder-bremen-borussia-moenchengladbach-liveticker-bundesliga-highlights-saison-2026-27-100.html). Kick-off was 20:30, so entries land within a minute or two of the event.
- Not every minute has an entry (e.g. minutes 2, 3, 5, 7 have none), but every goal has a descriptive entry — same page.
- Gap goals, quoted from the page (verbatim, curl of the HTML):
  - **Diks penalty 27' (handball):** 24' entry: "Gladbach bleibt am Ball und Sanders Schuss aus rund 14 Metern kommt an den rechten Arm von Reeger. Der versucht zwar, sich wegzudrehen, vergrößert aber seine Körperfläche und berührt die Kugel mit der Hand." Then "VAR: Es gibt Elfmeter." So: Sander's shot hit Regeer's (spelt "Reeger") arm. The penalty taker is Diks, so under our handball rule the shooter is Sander.
  - **Dinkçi 38':** "Eine Flanke von links wird von Chiarodia nicht gut geklärt und der Ball fliegt genau zu Dinkçi." The crosser is **not named**; the touch before the goal is a Gladbach defender's poor clearance.
  - **Honorat 46':** "Uno hat Platz im rechten Halbraum und er hat das Auge für den startenden Honorat. Sein Pass kommt perfekt zu Honorat" (control: names the passer).
  - **Honorat 78':** "Mohya treibt den Ball voran und passt aus dem Halbfeld nach rechts zu Honorat." (control).
  - **Dinkçi 85':** "Eine von Schmetgens von links verlängert Füllkrug clever am linken Fünfereck. Der Ball rutscht zu Dinkçi" — names both Schmetgens (delivery) and Füllkrug (flick-on).
  - **Füllkrug 90+2':** "Friedl schlägt den Ball aus der eigenen Hälfte hoch in den Sechzehner. Sander verlängert den Ball unglücklich in Richtung eigenes Tor und Füllkrug spitzelt den Ball über Batz." — names Friedl's long ball and the Gladbach player's (Sander's) flick.
- Robots: zdfheute.de's robots file names a list of bots (CCBot, GPTBot, ChatGPT-User, scrapy …) and gives them `Disallow: /sport/fussball-bundesliga`; no Claude agent is listed and there is no `User-agent: *` block on that path, so Claude is not blocked — [zdfheute robots](https://www.zdfheute.de/robots.txt).
- Terms: "Die Inhalte der ZDF-Online-Angebote sind urheberrechtlich geschützt." Reproduction, change, distribution "oder Speicherung von Informationen oder Daten" needs ZDF's prior written consent; "Das Online-Angebot darf ausschließlich zu privaten, nichtkommerziellen Zwecken" be used. No clause on bots or text-and-data mining — [ZDF Nutzungsbedingungen](https://www.zdf.de/nutzungsbedingungen).

### Cited findings: other German tickers and reports
- **kicker.de Liveticker / Spielbericht / Analyse**: URL pattern `https://www.kicker.de/<home>-gegen-<away>-<year>-bundesliga-<id>/ticker` (also `/spielbericht`, `/analyse`) — [kicker search result](https://www.kicker.de/bremen-gegen-mgladbach-2026-bundesliga-5050924/ticker). Robots: `User-agent: ClaudeBot` `Disallow: /` and `User-agent: Claude-SearchBot` `Disallow: /` (Claude-User is not named; under our rule, ClaudeBot's block means we do not fetch) — [kicker robots](https://www.kicker.de/robots.txt). Snippet only, from an older Bremen-Gladbach ticker (2025/26): "Tor für M'gladbach durch Haris Tabakovic … nach einer Vorlage von Honorat", and a near-miss "ein Schuss von Schmidt zweimal abgefälscht" — [kicker ticker via search](https://www.kicker.de/mgladbach-gegen-bremen-2025-bundesliga-5050772/ticker). That suggests it names Vorlagen and deflections, but no snippet for the 27 Nov gap goals came back. Terms not read (site blocks Claude). PERSON-ONLY.
- **Sportschau (ARD) Liveticker and Spielbericht**: ticker `https://www.sportschau.de/live-und-ergebnisse/ma<id>/liveticker`, report `…/spielbericht-<home>-<away>-<n>.html`. Robots: "# Anthropic / User-agent: claudebot / Disallow: /" — [Sportschau robots](https://www.sportschau.de/robots.txt). Search snippet attributed to the Sportschau/NDR results for this match: "Die Gäste hatten durch Treffer von Kevin Diks (27., Handelfmeter nach Videobeweis) und Franck Honorat (46., 78.) geführt. Youri Reeger hatte einen Schuss von Joseph Scally mit dem Arm abgeblockt." — [Sportschau report](https://www.sportschau.de/fussball/bundesliga/gladbach-und-bremen-mit-spektakulaerem-remis,spielbericht-werder-bremen-borussia-moenchengladbach-114.html), [NDR on Sportschau](https://www.sportschau.de/regional/ndr/Bundesliga-Werder-Bremen-Gladbach,werder-724.html). **This contradicts ZDF**, which says Sander's shot hit the arm. The search tool's summary did not say which of the two Sportschau pages carried that line. Also from the search results (page not named): "Langer Ball Friedl, Sander steigt am Strafraumrand frei hoch, verlängert aber verhängnisvoll Richtung eigenes Tor. Füllkrug lauert, kommt vor dem herausstürzenden Batz an den Ball." PERSON-ONLY.
- **bundesliga.com Liveticker (DE/EN)**: `https://www.bundesliga.com/de/bundesliga/spieltag/2026-2027/<md>/<home>-vs-<away>/liveticker` — [bundesliga.com ticker](https://www.bundesliga.com/de/bundesliga/spieltag/2026-2027/11/sv-werder-bremen-vs-borussia-moenchengladbach/liveticker). Robots allows `ClaudeBot`, `Claude-SearchBot`, `anthropic-ai` (`Allow: /`), and lists ticker sitemaps and RSS (`/rss/de/rss-liveticker.rss`, `/rss/en/rss-liveticker.rss`). But the same file says (EN): "Any automated programmes, applets, bots or similar technologies must not be used to access, analyse or download the content distributed under this domain or any subdomain." — [bundesliga.com robots](https://www.bundesliga.com/robots.txt). One curl of the RSS (28 Nov) showed it only lists ticker links and titles ("Liveticker | RB Leipzig - 1. FSV Mainz 05 | Saison 2026/27 | Bundesliga"), with no ticker text — [RSS](https://www.bundesliga.com/rss/de/rss-liveticker.rss). The ticker text itself was not read (page is script-built; no fetch made past that), so whether it describes build-up is **unverified**. PERSON-ONLY.
- **sport.de (RTL) Liveticker**: `https://www.sport.de/fussball/deutschland-bundesliga/ma<id>/<home>_<away>/liveticker/`. Uses the same match id as Sportschau (ma12193945), so they likely share a data supplier (inference). Robots `User-Agent: *` allows match pages; no Claude rule — [sport.de robots](https://www.sport.de/robots.txt). WebFetch got "HTTP 402 Payment Required" — [sport.de ticker](https://www.sport.de/fussball/deutschland-bundesliga/ma12193945/sv-werder-bremen_borussia-moenchengladbach/liveticker/). Content unverified. NO for scripts (402 at the door); a person can try it.
- **sport1.de Liveticker**: `https://www.sport1.de/daten/fussball/bundesliga/live-ticker/opta_<id>/ticker`. Robots: `User-agent: *` `Allow: /`, no Claude rule — [sport1 robots](https://www.sport1.de/robots.txt). The page HTML holds Opta ids (`"id":"opta_513417" … "Dinkçi"`) and line-ups, but the ticker text is loaded later by script and was not in the HTML — [sport1 ticker](https://www.sport1.de/daten/fussball/bundesliga/live-ticker/opta_2653276/ticker). Footer: "© 2026 Sport1 GmbH. Alle Rechte vorbehalten." `/nutzungsbedingungen` returned 404, so terms are unread. Build-up content **unverified**. PERSON-ONLY until terms are read.
- **Eurosport.de live commentary**: `https://www.eurosport.de/fussball/bundesliga/2026-2027/<home>-<away>_mtc<id>/live-commentary.shtml` exists for this match — [Eurosport](https://www.eurosport.de/fussball/bundesliga/2026-2027/sv-werder-bremen-borussia-m-gladbach_mtc21893325/live-commentary.shtml). robots.txt returned 403, so it was not fetched. Unverified. NO for scripts.
- **deichstube.de (Werder, Ippen group) Liveticker**: robots `user-agent: *` … `Disallow: /`, and "The use of robots or other automated means to access www.deichstube.de or collect or mine data without the express permission of www.deichstube.de is strictly prohibited." — [deichstube robots](https://www.deichstube.de/robots.txt). Same ticker republished on Ippen sister sites (e.g. [gmuender-tagespost.de](https://www.gmuender-tagespost.de/sport/fussball/werder-bremen-live-borussia-moenchengladbach-liveticker-gladbach-kostenlos-bundesliga-dazn-tore-sky-zr-94610190.html)). PERSON-ONLY.
- **gladbachlive.de / express.de / ksta.de (DuMont)**: Claude agents are in a group whose rules only block dpa paths (`Disallow: */dpa/`, `*/dpa-fussball/*` …), so their own match tickers are not blocked — [gladbachlive robots](https://www.gladbachlive.de/robots.txt). gladbachlive ran a ticker for this match — [gladbachlive](https://www.gladbachlive.de/news/liveticker-werder-bremen-vs-borussia-moenchengladbach-1427213). Content and terms **not checked** (tool budget). Worth one follow-up for Gladbach games.
- **fussballdaten.de and weltfussball.de**: both have `User-agent: ClaudeBot` `Disallow: /` and `User-agent: Claude-User` `Disallow: /` — [fussballdaten robots](https://www.fussballdaten.de/robots.txt), [weltfussball robots](https://www.weltfussball.de/robots.txt). fussballdaten has a ticker page for this match ([fussballdaten](https://www.fussballdaten.de/bundesliga/2027/11/bremen-mgladbach/ticker/)); content unread. PERSON-ONLY.
- **Club sites**: werder.de returned a "Vercel Security Checkpoint" ("We're verifying your browser") even for robots.txt, so nothing was read — NO for scripts. borussia.de robots: `User-agent: *` `Allow: /` — [borussia robots](https://www.borussia.de/robots.txt); its ticker and terms not checked.

### Cited findings: German sites whose robots block Claude (snippets only)
- t-online.de: `User-agent: ClaudeBot` `Disallow: /` — [robots](https://www.t-online.de/robots.txt).
- faz.net: `ClaudeBot` and `Claude-SearchBot` `Disallow: /` — [robots](https://www.faz.net/robots.txt).
- sueddeutsche.de: `ClaudeBot` `Disallow: /` — [robots](https://www.sueddeutsche.de/robots.txt).
- spiegel.de: `Claude-User` allowed only in `/ausland/`, `/gesundheit/` etc., then `Disallow: /` (sport not allowed) — [robots](https://www.spiegel.de/robots.txt).
- weser-kurier.de: `ClaudeBot` `Disallow: /`, plus "The use of robots or other automated means … is strictly prohibited" — [robots](https://www.weser-kurier.de/robots.txt).
- rp-online.de: `Claude-User`, `ClaudeBot` in a group with `Disallow: /` — [robots](https://rp-online.de/robots.txt).
- spox.com: `ClaudeBot` group `Disallow: /` — [robots](https://www.spox.com/robots.txt).
- NDR and Radio Bremen: `User-agent: claudebot` `Disallow: /` — [NDR robots](https://www.ndr.de/robots.txt), [Radio Bremen robots](https://www.radiobremen.de/robots.txt).
- transfermarkt.de: `ClaudeBot` group `Disallow: /` (terms ban scraping, already known) — [robots](https://www.transfermarkt.de/robots.txt).
- bild.de: robots has no Claude rule, but the search tool refused it: "The following domains are not accessible to our user agent: ['bild.de']" (Anthropic's own block list, so treat as NO).
- welt.de: no Claude rule, but `User-agent: *` `Disallow: /sportdaten/` (its data and ticker pages) — [robots](https://www.welt.de/robots.txt).
- ran.de redirects to ran.joyn.de; Sky Sport DE robots returned 403; DAZN robots disallows `/app/` and `/highlight/` for all bots — [DAZN robots](https://www.dazn.com/robots.txt). None checked further.

### Inferences
- For Bundesliga gap goals, a person on the panel with the ZDFheute ticker open would settle most cases in seconds: it named the shooter on the handball penalty, both flick-ons, and the long ball. It only missed the crosser on the 38' goal (it named the defender's bad clearance instead).
- ZDF's page per fixture is predictable from the two club slugs, so the panel could show a "ZDF ticker" link for each match without reading it (linking is not addressed in ZDF's terms; framing videos is banned). That is a link, not a scrape.
- Sources disagree on whose shot hit Regeer's arm (ZDF: Sander; a Sportschau-family page per search snippet: Scally). Our handball rule depends on that name, so the panel should show two sources or the clip, never one ticker alone.
- ZDF's ticker style ("Tooor für …, 2:3 durch …" headers plus a written sentence) reads like a hand-written editorial ticker on top of data events, not an Opta auto-line. Who writes it is not stated beyond "Quelle: ZDF".

### Gaps
- Only one match (Bremen-Gladbach) was tested in ZDF; completeness across all nine games of a matchday is inferred from the sitemap, not read.
- kicker's text on the 27 Nov gap goals could not be seen (robots block; no snippet came back).
- bundesliga.com, sport1, sport.de, Eurosport, gladbachlive, fussballdaten ticker texts: not verified.
- sport1 and DuMont terms not read; borussia.de terms not read.
- Whose shot was handled (Sander or Scally) is unresolved; only the clip settles it.
- Sportmonks' own Bundesliga commentary for this match was not compared here (covered elsewhere).

## Q2. Classification of each source

### Takeaway
No German source is SCRIPT-OK. ZDFheute is the PERSON-ONLY source to put first in the panel for every Bundesliga match; kicker and Sportschau are the next person reads.

### Cited findings
| Source | URL pattern | Build-up described? | Speed | Access | Robots (Claude) | Terms | Verdict |
|---|---|---|---|---|---|---|---|
| ZDFheute Liveticker | zdfheute.de/sport/fussball-bundesliga/<home>-<away>-liveticker-bundesliga-highlights-saison-2026-27-100.html | Yes, 6 of 6 goals (crosser missing on one) | Live, clock-stamped | Plain HTML, free | Not blocked | "ausschließlich zu privaten, nichtkommerziellen Zwecken"; storage needs consent ([ZDF](https://www.zdf.de/nutzungsbedingungen)) | PERSON-ONLY |
| kicker Liveticker/Spielbericht/Analyse | kicker.de/<home>-gegen-<away>-<yr>-bundesliga-<id>/ticker | Snippets show "nach einer Vorlage von", deflections | Live | Plain page; some kicker+ | ClaudeBot `Disallow: /` | Not read | PERSON-ONLY |
| Sportschau Liveticker/report | sportschau.de/live-und-ergebnisse/ma<id>/liveticker | Snippet names handball shooter (Scally) | Live | Plain page | claudebot `Disallow: /` | Not read | PERSON-ONLY |
| bundesliga.com Liveticker | bundesliga.com/de/bundesliga/spieltag/<season>/<md>/<home>-vs-<away>/liveticker | Unverified | Live | Script page; RSS lists links only | Allows Claude | Robots notice bans bots ([robots](https://www.bundesliga.com/robots.txt)) | PERSON-ONLY |
| sport.de | sport.de/fussball/deutschland-bundesliga/ma<id>/.../liveticker/ | Unverified | Live | HTTP 402 to fetch | Not blocked | Not read | NO (scripts) |
| sport1.de (Opta-fed) | sport1.de/daten/fussball/bundesliga/live-ticker/opta_<id>/ticker | Unverified | Live | Script-loaded text | Allows all | Terms page 404 | PERSON-ONLY (pending terms) |
| Eurosport.de | eurosport.de/fussball/bundesliga/<season>/<slug>_mtc<id>/live-commentary.shtml | Unverified | Live | — | robots 403 | Not read | NO (scripts) |
| deichstube.de / Ippen sites | deichstube.de/news/werder-bremen-live-... | Unverified | Live | Plain page | `*` `Disallow: /` | Bans robots | PERSON-ONLY |
| gladbachlive.de / express / ksta | gladbachlive.de/news/liveticker-... | Unverified | Live | Plain page | Only dpa paths blocked | Not read | Unclear (follow up) |
| fussballdaten.de, weltfussball.de | fussballdaten.de/bundesliga/<yr>/<md>/<home>-<away>/ticker/ | Unverified | — | Plain page | ClaudeBot, Claude-User `Disallow: /` | — | PERSON-ONLY |
| werder.de | — | — | — | Vercel bot check | Unreadable | — | NO (scripts) |
| t-online, FAZ, SZ, Spiegel, Weser-Kurier, RP, Spox, NDR, Radio Bremen, Transfermarkt | — | — | — | — | Claude blocked | — | PERSON-ONLY at best |
| Bild | — | — | — | — | Anthropic tool refuses domain | — | NO |
| Welt | /sportdaten/ | — | — | — | `*` blocked on /sportdaten/ | — | NO |

### Inferences
- The Bundesliga's thin Sportmonks commentary is best patched by a person reading ZDFheute, with kicker or Sportschau as the second opinion, and the clip to break ties.

### Gaps
- Whether ZDF (or kicker) would license ticker text for our use was not asked; that would be an email, Craig's call.
