# Official fantasy games and their public data

**Contents:** Q1. Which games publish per-player assists in a public, readable form, and how fast? · Q2. Do terms and robots allow automated reading? · Q3. How does each game rule rebounds, penalties won, deflections and set pieces? · Ranked shortlist for the dubious goals panel (this slice)

Scope: which official or major fantasy games publish per-player assists, how fast, whether a script may read them, and one real example where it could be done legitimately. Checked 28 Nov 2026 with curl and WebFetch only; no logins, no browser. Builds on the two earlier reports (`reports/Fantasy assist accounts on X.md`, `reports/Set piece assist sources beyond X.md`), which already covered Fantacalcio.it, Lega Serie A, LaLiga Fantasy, Comuniate, bundesliga.com, kicker, LigaInsider, Kickbase's assist policy and Fantasy SPFL's login wall. Those are summarised, not redone.

## Q1. Which games publish per-player assists in a public, readable form, and how fast?

### Takeaway
Only Fantasy Premier League gives open, login-free JSON with per-player assists, and it updates during the match: at 16:08 UTC on 28 Nov 2026, first-half goals and assists in Leeds v Coventry (46 min) and Man Utd v Brentford (48 min) were already in it. Biwenger also has open JSON with per-match goal minutes, but no confirmed assist field. Every other game is app-only, behind a login, or both.

### Cited Findings
**Fantasy Premier League (PL only)**
- `bootstrap-static`, `event/{gw}/live/` and `fixtures/?event={gw}` all answered HTTP 200 with no login on 28 Nov 2026. `bootstrap-static` was 1.8 MB; GW11 was marked finished with `data_checked: true` and GW12 was current. — [bootstrap-static](https://fantasy.premierleague.com/api/bootstrap-static/)
- **Live example, GW12, read at 16:08 UTC on 28 Nov 2026.** The fixtures endpoint showed these goals and assists: NFO 3-2 CHE (90 min): goals Gibbs-White 2, Igor Jesus 1, Emegha 2; assists Delap, Muñoz, Schlager, Neto 2. LEE 2-0 COV (46 min): goals Longstaff, Calvert-Lewin; assists Ampadu, Longstaff. MUN 0-2 BRE (48 min): goals Wilson 2; assists O.Dango 2. The live endpoint matched it, e.g. "O.Dango g 0 a 2 mins 48". — [fixtures?event=12](https://fantasy.premierleague.com/api/fixtures/?event=12), [event/12/live](https://fantasy.premierleague.com/api/event/12/live/)
- **Finished example, GW11.** Man City 1-1 Fulham, 21 Nov 2026: goals Anderson (MCI) and Muniz (FUL); the only assist is Bobb (FUL), so City's goal has no assister. Bournemouth 2-0 Forest: Kluivert and Evanilson scored, Hill and Tavernier assisted. Ødegaard's live row reads `"assists": 1, "expected_assists": "0.43"`, with points `{"identifier": "assists", "points": 3}` and a `"modified": false` flag. — [fixtures?event=11](https://fantasy.premierleague.com/api/fixtures/?event=11), [event/11/live](https://fantasy.premierleague.com/api/event/11/live/)
- **Response headers.** The live response had `cache-control: max-age=0, no-cache, no-store, must-revalidate`; one copy carried `age: 8`, so the CDN served it about 8 seconds old. — [event/12/live](https://fantasy.premierleague.com/api/event/12/live/)
- **Limits of the data.** It gives counts per player per fixture only. There is no goal minute and no "this assist belongs to that goal" link (seen in the JSON above). Pairing an assist with a goal means polling and diffing, or matching to Sportmonks' event minutes.
- **How fast it is ruled.** The PL says Opta analysts at Stockley Park often make the final decision "within seconds". Contested goals show TBC first; one stayed TBC for about 24 hours (Kroupi v Palace, GW8 2025/26). — [Premier League](https://www.premierleague.com/en/news/4499344), [Fantasy Football Scout](https://www.fantasyfootballscout.co.uk/2025/10/20/why-semenyo-was-not-given-a-second-assist-in-fpl-gameweek-8) (both from the earlier report)

**Biwenger (LaLiga; AS-owned)**
- `cf.biwenger.com/api/v2/competitions/la-liga/data` answered 200 with no login. It lists every player with points, price, status and the season's rounds (2026/27 "Jornada 1" onward). Its scoring systems are Diario AS, Feeberse, SofaScore, two averages, "Estadísticas" (stats) and Biwenger Social. — [competition data](https://cf.biwenger.com/api/v2/competitions/la-liga/data?lang=es&score=5)
- The player endpoint gives match reports with numbered events and minutes. Raphinha, Barcelona 6-1 Alavés (Jornada 11) has `{'type': 1, 'metadata': 8}`, `{'type': 1, 'metadata': 41}` and `{'type': 4, 'metadata': 62}`: type 1 looks like a goal at minutes 8 and 41. No event type was confirmed as an assist. — [player raphinha](https://cf.biwenger.com/api/v2/players/la-liga/raphinha?lang=es&fields=*,reports(points,home,events,status,match(*,round,home,away))&score=3)

**Kickbase (Bundesliga)**
- The API answered HTTP 403 without a login (`api.kickbase.com/v4/competitions/1/players`). — [api.kickbase.com](https://api.kickbase.com/v4/competitions/1/players)
- Earlier report: Kickbase follows the official league assists (Stats Perform/Opta), corrects them within 24 hours, and locks points the day after the round. — [Kickbase help](https://en.help.kickbase.com/help/how-are-points-calculated-in-kickbase)

**The rest (from the earlier reports, plus today's checks)**
- **Fantasy SPFL:** data behind a login ("Unauthorized"). Its robots file is open (`User-agent: *` / `Allow: *`), but nothing is public to read. — [robots](https://fantasy.spfl.co.uk/robots.txt), [private endpoint](https://fantasy.spfl.co.uk/v2/private/journee)
- **Bundesliga Fantasy Manager:** has three assist kinds ("Assist", "Goal Created", "Indirect assist"), shown only in the app. — [bundesliga.com](https://www.bundesliga.com/en/bundesliga/news/2026-27-fantasy-manager-updated-points-scoring-38329)
- **LaLiga Fantasy:** app only. The web page is a download landing page, and fantasy.laliga.com/robots.txt returned 404 (an HTML page). — [fantasy.laliga.com](https://fantasy.laliga.com/robots.txt)
- **Mister (Mundo Deportivo):** a JavaScript app (title "Loading...", scripts from s3.forge.fans). No public data found. — [mister.mundodeportivo.com](https://mister.mundodeportivo.com/)
- **Fantacalcio.it** (Serie A's official game since 2021/22; Lega owns 51%): rules each goal's assist on its analisi-assist page within minutes, set pieces included. — [analisi-assist](https://www.fantacalcio.it/analisi-assist)
- **"Serie A Fantasy":** fantasy.legaseriea.it did not resolve (curl code 000). — [fantasy.legaseriea.it](https://fantasy.legaseriea.it/)

### Inferences
- FPL is the only open, near-live per-player assist list among the five leagues' games, and it covers the PL only.
- Biwenger's open JSON would at best give goal minutes per player, not assist rulings, and its terms rule it out anyway (Q2).

### Gaps
- FPL's lag after a goal wasn't timed against the goal itself. The evidence is that it held first-half assists at minute 46-48 and was served about 8 seconds stale.
- Biwenger's event type numbers aren't documented; whether any type means "assist" is unconfirmed.
- Comunio's and Mister's assist data and their sources (kicker grades, SofaScore, own stats) weren't checked.

## Q2. Do terms and robots allow automated reading?

### Takeaway
None of the games clearly allows a commercial site to read them by script. FPL has no robots file, but the Premier League's site terms say personal use only and no database built from downloaded material without written approval. Kickbase bans data mining in writing. Biwenger requires written permission for any use. Comunio's robots file blocks its own terms page, so it wasn't read.

### Cited Findings
- **FPL robots:** fantasy.premierleague.com/robots.txt returns the site's HTML page, so there is no robots file. — [robots.txt](https://fantasy.premierleague.com/robots.txt)
- **FPL's own terms** load by JavaScript; WebFetch got only the title, so they weren't read. — [help/terms](https://fantasy.premierleague.com/help/terms)
- **Premier League site terms** (the page doesn't name FPL; no date beyond © 2026):
  - "The Website and App must not be used in any other way, including for commercial purposes"
  - "you may not otherwise reproduce, re-utilise or redistribute it"
  - no "creating a database (electronic or otherwise) that includes material downloaded" without "our prior written approval"
  - Source: [premierleague.com terms](https://www.premierleague.com/terms-and-conditions)
- **Kickbase general terms:**
  - bans "the use of software that enables "data mining" or otherwise intercepts or collects information related to the Game"
  - "Commercial use or resale is prohibited without prior consent."
  - Robots, for Cloudflare-managed bots: `Content-Signal: search=yes,ai-train=no,use=reference`, `Allow: /`
  - Sources: [Kickbase AGB](https://www.kickbase.com/en/agbs), [robots](https://www.kickbase.com/robots.txt)
- **Biwenger legal notice** (Biwenger S.L.U., with Diario AS as joint data controller): "la reproducción total o parcial, uso, explotación, distribución y comercialización, requiere en todo caso de la autorización escrita previa por parte del prestador" (reproduction, use or sale needs the provider's prior written permission). Its robots file allows the API path but disallows `/api/v2/rounds/status/`, `/round/` and `/league/`. — [biwenger.com/legal](https://www.biwenger.com/legal/), [robots](https://cf.biwenger.com/robots.txt)
- **Comunio** (comunio.de / comunio.es) robots: `Disallow: /infos/termsAndConditions/` and `Disallow: /game/*`, so the terms weren't fetched and the game pages are closed to bots. — [comunio.de robots](https://www.comunio.de/robots.txt), [comunio.es robots](https://www.comunio.es/robots.txt)
- **Mister** robots: `Disallow: /ajax`, `/action`, `/admin`. No terms page was found in its HTML. — [robots](https://mister.mundodeportivo.com/robots.txt)
- **Fantasy SPFL** robots allows everything, but the data needs a login (above). — [robots](https://fantasy.spfl.co.uk/robots.txt)
- **Bundesliga Fantasy Manager** robots: the template has its "ban all" lines commented out. bundesliga.com's legal notice bans bots and automated downloads (earlier report). — [robots](https://fantasy.bundesliga.com/robots.txt), [Rechtliche Hinweise](https://www.bundesliga.com/de/bundesliga/info/rechtliche-hinweise)
- From the earlier reports:
  - **Fantacalcio.it** bans "programmi software o altri meccanismi automatici" (software or other automatic means) and "qualsiasi elaborazione dei dati" (any processing of the data) without written permission. — [Termini](https://www.fantacalcio.it/termini-e-condizioni)
  - **LaLiga Fantasy** is "uso privado y no comercial" (private, non-commercial use). — [condiciones](https://www.laliga.com/informacion-legal/laliga-fantasy/condiciones-de-uso)
  - **kicker** blocks ClaudeBot and says automated collection "is strictly prohibited". — [kicker robots](https://www.kicker.de/robots.txt)
- The many third-party "FPL scrapers" on Apify are vendor listings and don't show the PL permits it. — [Apify example](https://apify.com/jungle_synthesizer/fpl-official-fantasy-premier-league-api-scraper)

### Inferences
- FPL is the least blocked: no robots ban and no login. But the PL terms forbid commercial use and building a database from it without approval. For us it fits only as a check a person looks at (a link or a reference in the panel), not a stored feed. That fits the house rule that FPL is a data source only, never the rulebook.
- Kickbase, Biwenger and Fantacalcio are dead for scripts unless we get written permission.

### Gaps
- FPL's own terms page (fantasy.premierleague.com/help/terms) couldn't be read without JavaScript, and it may hold a clause on the API. Someone has to read it in a browser.
- Comunio's terms weren't read (robots blocks the path); Mister's terms weren't found.

## Q3. How does each game rule rebounds, penalties won, deflections and set pieces?

### Takeaway
Each game rules its own way. FPL's PL rulings come from Opta analysts live. Kickbase and LaLiga Fantasy use the official Opta assist. Bundesliga Fantasy Manager adds "Goal Created" and "Indirect assist" (deflected or saved). Fantacalcio counts set-piece deliveries and penalty rebounds. Biwenger, Mister and Comunio mostly score by ratings, not a set of assist rules.

### Cited Findings
- **FPL:** the ruling is made live by analysts; contested goals are TBC, then settled, sometimes about 24 hours later. — [Premier League](https://www.premierleague.com/en/news/4499344)
- **Bundesliga Fantasy Manager 2026/27:**
  - official assist, plus "Goal Created" for an action that clearly led to the goal, plus "Indirect assist" for a ball deflected or saved before it reached the scorer
  - for set pieces, "the delivery must make a clear contribution to the goal"
  - Source: [bundesliga.com](https://www.bundesliga.com/en/bundesliga/news/2026-27-fantasy-manager-updated-points-scoring-38329)
- **Kickbase:** official league assists (Stats Perform). — [Kickbase help](https://en.help.kickbase.com/help/how-are-points-calculated-in-kickbase)
- **LaLiga Fantasy:** Opta's "last pass that leads to a goal", with no separate rule for set pieces. — [Jornada Perfecta](https://www.jornadaperfecta.com/laliga-fantasy/)
- **Fantacalcio:**
  - "assist da fermo" (dead-ball assists) covers corners, free kicks, goal kicks, throw-ins and penalty rebounds
  - from 2026/27 the only test is whether the pass was deliberate
  - Sources: [2020 rules](https://www.fantacalcio.it/regolamenti/19_06_2020/regolamento-fantacalcio-assist-412005), [2026/27](https://www.fantacalcio.it/news/redazionali/04_08_2026/nuovo-regolamento-assist-2026-27-495858)
- **Biwenger:** the score systems are AS, Feeberse, SofaScore, averages, "Estadísticas" and Social (seen in the API's `scores` list). — [competition data](https://cf.biwenger.com/api/v2/competitions/la-liga/data?lang=es&score=5)

### Inferences
- Bundesliga Fantasy Manager's "Indirect assist" is nearest to our rebound and deflection rules, but it can't be read.
- FPL is the only open source whose rulings follow the same family of rules as ours. Even so, it has to be evidence shown in the panel, not the rule (house rule).

### Gaps
- No published FPL ruling on penalties won or handball penalties was re-checked in this pass.
- How Comunio and Mister rule set pieces, rebounds and penalties won is unknown.

## Ranked shortlist for the dubious goals panel (this slice)
1. **FPL live and fixtures JSON**, PL only.
   - Free, no login, holds assists mid-match (seen at minutes 46-48), CDN copy about 8 seconds old.
   - Terms risk: the PL site terms ban commercial use and building a database from it. Use it as a human-checked link or reference, not a stored feed, unless FPL's own terms (not read) say otherwise.
2. **Fantacalcio.it analisi-assist**, Serie A. Best rulings, minutes after the goal, but scripts are banned in writing. A link for the admin to open by hand, or ask permission.
3. **Biwenger open JSON**, LaLiga. Goal minutes only, no confirmed assist field, and written permission needed for any use. Not usable.
4. **Kickbase, Bundesliga Fantasy Manager, LaLiga Fantasy, Fantasy SPFL, Comunio, Mister:** behind a login or app-only, or barred by their terms or robots. Not usable.
