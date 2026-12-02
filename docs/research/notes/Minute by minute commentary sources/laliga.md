# LaLiga minuto a minuto and commentary sources

**Contents:** 1. Which sources describe each goal's build-up · 2. Robots and terms for every source in scope · 3. Speed and completeness

Researched 28 Nov 2026. Method: robots.txt read with curl for 40 sites; pages fetched only where robots allows Claude. Gap goals tested: Buchanan 5' and Pau Navarro own goal 67' (Barcelona 3-2 Villarreal, 22 Nov); Carlos Espí 85' (Real Madrid 2-1 Celta, 21 Nov); Grimaldo penalty 90' (Getafe 0-3 Atlético, 22 Nov).

Contents
1. Which sources describe each goal's build-up, with quotes from the gap goals
2. Robots and terms for every source in scope
3. Speed and completeness

## 1. Which sources describe each goal's build-up

### Takeaway
laliga.com's own minuto a minuto (in its page data) is the most complete and settles the Espí and Grimaldo goals, but it is the same Opta-style line text Sportmonks already gives us and is silent on Buchanan and the own goal. The narrative build-up for those two came from crónicas: Villarreal's club site, an Infobae crónica, VAVEL, Bernabéu Digital, Mediotiempo, plus FutbolFantasy's timed log.

### Cited Findings
**laliga.com match page (`https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-<home>-<away>-<jornada>`)**: the server-rendered page holds `__NEXT_DATA__` JSON with `props.pageProps.data.comments[]`, each with `content`, `time` (minute), `period` and `match_comment_kind.id` (8 = goal, 2 = saved shot, 12 = own goal, 16 = penalty won, 13 = penalty conceded, 29 = penalty scored). 105 lines for Real Madrid v Celta, 137 for Barcelona v Villarreal, 107 for Getafe v Atlético (fetched by curl, 28 Nov) — [laliga.com RM v Celta](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-real-madrid-rc-celta-13)
- Espí 85': two lines at minute 85: "Remate parado bajo palos a rás de suelo. Carlos Espí (Real Madrid) remate de cabeza desde muy cerca. Asistencia de Vinícius Júnior con un centro al área." then "¡Gooooool! Real Madrid 2, Celta de Vigo 1. Carlos Espí (Real Madrid) remate con la derecha desde muy cerca al centro de la portería." The goal line itself has no assist; the save line before it names Vinícius. Settles the rebound case — [laliga.com](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-real-madrid-rc-celta-13)
- Grimaldo 90': "Penalti a favor del Atlético de Madrid. Alexander Sørloth sufrió falta en el área." (87') and "Penalti cometido por Djené Dakonam (Getafe) tras una falta dentro del área." then VAR at 89' and the goal at 90'. Settles the penalty won — [laliga.com Getafe v Atlético](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-getafe-cf-atletico-de-madrid-13)
- Buchanan 5': only "¡Gooooool! Barcelona 0, Villarreal 1. Tajon Buchanan (Villarreal) remate con la derecha desde fuera del área por el lado derecho de la portería." No line before it at minutes 3-5 — [laliga.com Barça v Villarreal](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-fc-barcelona-villarreal-cf-13)
- Pau Navarro OG 67': only "Gol en propia puerta de Pau Navarro, Villarreal. Barcelona 3, Villarreal 2." No line naming the cross — [laliga.com Barça v Villarreal](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-fc-barcelona-villarreal-cf-13)
- Corner goals carry the taker in the goal line: "Asistencia de Pedri con un centro al área tras un saque de esquina" (Gerard Martín 57') and "Asistencia de Julián Alvarez con un centro al área tras un saque de esquina" (Cardoso 30') — [laliga.com](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-getafe-cf-atletico-de-madrid-13)

**Villarreal CF club crónica (`villarrealcf.es/es/cronica-<home>-<away>-j<n>-2627/`)**
- Own goal: "en un centro en el área de Eric García que Pau trató de despejar y terminó empujando en las redes." — [Villarreal CF](https://villarrealcf.es/es/cronica-barcelona-villarreal-j13-2627/)
- Buchanan: "Buchanan aprovechó un error defensivo de Fermín" for a long shot (no passer: a Barça giveaway) — [Villarreal CF](https://villarrealcf.es/es/cronica-barcelona-villarreal-j13-2627/)
- Dated 22/11/2026, no time shown — same page.

**Infobae "Crónica del ..." (`infobae.com/america/agencias/YYYY/MM/DD/cronica-del-<home>-<away>-<score>/`)**: agency-style crónica with a ficha listing goals by minute; byline "Newsroom Infobae", tagged EuropaPress (EFE not confirmed).
- OG: "El 3-2 definitivo, en un centro de Eric García, se lo metió en propia puerta Pau Navarro" — [Infobae](https://www.infobae.com/america/agencias/2026/11/22/cronica-del-fc-barcelona-villarreal-cf-3-2/)
- Buchanan: "El primero fusiló desde la frontal, tras un grave error de Fermín regalando el balón" — same page.
- Espí: "En un centro de Vinícius, el ex del Levante ganó dos veces el balón en área pequeña" — [Infobae](https://www.infobae.com/america/agencias/2026/11/21/cronica-del-real-madrid-rc-celta-2-1/)

**FutbolFantasy match page (`futbolfantasy.com/partidos/<id>-<home>-<away>`)**: a "Directo" tab with a timed event log (mm:ss).
- At 04:00 "El gol ha venido provocado por un error de Fermín López", then 04:02 the Buchanan goal; for the OG the line a minute before is "Centro de Eric Garcia", then 66:08 "¡GOL en propia puerta de Pau Navarro!" (WebFetch summary of the page) — [FutbolFantasy](https://www.futbolfantasy.com/partidos/22545-barcelona-villarreal)

**Mediotiempo (Mexico) resumen**: staff crónica, dated 21.11.2026 16:02 Mexico City time. Espí's first attempt was a header "que despejó el portero", then he scored "aprovechando el rechace de ese mismo cabezazo"; Bellingham's goal: Vinícius "cediendo la pelota para Mbappé", who "habilitó a Bellingham" — [Mediotiempo](https://www.mediotiempo.com/futbol/la-liga/resumen-partido-real-madrid-vs-celta-de-vigo-laliga-2026)

**VAVEL España / Bernabéu Digital (search snippets only, not fetched)**: VAVEL says Radu saved the point-blank header and the rebound fell to Espí; Bernabéu Digital says Vinícius crossed from the left, Espí headed, Radu parried and Espí scored the rebound — [VAVEL](https://www.vavel.com/es/futbol/2026/11/21/celta-de-vigo/1280214-una-agonica-remontada-impide-la-gesta-celeste-en-el-bernabeu.html), [Bernabéu Digital](https://www.bernabeudigital.com/primer-plano/carlos-espi-rescata-real-madrid-cronica-real-madrid-2-1-celta-348972)

**Marca, AS, Mundo Deportivo, Sport, El País, El Mundo, ABC, COPE, SER**: not fetched (robots, see section 2). A search for Marca/AS on the Espí goal returned no Marca or AS result, only El Español, VAVEL, Bernabéu Digital and Mundiario — [search, 28 Nov] (no URL).

### Inferences
- laliga.com's text and Sportmonks' English commentary look like the same Opta-style feed ("Remate parado bajo palos", the kind ids, "Asistencia de" ≈ "Assisted by"). If so, laliga.com adds nothing a script doesn't already have from Sportmonks; it is useful to a person only as a Spanish copy. Worth one check: compare Sportmonks' lines for Real Madrid v Celta 85'.
- In this test the build-up that the feed left blank (OG cross, Buchanan from a giveaway) was in crónicas, not in any live text. A person on the panel reading the scoring or conceding club's crónica, or the Infobae/agency crónica, would have settled both.
- Buchanan's goal came from a Barça giveaway, so under our rules there is no assist to award; the sources agree on this.

### Gaps
- No real minuto a minuto from Relevo, RTVE, Onda Cero, Movistar or DAZN was found for these games; searches returned none. Relevo's and RTVE's live blogs (if they exist for these games) were not tested.
- The Infobae crónica's agency (EFE or Europa Press) is unconfirmed.
- fcbarcelona.es, realmadrid.com and atleticodemadrid.com crónicas for these games were not fetched (call budget).

## 2. Robots and terms for every source in scope

### Takeaway
Almost all Spanish national papers block Claude in robots.txt (Prisa, Unidad Editorial, Vocento, Godó, COPE, Joly, 20minutos). Those that allow Claude (laliga.com, club sites, EFE, RTVE, Relevo, Infobae, FutbolFantasy, VAVEL, Mediotiempo) mostly limit use to personal use in their terms, and EFE bans scraping outright. So nothing found is clearly SCRIPT-OK; the useful ones are PERSON-ONLY.

### Cited Findings (robots.txt read 28 Nov by curl; terms quotes from the URL given)
- **laliga.com**: robots `User-agent: *` ... `Allow: /partido/*`, `Crawl-delay: 30`; no Claude line. Terms: "Los Contenidos a los que el Usuario acceda a través de la Web son para su uso personal y no comercial." — [robots](https://www.laliga.com/robots.txt), [aviso legal](https://www.laliga.com/aviso-legal/legal-web). PERSON-ONLY.
- **Marca** and **El Mundo** (Unidad Editorial): one group `User-agent: ClaudeBot / Claude-User / Claude-SearchBot / anthropic-ai ...` ending `Disallow: /` (marca line 368) — [Marca robots](https://www.marca.com/robots.txt), [El Mundo robots](https://www.elmundo.es/robots.txt). NO for scripts; a person may read.
- **AS, El País, Cadena SER** (Prisa): "User-agent: ClaudeBot / Disallow: /" and "User-agent: Claude-User / Disallow: /" — [AS robots](https://as.com/robots.txt), [El País](https://elpais.com/robots.txt), [SER](https://cadenaser.com/robots.txt).
- **ABC, Las Provincias, El Correo** (Vocento): group with Claude-SearchBot, Claude-User, ClaudeBot ending "Disallow: /" under "#END IA TRAINING" — [ABC](https://www.abc.es/robots.txt), [Las Provincias](https://www.lasprovincias.es/robots.txt), [El Correo](https://www.elcorreo.com/robots.txt).
- **Mundo Deportivo, La Vanguardia** (Godó): "User-agent: ClaudeBot / Disallow: /" (Claude-User not named) — [MD](https://www.mundodeportivo.com/robots.txt), [LV](https://www.lavanguardia.com/robots.txt). Not fetched.
- **20minutos**: "User-agent: ClaudeBot" and anthropic-ai, "Disallow: /" — [robots](https://www.20minutos.es/robots.txt).
- **COPE**: "User-agent: ClaudeBot / Disallow: /" and anthropic-ai — [robots](https://www.cope.es/robots.txt).
- **Diario de Sevilla** (Joly): "User-agent: ClaudeBot / Disallow: /" — [robots](https://www.diariodesevilla.es/robots.txt).
- **Diario de Navarra**: "User-agent: anthropic-ai / Disallow: /" — [robots](https://www.diariodenavarra.es/robots.txt).
- **Sport, El Periódico, Faro de Vigo, Superdeporte** (Prensa Ibérica): robots.txt answers HTTP 406 with an HTML page to a script, so unreadable; not pursued (bot check).
- **ElDesmarque**: robots.txt "Access Denied" (Akamai). **BeSoccer**: "Forbidden". Not pursued.
- **Onda Cero**: `User-agent: *` with path-only disallows; no Claude line — [robots](https://www.ondacero.es/robots.txt). Terms not checked.
- **RTVE**: Claude not named; "Disallow: /" applies only to a list of old crawlers (Wget, Zeus ...) — [robots](https://www.rtve.es/robots.txt). Terms page returned no readable text to curl.
- **EFE**: no Claude line; only CloudflareBrowserRenderingCrawler is fully blocked — [robots](https://efe.com/robots.txt). Terms: "queda estrictamente prohibida cualquier forma de extracción automatizada de datos (scraping), así como el uso de los contenidos de este sitio web para la minería de textos y datos (TDM)" — [EFE aviso legal](https://efe.com/aviso-legal/). PERSON-ONLY.
- **Relevo**: "User-agent: ClaudeBot / Allow: /" — [robots](https://www.relevo.com/robots.txt). Terms page gave no reuse clause to a text grep; unverified.
- **Villarreal CF**: robots "User-Agent: * / Allow: /". Terms allow copying only "con el exclusivo ánimo de obtener la información contenida para uso personal y privado" — [aviso legal](https://villarrealcf.es/es/aviso-legal/). PERSON-ONLY.
- **realmadrid.com, fcbarcelona.es, atleticodemadrid.com, rccelta.es, getafecf.com**: robots `User-agent: *` with only small path disallows; terms not readable by curl (JS) — robots files at each domain.
- **Infobae**: robots `User-agent: *`, no Claude line. Terms: "INFOBAE se opone de manera expresa a que la reproducción de sus páginas pueda ser considerada una cita" — [Infobae terms](https://www.infobae.com/terminos-y-condiciones/). PERSON-ONLY.
- **FutbolFantasy**: robots "User-agent: * / Disallow:" (all allowed). Terms threaten to disqualify accounts using "sistemas automatizados" (about accounts, not reading) — [aviso legal](https://www.futbolfantasy.com/aviso-legal). Reuse of its log is not cleared; treat as PERSON-ONLY.
- **VAVEL**: "User-agent: ClaudeBot / Allow: /" — [robots](https://www.vavel.com/robots.txt). Terms not found.
- **Mediotiempo, El Español, Mundiario, SI**: no Claude line in robots (checked 28 Nov). Terms not checked.

### Inferences
- The only sources that are both Claude-allowed and free of a written reuse ban are ones whose terms we could not read (Relevo, RTVE, Onda Cero, VAVEL, Mediotiempo). They are not cleared; a person should read their terms before any script use.

### Gaps
- Movistar Plus+ and DAZN text live: not checked (app/subscription products).
- Regional papers' terms not read.

## 3. Speed and completeness

### Takeaway
laliga.com's minuto a minuto is live and covers every LaLiga match (it is the league's own page); crónicas land from minutes to about an hour after full time; club crónicas the same day.

### Cited Findings
- laliga.com commentary lines exist for all three tested matches, 105-137 lines each — [laliga.com](https://www.laliga.com/partido/temporada-2026-2027-laliga-ea-sports-fc-barcelona-villarreal-cf-13)
- Infobae Real Madrid v Celta crónica stamped "21 Nov, 2026 05:45 p. m. EST" (23:45 in Spain) — [Infobae](https://www.infobae.com/america/agencias/2026/11/21/cronica-del-real-madrid-rc-celta-2-1/)
- Mediotiempo's crónica stamped 21.11.2026 16:02 Mexico City (23:02 in Spain) — [Mediotiempo](https://www.mediotiempo.com/futbol/la-liga/resumen-partido-real-madrid-vs-celta-de-vigo-laliga-2026)
- Villarreal crónica dated 22/11/2026 (same day) — [Villarreal CF](https://villarrealcf.es/es/cronica-barcelona-villarreal-j13-2627/)

### Inferences
- If Real Madrid v Celta kicked off at 21:00 (not checked), the Mediotiempo crónica came about as the match ended and Infobae's about 45 minutes later.
- Crónicas exist for every LaLiga game from the clubs and the agency feeds; national-paper narrative live blogs tend to cover big games only (not tested).

### Gaps
- Kick-off times not checked, so delays are estimates.
- Whether laliga.com fills the text live during the match (vs after) was not watched live.
