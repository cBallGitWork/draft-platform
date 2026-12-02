# LaLiga check: verdicts on the researcher's notes

**Contents:** 1. Verdicts per source · 2. Gap goals re-checked · 3. Missed sources · 4. What changes

Checked 28 Nov 2026 by curl (user agent Claude-User) and WebSearch. No browser. No bot checks, logins or paywalls passed. laliga.com was read with a 30-second gap between requests, as its robots.txt asks.

Contents
1. Verdicts per source
2. Gap goals re-checked
3. Missed sources
4. What changes

## 1. Verdicts per source

**laliga.com minuto a minuto: CONFIRMED, PERSON-ONLY**
- Build-up: the quotes match the page data exactly. Real Madrid v Celta at 85': "Remate parado bajo palos a rás de suelo. Carlos Espí (Real Madrid) remate de cabeza desde muy cerca. Asistencia de Vinícius Júnior con un centro al área." Barça v Villarreal: Buchanan's 5' line has no assist; the 67' line is only "Gol en propia puerta de Pau Navarro, Villarreal. Barcelona 3, Villarreal 2." Getafe v Atlético at 87': "Penalti a favor del Atlético de Madrid. Alexander Sørloth sufrió falta en el área." Line counts are 105, 137 and 107, as they said.
- Robots: `User-agent: *` ... `Allow: /partido/*` ... `Crawl-delay: 30`. No Claude line. New detail: `Disallow: /en-*/*` and `Disallow: /es-*/*`, so the English and regional copies (/en-GB/match/...) are off limits. Only the plain /partido/ path is allowed.
- Terms: the page has moved to https://www.laliga.com/informacion-legal/legal-web (the old URL redirects there). The quote is exact: "Los Contenidos a los que el Usuario acceda a través de la Web son para su uso personal y no comercial." The page also bars "(b) reproducir o copiar, distribuir ... adaptar, transformar o modificar los Contenidos" without permission.
- Speed (new, watched live): I polled Málaga v Athletic (kick-off 15:15 UTC). At 17:01:50 UTC the latest line was 82'. At 17:03:48 it was 84', and at 17:06:20 it was 87'. The header `cache-control: public, max-age=30` means the page is cached for 30 seconds at most. So it updates live, a few minutes behind play. That game also had several goal lines with no assist (Berenguer 34', Rincón 44', Niño 49' and 82'), so gaps are common.

**Club crónicas: CORRECTED (the verdict stays PERSON-ONLY)**
- Villarreal: quotes confirmed. "en un centro en el área de Eric García que Pau trató de despejar y terminó empujando en las redes" and "Buchanan aprovechó un error defensivo de Fermín". Dated 22/11/2026. Terms quote exact: "para uso personal y privado. Se prohíbe expresamente su utilización con fines comerciales" (https://villarrealcf.es/es/aviso-legal/).
- Correction 1: the Barça and Real Madrid terms can be read by curl, contrary to the notes.
  - FC Barcelona: "La PERSONA USUARIA únicamente tiene derecho a un uso privado de los mismos, sin ánimo de lucro" (https://www.fcbarcelona.com/es/aviso-legal).
  - Real Madrid bans scripts outright: "tilizar secuencias de comandos automatizados o screen scraping para recopilar información" [sic] (https://www.realmadrid.com/es-ES/legal/aviso-legal).
  - Both sites' robots files are `User-agent: *` with only small path blocks.
- Correction 2: the scoring club's crónica gives the most build-up; the conceding club's can give none.
  - Barça: "con una gemialidad de Lamine Yamal, un centro tenso de Eric y un rechace a la propia portería de Pau Navarro" (https://www.fcbarcelona.com/es/futbol/primer-equipo/noticias/4612696/barca-villarreal-a-la-heroica-3-2). This names the pass before the cross as well.
  - Real Madrid: "Vini Jr. puso un buen centro que el delantero remató de cabeza. Radu detuvo su primer intento, pero el valenciano aprovechó el rechace" (https://www.realmadrid.com/es-ES/noticias/futbol/primer-equipo/cronicas/cronica-real-madrid-celta-j13-liga-21-11-2026).
  - Celta's report only says Espí "scored to seal a 2–1 victory".

**Infobae agency crónica: CONFIRMED, PERSON-ONLY**
- Quotes exact: "El 3-2 definitivo, en un centro de Eric García, se lo metió en propia puerta Pau Navarro"; "tras un grave error de Fermín regalando el balón"; "En un centro de Vinícius, el ex del Levante ganó dos veces el balón en área pequeña".
- Source: both pages are tagged "Temas Relacionados EuropaPress", so this is the Europa Press wire.
- Terms exact: "INFOBAE se opone de manera expresa a que la reproducción de sus páginas pueda ser considerada una cita". Section 3.4 adds "está prohibido modificar, copiar, reutilizar, explotar, reproducir ..." without written permission.
- Speed (kick-off now checked in laliga.com page data):
  - Real Madrid v Celta kicked off 21:00 CET; the crónica is stamped 23:45 CET, about 50 minutes after full time.
  - Barça v Villarreal kicked off 14:00 CET (VAVEL's live blog has full time at 16:08 CET); the crónica is stamped 16:45 CET, about 37 minutes after.

**FutbolFantasy Directo log: CORRECTED (the verdict stays PERSON-ONLY)**
- Correction: "Centro de Eric Garcia" is not a minute before the own goal. It is one second before: "66:07 - Centro de Eric Garcia . ... 66:08 ¡GOL en propia puerta de Pau Navarro !" So in practice the log does tie the cross to the goal. Buchanan: "04:00 El gol ha venido provocado por un error de Fermín López", then 04:02 the goal. Confirmed.
- Robots: `User-agent: * / Disallow:`, so everything is allowed. Confirmed.
- Terms: the "sistemas automatizados" line is about accounts, as they said. The IP clause grants no rights: "sin que puedan entenderse cedidos al usuario ninguno de los derechos de explotación sobre los mismos más allá de lo estrictamente necesario para el correcto uso del sitio web" (https://www.futbolfantasy.com/aviso-legal).

**Mediotiempo: CORRECTED (terms now read; the verdict stays PERSON-ONLY)**
- Quotes exact: "tras un centro de Vinícius que despejó el portero. Otro, con un pie, aprovechando el rechace de ese mismo cabezazo".
- Robots: `User-agent: *`, `Crawl-delay: 10`, no Claude line.
- Terms (new): scraping is banned: "Usted no: (i) participará en navegar por la red, en "raspar (scraping) la pantalla", "raspar (scraping) la base de datos" ..." It is also "sólo para su uso personal, no comercial" (https://www.mediotiempo.com/terminos-y-condiciones).
- Speed: stamped 23:02 CET, about 7 minutes after full time.

**VAVEL / Bernabéu Digital: CORRECTED (the verdict stays PERSON-ONLY)**
- Both pages can be fetched (robots allow those paths), so we now have real quotes, not search snippets.
  - VAVEL: "Después de una buena parada de Radu a bocajarro como respuesta a un cabezazo del delantero, el rechace acabaría en los pies del ex del Levante". Published 21 Nov, 23:35 CET.
  - Bernabéu Digital: "Vinicius puso un centro desde la izquierda, Espí remató de cabeza, Radu rechazó y el delantero valenciano recogió el rechace".
- VAVEL terms (new) ban bots: "cualquier uso automatizado destinado o diseñado para recabar información sobre el Servicio o a partir de él, incluidos, entre otros, bots, crawlers, spiders, robots" (https://www.vavel.com/es/terms-and-privacy.html). Its legal notice allows only "la cita breve con mención de la fuente y enlace".
- Bernabéu Digital: only a privacy-policy link was found; terms still unread.

**EFE: UNVERIFIABLE**
- https://efe.com/robots.txt and https://efe.com/aviso-legal/ now return HTTP 403 with a "Checking search engine crawler..." challenge page. I did not get past it.
- WebSearch also refuses efe.com ("not accessible to our user agent").
- So I could not re-check the scraping-ban quote. Keep EFE PERSON-ONLY at best.

**Relevo: CORRECTED (the verdict stays PERSON-ONLY)**
- Robots confirmed: `User-agent: ClaudeBot / Allow: /`. Claude-User falls under `User-agent: * / Allow: /`.
- Terms (new): "habilita un uso personal y no comercial de la propia información por parte de los Usuarios ... Queda prohibida la reproducción total o parcial" (https://www.relevo.com/aviso-legal.html).
- No live text found. Its match pieces (barcelona-villarreal-remontada-pedri, getafe-atletico-simeone-record-victorias) give no build-up for the gap goals.
- WebSearch refuses relevo.com.

**RTVE / Onda Cero: UNVERIFIABLE**
- RTVE's robots (redirects to /akamai/robots.txt): `User-Agent: *` with path blocks only, no Claude line.
- No live text found. WebSearch refuses rtve.es, so it cannot be searched.

**Marca / El Mundo: CONFIRMED (robots block)**
- marca.com group from line 340: `User-agent: ClaudeBot`, `Claude-User`, `Claude-SearchBot`, `anthropic-ai`, `claude-web` ... `Disallow: /`. The same group is in elmundo.es at line 344.

**AS / El País / SER: CONFIRMED (robots block)**
- as.com and elpais.com: `User-agent: Claude-User / Disallow: /` and `User-agent: ClaudeBot / Disallow: /`. AS also blocks `Claude-Extension`.
- cadenaser.com redirected (301); not re-read.

**ABC / Vocento: CONFIRMED (robots block)**
- abc.es lines 103-104: Claude-User and ClaudeBot in a group ending `Disallow: /`.

**Mundo Deportivo, La Vanguardia, 20minutos, COPE, Diario de Sevilla: CONFIRMED (robots block)**
- New: COPE also has `User-agent: Claude-User / Disallow: /` (line 408).

**Prensa Ibérica, ElDesmarque, BeSoccer: CORRECTED**
- Sport, El Periódico, Faro de Vigo and Superdeporte now answer robots.txt with 200, not 406. They block Claude by name: `User-agent: Claude-User / Allow: /*-bc- / Allow: /ideas/ / Disallow: /`. The verdict stays NO, but the reason is a robots block, not a bot check.
- ElDesmarque now answers 200: `User-agent: *` with path blocks only, so Claude is allowed. Its terms forbid reuse: "está prohibido modificar, copiar, reutilizar, extraer, explotar, reproducir ..." (https://www.eldesmarque.com/terminos-condiciones-uso.html). So it is PERSON-ONLY, not NO. No minuto a minuto was found for the gap games, only previews and reaction pieces.
- BeSoccer still answers 406.

**Movistar Plus+ / DAZN: UNVERIFIABLE** (subscription apps; not checked; NO stands)

## 2. Gap goals re-checked

- **Espí 85':** settled, now with five real quotes: laliga.com, Infobae, Mediotiempo, VAVEL, Bernabéu Digital, and the realmadrid.com crónica.
- **Grimaldo penalty:** settled by laliga.com (Sørloth fouled, Djené conceded). Relevo only says "Grimaldo cerró el partido con un penalti".
- **Buchanan 5':** settled as a giveaway with no passer, and five sources agree:
  - Villarreal: "error defensivo de Fermín".
  - Barça: "Buchanan ha aprovechado un mal pase de Fermín".
  - Infobae.
  - FutbolFantasy.
  - VAVEL USA live: "after a mistake by the Barcelona defense on a clearance".
- **Pau Navarro OG 67':** settled as Eric García's cross. Barça's crónica also names Yamal's move before it. Goal.com: "Pau Navarro turned García's cross into his own net".

## 3. Missed sources

- **VAVEL live blogs** (en-us "live score" pages; Spanish editions likewise). Real live text with times, e.g. "5' 8:12 AM ET ... fired a shot from outside the box after a mistake by the Barcelona defense on a clearance". The own goal is described "after trying to clear a cross from the right" but the crosser is not named. Posted within minutes. Robots allow it; the terms ban bots, so PERSON-ONLY. https://www.vavel.com/en-us/soccer/2026/11/22/1280254-barcelona-vs-villarreal-live-score-laliga.html
- **Scoring-club crónicas from fcbarcelona.com and realmadrid.com.** These gave the richest build-up (quotes above). PERSON-ONLY; Real Madrid bans scraping.
- **Europa Press** (the wire behind Infobae). europapress.es robots: `User-agent: *` with path blocks, no Claude line. WebSearch refuses europapress.es. Terms not read; the article URL for these games was not found.
- **Goal.com match news** (English and es-mx). It names García's cross for the own goal and "Fermín López failed to spot the Canadian" for Buchanan. Robots: `User-agent: * / Allow: /`. The terms page was not found (only /en/legal/goal-e, about AI labels).
- **Sky Sports live text** (skysports.com/football/<home>-vs-<away>/live/<id>). Robots allow /football/; it covers LaLiga. Not found for these games, so build-up is unverified.
- **ESPN / ESPN Deportes commentary:** blocked. `Disallow: /soccer/commentary` (espn.com) and `Disallow: /futbol/comentario` (espndeportes) apply to all agents, and espn.com also has `User-agent: anthropic-ai / Disallow: /`.
- **Crónica Global / Culemanía** (El Español group): found in search for Barça v Villarreal; not fetched or checked.
- **Flashscore, Sofascore, FotMob, 365Scores** (event-data sites):
  - Flashscore's robots `Disallow: /en-directo/`.
  - Sofascore's robots answers 403.
  - FotMob allows all but `/api/*`.
  - None gives narrative build-up beyond assist fields; not tested further.
- **Sportmonks' own commentary** (already paid for): the notes' unchecked idea that laliga.com's text is the same Opta-style feed is still open. Compare Real Madrid v Celta 85' in Sportmonks' commentary before treating laliga.com as adding anything.

## 4. What changes

- Still nothing is SCRIPT-OK for LaLiga. Every source that allows Claude in robots.txt limits use in its terms to personal use, or bans bots or reuse outright.
- Best person-read route for a gap goal:
  1. laliga.com's minuto a minuto (live, a few minutes behind).
  2. Then the scoring club's crónica, or the Europa Press/Infobae crónica (about 40-50 minutes after full time).
  3. FutbolFantasy's mm:ss log, which ties a cross to a goal down to the second.
