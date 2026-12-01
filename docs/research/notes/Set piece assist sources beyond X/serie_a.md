# Serie A set-piece assist sources beyond X (2026/27)

Researched 28 Nov 2026, web search and web fetch only (no browser). "Verified" = seen on the fetched page this session; "unverified" = from a search snippet or not checked.

## Lega Serie A's own match centre and official assist list (legaseriea.it)

### Takeaway
Lega Serie A's site shows per-match "events" pages, but nothing fetched shows assists per goal, there is no documented JSON feed, and its terms forbid robots and data extraction without written consent. No official per-goal assist list was found.

### Cited Findings
- Verified: the Serie A section lists Matchday 13 fixtures linking to match pages (e.g. `/serie-a/match/561c74842f9f41568b1d1bf518b85315/venezia-vs-bologna`) and a top-scorer table with goal totals only, no assists — [legaseriea.it/it/serie-a](https://www.legaseriea.it/it/serie-a)
- Verified: the Venezia–Bologna match page (0-0) shows "No events available" and links to an `/events#events` sub-page; no API URL is referenced in the fetched page (widgets load dynamically, so a hidden API is possible) — [match page](https://www.legaseriea.it/serie-a/match/561c74842f9f41568b1d1bf518b85315/venezia-vs-bologna)
- Not checked: whether a match page with goals names the assist provider. I did not fetch one with goals.
- Verified: an unofficial GitHub project lists undocumented endpoints such as `legaseriea.it/api/stats/live/match?...&season_id=157617&match_day_id=157815`, `/api/season/<id>/championship/A/matchday`, `/api/stats/Classificacompleta` — [FilippoPisello/serie-a-db](https://github.com/FilippoPisello/serie-a-db)
- Verified: the live-match endpoint from that project now returns HTTP 404 — [endpoint](https://www.legaseriea.it/api/stats/live/match?extra_link&order=oldest&lang=en&season_id=157617&match_day_id=157815)
- Verified: terms clause 2.4 says use is for personal, non-commercial purposes only. Clause 5.2 bans extracting or using content, including "raccolte di dati", without express written consent, and bans "data mining, robot o simili dispositivi di acquisizione o estrazione". No licensing contact is given; general contacts are direzione@legaseriea.it and PEC direzioneseriea@legalmail.it — [Terms](https://www.legaseriea.it/terms-and-conditions)
- Unverified: Sky Sport called a 2021/22 assist ranking "definitiva e ufficiale con i dati della Lega Calcio", so the league does hold season assist data — [Sky Sport](https://sport.sky.it/calcio/serie-a/classifica-assist-serie-a-2021-2022) (search snippet only)

### Inferences
- An official Lega assist count probably exists, behind official data partners. Lega's credit is football-statistical, not a fantasy ruling, so it may not match fantacalcio's "assist da fermo" convention. Sportmonks, already used for the Premier League, may carry the same feed's assists.
- Scraping legaseriea.it would breach clause 5.2 outright.

### Gaps
- Whether the match events page lists assists: not fetched for a match with goals.
- The current live API path: the old one returns 404, and finding the new one needs the page's network calls, which I can't see without a browser.
- PianetaFanta's "official assist list" mention: searches found nothing.

## Telegram channels posting per-goal assist rulings

### Takeaway
Neither channel checked posts per-goal assist rulings. Both public previews show only advice or news posts, and they look stale. Telegram is not a usable source on this evidence.

### Cited Findings
- Verified: t.me/s/fantacalcioofficial shows posts 841–860, all line-up advice for giornate 24–35 with bit.ly links, and no assist rulings. The preview shows times but no dates; a 35ª giornata post means it is from a past season's spring, so the channel looks inactive in 2026/27 — [t.me/s/fantacalcioofficial](https://t.me/s/fantacalcioofficial)
- Verified: t.me/s/sosfanta (856 subscribers) carries injury and transfer news with no assist rulings. Its content (Zaniolo and Tonali at Coverciano, Gudmundsson at Genoa) points to roughly autumn 2023, so it is likely stale — [t.me/s/sosfanta](https://t.me/s/sosfanta)
- Not checked: FantaMaster's Telegram (handle not found).

### Inferences
- Fantasy sites push rulings to their own sites and apps, not to Telegram.

### Gaps
- Active 2026/27 Telegram channels for Fantacalcio, FantaMaster or SOS Fanta under other handles: none found.

## Fantacalcio.it terms on automated reading and reuse

### Takeaway
Fantacalcio.it bans automated copying or access, and any reuse or processing of its content or data, without written authorisation. No licensing or partnership programme is published.

### Cited Findings
- Verified: clause 3.1 bans "usare programmi software o altri meccanismi automatici o manuali per copiare o accedere alle pagine della Piattaforma" without written authorisation. Clause 3.2 bans copying, reproducing, processing or disclosing content, and says "tali divieti si estendono anche a qualsiasi elaborazione dei dati". Clause 3.5 bans getting round robot exclusions. Personal, non-commercial viewing is the only allowed use — [Termini e condizioni](https://www.fantacalcio.it/termini-e-condizioni)
- Verified: no licensing or partnership process is described. Contacts are chat@fantacalcio.it plus "Contatti" and "Pubblicità" links — [Termini e condizioni](https://www.fantacalcio.it/termini-e-condizioni)
- Verified: the analysis is "realizzata in tempo reale, e pubblicata pochi minuti dopo" each goal; Giornata 13 is the latest tab — [analisi-assist](https://www.fantacalcio.it/analisi-assist)
- Verified: each goal entry shows minute, scorer, passer, a grade (Soft / Standard / Gold) and a short explanation, e.g. Lazio–Lecce 25' Isaksen from Noslin, "standard". There is no separate "da fermo / su azione" field and no publication timestamp — [analisi-assist/12](https://www.fantacalcio.it/analisi-assist/12)
- Verified: the assist rules say set-piece assists are graded like open-play ones, "Gli assist da fermo, così come quelli in movimento, possono essere categorizzati a discrezione della redazione". The pass must be deliberate. Suggested values are 0.5 / 1 / 1.5 for Soft / Standard / Gold, or a traditional 1 — [Regolamento Assist](https://www.fantacalcio.it/regolamenti/assist)

### Inferences
- A script would need written permission. The only route is to write to Fantacalcio (via Contatti) asking for a data licence; none is advertised.
- Because no type field is shown, a script can't tell from the page alone that a credit came from a corner or free kick; it would need the explanation text or our own event data.

### Gaps
- Whether Fantacalcio sells a B2B data feed: nothing found.

## Other free or cheap feeds (FantaMaster, SOS Fanta, Fantacalcio-Online, Gazzetta)

### Takeaway
FantaMaster and SOS Fanta publish 2026/27 assist rulings within hours, as articles, not data. Fantacalcio-Online has per-giornata assist tables with a "da fermo" type column. None offers a feed, and terms for these three were not checked.

### Cited Findings
- Verified: FantaMaster publishes a "VOTI e ASSIST fantacalcio <match>" article per 2026/27 match, the same day (e.g. Venezia–Bologna, 27-11-2026; Parma–Roma, 21-11-2026). The index doesn't say whether set-piece assists are marked or whose rulings they follow — [fantamaster.it/assist-fantacalcio](https://www.fantamaster.it/assist-fantacalcio/)
- Verified: SOS Fanta runs a "LIVE" article per giornata, "in aggiornamento in tempo reale" (11ª giornata, 8 Nov, 22:15, 2026/27). It lists assist providers per match, not per goal, with no scorers and no da fermo marker. The rulings are "le scelte della redazione Leghe Fantacalcio sui +1", i.e. it echoes Fantacalcio's rulings. SOS Fanta is in the RCS / Gazzanet network — [SOS Fanta 11ª giornata](https://www.sosfanta.com/assist-fantacalcio/tutti-gli-assist-al-fantacalcio-dell11a-giornata-live-ce-il-1-per-hainaut-mazzocchi-rabiot-noslin/)
- Verified: Fantacalcio-Online (F.C.O. Srl) has per-giornata assist tables (player, team, count, type: "su azione", "da fermo", "passaggio decisivo") with no source named and no timestamp; its terms were not fetched — [FCO 2024/25 g15](https://www.fantacalcio-online.com/it/serie-a/2024-2025/analisi-assist/15-giornata)
- Unverified: FCO says it models the chance that a pass is ruled an intentional assist by Gazzetta dello Sport, so it predicts, it doesn't rule. 2025/26 pages exist; 2026/27 pages were not checked — [FCO](https://www.fantacalcio-online.com/it/serie-a/2025-2026/analisi-assist/1-giornata) (search snippet)
- Possible conflict, not settled: FantaMaster lists Venezia–Bologna as played on 27-11-2026, and legaseriea.it shows 0-0 with no events. A search snippet said fantacalcio.it had it unplayed on 29 Nov, but the fetched analisi-assist page showed 27/11 20:45 with "Nessun assist" — [FantaMaster](https://www.fantamaster.it/assist-fantacalcio/), [fantacalcio.it](https://www.fantacalcio.it/analisi-assist)

### Inferences
- FCO's "da fermo" column is the closest thing to a ready set-piece flag. It is a Gazzetta-style estimate, though, and its terms (not checked) are likely as strict as Fantacalcio's.
- No free source both marks set-piece takers per goal and allows reuse. The legally clean route is a licensed data feed (Sportmonks or the league's data partner) that names the corner or free-kick taker, with our own league rule deciding the credit.

### Gaps
- Terms of FantaMaster, SOS Fanta and FCO: not fetched.
- Gazzetta's own assist rulings page for 2026/27: not found.
- Whether a FantaMaster article marks set-piece assists: no article body fetched.
