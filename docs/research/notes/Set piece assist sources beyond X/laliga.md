# Set-piece assist sources beyond X: LaLiga (2026/27)

Researched 28 Nov 2026 with web search and web fetch only (no browser). "Verified" means I read it on the linked page myself. Fetches went through a summarising fetch tool, so quoted text is near-verbatim, not raw source.

## LaLiga's own match centre (laliga.com): assister per goal, JSON feed, terms

### Takeaway
laliga.com match pages carry Spanish minute-by-minute commentary that names the assister in an "Asistencia de X" sentence for most goals. But a corner goal can come with no assist sentence, so the corner taker is not named. No public JSON feed is documented. The commentary is the only place the assister appears; the goal timeline shows scorers only.

### Cited Findings
- VERIFIED: Barcelona 6-1 Alavés (2026/27, jornada 11). Each goal's commentary line is followed by an assist sentence, e.g. "Asistencia de Fermín López después de un pase en profundidad." The goal timeline and header list scorer and minute only, with no assist field. The header and commentary disagree on one goal's minute (46' vs 45+1'). — [laliga.com match page](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-fc-barcelona-deportivo-alaves-11)
- VERIFIED, and the key finding for set pieces: Racing–Real Madrid (jornada 11), goal 3. "Yan Diomande (Real Madrid) remate con la derecha desde fuera del área a la escuadra izquierda tras un saque de esquina" has no "Asistencia" sentence. The corner line before it, "Corner,Real Madrid. Corner cometido por Aarón Martín.", names the defender who conceded the corner, not the taker. — [laliga.com match page](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-r-racing-club-real-madrid-11)
- VERIFIED: the jornada results pages show only scores, referee and broadcaster, with no scorers or assisters. — [jornada 11 results](https://www.laliga.com/laliga-easports/resultados/2026-27/jornada-11)
- VERIFIED: the rendered match page showed no `apim.laliga.com` or other API host, and no embedded JSON. The fetch tool converts pages to text, so scripts may have been dropped; this is not proof there is no feed. — [laliga.com match page](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-fc-barcelona-deportivo-alaves-11)
- VERIFIED, indirect sign of an API behind the site: a paid Apify scraper for LaLiga stats has an "Optional Ocp-Apim-Subscription-Key", which defaults "to the public key embedded in laliga.com". It offers an assists category but only as flat leaderboard rows (per-match not stated), at $7.50 to $8.50 per 1,000 results. — [Apify LaLiga Stats Scraper](https://apify.com/parseforge/laliga-stats-scraper)
- VERIFIED: laliga.com robots.txt allows `/partido/*` and `/estadisticas`, asks for a 30-second crawl-delay, and has no AI-specific rules. — [laliga.com robots.txt](https://www.laliga.com/robots.txt)
- UNVERIFIED (third-party claim): Goalserve's blog describes an "official" `api.laliga.com/v1` with a bearer token. No LaLiga page confirms it. — [Goalserve blog](https://goalserve.com/blog/la-liga-api-guide-what-is-it-and-how-to-use-it)
- UNVERIFIED: an API marketplace listing says LaLiga publishes no public developer API. — [Zyla Labs](https://zylalabs.com/id/857)

### Inferences
- The commentary style ("remate con la derecha…", "Asistencia de X después de…") looks like Opta's auto-commentary. If so, a corner goal would only carry an "Asistencia" line when Opta credits the taker with the assist. The Diomande example shows that sometimes it doesn't, even "tras un saque de esquina". So this source can't reliably credit corner takers.
- A script reading this page would be scraping rendered HTML. The `Ocp-Apim-Subscription-Key` header points to an Azure API Management gateway with a key embedded in the site, which is an undocumented and unlicensed route.
- Some names on the Barcelona page (Anthony Gordon, Rodri, Gabriel Jesus at Barcelona) surprised me. They may be real 2026 transfers or summariser errors; I could not check them.

### Gaps
- I couldn't find the actual JSON endpoint behind laliga.com match pages without browser developer tools, which were off limits.
- I didn't read the general laliga.com legal notice. The `/en-GB/legal-notice` URL returned 404, and the Fantasy-specific "aviso legal fantasy" page ([link](https://www.laliga.com/informacion-legal/aviso-legal-fantasy)) wasn't fetched.
- I didn't measure how soon after a goal the commentary appears. It is live commentary, so probably within minutes, but that is unverified.

## Exact terms: LaLiga Fantasy and Comuniate on automated reading and reuse; any licence

### Takeaway
Both bar reproduction or reuse without written permission. Neither mentions scraping or APIs, and neither offers a licence or partner programme.

### Cited Findings
- VERIFIED, LaLiga Fantasy terms (owned by LaLiga Group International, S.L.). §2: "El Juego se proporciona para uso privado y no comercial." §7: content "no podrán ser reproducidos, copiados, pegados, linkeados, transmitidos… sin la autorización previa y por escrito de LALIGA", and decompiling is barred. §3.6: content not "explotados para ningún fin sin el previo consentimiento por escrito de LALIGA". §6.6 bans automatic submission programs, in contests only. The terms say nothing about bots, scraping or the API in general. §7's list of protected material ("videos, imágenes, diseños, textos, fotografías, software, etc.") doesn't name statistics. — [LaLiga Fantasy condiciones de uso](https://www.laliga.com/informacion-legal/laliga-fantasy/condiciones-de-uso)
- VERIFIED, Comuniate aviso legal §4: "Queda prohibida su reproducción, distribución, comunicación pública o transformación sin autorización expresa." Content belongs to "Comuniate o a terceros licenciantes". Scraping and APIs aren't mentioned, and there is no licence or API offer. The only contact is comuniate@gmail.com. Last updated 11 Oct 2025. — [Comuniate aviso legal](https://www.comuniate.com/aviso_legal.php)
- VERIFIED: Comuniate's robots.txt disallows `/ajax/`, `/php/`, `/intranet/` and `/articulos/` for all crawlers, which probably covers where live data loads. — [Comuniate robots.txt](https://www.comuniate.com/robots.txt)
- VERIFIED, from search snippet only: Jornada Perfecta's aviso legal lists data extraction or collection among prohibited activities. — [Jornada Perfecta aviso legal](https://www.jornadaperfecta.com/aviso-legal/)
- UNVERIFIED: the FutbolFantasy aviso legal snippet threatens civil and criminal action for "uso indebido". I didn't see a specific extraction clause. — [FutbolFantasy aviso legal](https://www.futbolfantasy.com/aviso-legal)

### Inferences
- Comuniate's "terceros licenciantes" wording suggests its live data is licensed from someone else, so even with Comuniate's permission it may not be theirs to relicense.
- The only clean route to either is written permission. Comuniate is a small operator in Badajoz with a Gmail contact, so an email asking is realistic. LaLiga would most likely point to its commercial data partners.

### Gaps
- I found no LaLiga data licence or partner programme page.
- I didn't fetch the full FutbolFantasy notice.

## Telegram channels and other feeds posting per-goal assists

### Takeaway
None of the public Telegram channels I checked post per-goal assist alerts. They post news, lineups, previews and match-report links. Comuniate pushes readers to WhatsApp, not Telegram.

### Cited Findings
- VERIFIED: t.me/comuniate is a discussion group (1,641 members) for "dudas, fichajes e información fantasy", not a broadcast feed. No posts are visible in the preview. — [t.me/s/comuniate](https://t.me/s/comuniate)
- VERIFIED: t.me/futbolfantasy (1.12K subscribers) posts FutbolFantasy article links. Match reports sometimes name an assister in the summary text, e.g. "Oriol Rey as the assister" in a Racing–Levante report, but these are after-match article teasers, not per-goal alerts. Posts show times only. — [t.me/s/futbolfantasy](https://t.me/s/futbolfantasy)
- VERIFIED: t.me/jornadaperfecta (878 subscribers) posts podcasts and YouTube previews. Its latest visible post looks like Sept 2024, so it appears dormant, with no live events. — [t.me/s/jornadaperfecta](https://t.me/s/jornadaperfecta)
- VERIFIED: t.me/actualidadfantasy is active (price lists dated 28/11) and its description mentions "directos de los partidos". The visible posts are news, lineups, betting picks and Comunio prices, with no live goal or assist posts. — [t.me/s/actualidadfantasy](https://t.me/s/actualidadfantasy)
- VERIFIED: the Comuniate article (5 Sep 2026) on its live pages says they show goals, assists, cards and subs, update "prácticamente en tiempo real", and show each team's takers of "córners, faltas directas, faltas indirectas y penaltis". The article doesn't say each goal is linked to its assister, and doesn't name a data source. It points to a WhatsApp channel. — [Comuniate: Directos](https://www.comuniate.com/noticias/37766/directos-de-comuniate-vive-cada-partido-con-puntuaciones-fantasy-estadisticas-y-minuto-a-minuto)
- VERIFIED: a 2023 Comuniate article lists its Telegram group for questions. — [Comuniate Telegram article](https://www.comuniate.com/noticias/704/nuevo-grupo-telegram-comunio-biwenger-liga-fantasy-marca-y-futmondo-para-dudas)

### Inferences
- Comuniate's set-piece taker lists (who takes a team's corners and free kicks) plus a goal "tras un saque de esquina" from laliga.com commentary could let a script guess the taker. It would be a guess, not a credit: a side may have two corner takers.

### Gaps
- I couldn't check Biwenger's or Mister's own Telegram or WhatsApp channels; WhatsApp channels can't be previewed without the app.
- I didn't measure how fast any channel posts.

## Other free or cheap feeds with per-goal assists (Marca/AS live, Mister, others)

### Takeaway
I found no free, licensed per-goal assist feed. The free options are laliga.com commentary (scrape, no licence), LaLiga Fantasy JSON (private use only) and Comuniate (permission needed). The paid ones are Sportmonks (already our supplier), Stats Perform/Opta, Enetpulse, Goalserve and balldontlie.

### Cited Findings
- VERIFIED: the LaLiga Fantasy help centre says an assist is worth 3 points, for the final pass or touch leading to a goal. — [LaLiga Fantasy help](https://laligafantasy.zendesk.com/hc/en-us/articles/115002390453-How-are-my-team-s-points-calculated)
- VERIFIED, listed only: Sportmonks sells a La Liga API with statistics. — [Sportmonks La Liga API](https://www.sportmonks.com/football-api/la-liga-api)
- VERIFIED, listed only: Stats Perform's MA1 feed includes assists among its event types. — [Stats Perform MA1](https://developers.statsperform.com/feed-ma1-detailed-fixtures-results)
- VERIFIED, listed only: Enetpulse and balldontlie sell La Liga APIs. — [Enetpulse](https://enetpulse.com/la-liga-api/); [balldontlie](https://laliga.balldontlie.io/)
- VERIFIED: an unofficial GitHub wrapper reads FotMob for LaLiga stats and is "not affiliated" with FotMob or LaLiga. — [jaschrs/laliga-api](https://github.com/jaschrs/laliga-api)
- VERIFIED: the LaLiga Fantasy API host I tried (`api-fantasy.llt-services.com/api/v3/players`) returned 404. The `fantasy-api.llt-services.com/api/v1/...` endpoint known from the brief was not re-tested. — [tested URL](https://api-fantasy.llt-services.com/api/v3/players)

### Inferences
- For our use, the cleanest answer for crediting corner and free-kick takers is probably Sportmonks event or commentary data, which we already pay for, rather than any Spanish fan site.

### Gaps
- I didn't check Marca's or AS's live minute-by-minute pages, or Mister (Mister Fantasy MD), for per-goal assists or terms; I ran out of my call budget.
- I couldn't confirm whether any of these name the taker on a corner goal that Opta does not credit as an assist.
