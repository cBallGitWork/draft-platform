# Skeptic check: official fantasy games (fantasy_games.md)

**Contents:** Verdicts at a glance · 1. Fantasy Premier League JSON — corrected · 2. Fantacalcio.it analisi-assist — confirmed · 3. Biwenger open JSON — corrected (still dead) · 4. Kickbase — confirmed (dead), with an extra block · 5. Bundesliga Fantasy Manager, LaLiga Fantasy, Fantasy SPFL, Comunio, Mister — corrected (one fix) · Net effect on the shortlist

Checked 28 Nov 2026, 16:12-16:20 UTC, with curl, WebFetch and WebSearch only. No logins, keys, browser or bot-check bypass. One slip is noted under Kickbase.

## Verdicts at a glance

| Source | Free | Terms / robots | Names assists | Speed | Overall |
|---|---|---|---|---|---|
| FPL JSON | confirmed | **corrected: worse than "risky"** | confirmed | corrected | corrected |
| Fantacalcio analisi-assist | confirmed | confirmed | confirmed (new example) | unverifiable | confirmed |
| Biwenger JSON | unverifiable | **corrected: robots blocks ClaudeBot** | unverifiable | unverifiable | corrected (still dead) |
| Kickbase | confirmed (403) | confirmed, plus robots blocks Claude | unverifiable | unverifiable | confirmed (dead) |
| BL Fantasy / LaLiga Fantasy / SPFL / Comunio / Mister | confirmed | confirmed, one fix | partly confirmed | unverifiable | corrected (LaLiga has a web version) |

## 1. Fantasy Premier League JSON — corrected

**Free: confirmed.** At 16:12 UTC `bootstrap-static` (1,804,148 bytes), `event/12/live/`, `event/11/live/` and `fixtures/?event=11` and `?event=12` all gave HTTP 200 with no login and no key. GW11 `finished: true, data_checked: true`; GW12 current.

**Robots: confirmed.** `https://fantasy.premierleague.com/robots.txt` returns the site's HTML page (`text/html`, starts `<!doctype html>`), so there is no robots file.

**Terms: corrected, worse than stated.** The researcher quoted the premierleague.com site terms, but those cover only "This website, www.premierleague.com (the "Website"), and the Premier League mobile application (the "App")" and don't name FPL. FPL's own terms are readable: the page's script `https://fantasy.premierleague.com/assets/Terms-BWmfF93w.js` (loaded by help/terms) holds the full text, "2026/27 Fantasy Premier League – Terms & Conditions". Clause 28, which you agree to by registering:
- 28(d): you shall not "use automated systems to access the Game and extract information from the Game"
- 28(b): you shall not "reproduce, distribute or in any way exploit any information or other material obtained through the Game for commercial purposes"
- 29: the PL owns "any Game data. Such rights must not be used by any Player in any way without the prior written consent of the Premier League."

The opening line also says "you" means "any user of this website whatsoever". So a script polling the API breaks FPL's own terms, not just the PL site's. The researcher's "use it as a human-checked link or reference" still holds. "Unless FPL's own terms say otherwise" is now settled: they don't. No stored feed, and no polling job, without written consent.

**Names assists: confirmed.** My own parse of `fixtures/?event=11` matches theirs exactly: MCI 1-1 FUL, goals Anderson and Muniz, assist Bobb only. BOU 2-0 NFO, goals Kluivert and Evanilson, assists Hill and Tavernier. Ødegaard's GW11 live row: `"assists": 1, "expected_assists": "0.43"`, explain `{"identifier": "assists", "points": 3, "value": 1}`, `modified: false`. GW12 at 16:12: LEE 2-0 COV goals Longstaff, Calvert-Lewin, assists Ampadu, Longstaff. MUN 0-2 BRE goals Wilson 2, assists O.Dango 2. NFO 3-2 CHE as they said. Also confirmed: counts per player per fixture only, with no goal minute and no link from assist to goal (live rows hold only `explain`, `id`, `modified`, `stats`).

**Speed: corrected.**
- In-match updates: confirmed. First-half assists were present while games ran.
- "CDN copy about 8s old": corrected to 8-33 s. My reads had `age: 33` (16:12:19) and `age: 22` (16:15:43), with `cache-control: max-age=0, no-cache, no-store, must-revalidate`.
- The fixture `minutes` field is coarse, so "present at minute 46-48" isn't a clock. Over 3 min 24 s of real time, LEE-COV moved 54→56 and MUN-BRE 51→56.
- Lag from goal to assist: unverifiable. Nobody timed it, and I didn't poll, since 28(d) bans automated access.
- "Within seconds": confirmed but narrower. The PL article ("What's the process for awarding assists in Fantasy Premier League?", 4 May 2025) says "Often, a final assist decision is made within seconds and the details are passed to our social media team." That is the ruling, not the API update. It explains TBC but gives no time for it.
- About 24 h for a TBC: confirmed for one case. Fantasy Football Scout: "After the initial 'TBC' on Eli Junior Kroupi's (£4.5m) first goal, FPL came to a final decision some 24 hours later."

## 2. Fantacalcio.it analisi-assist — confirmed

**Free to view: confirmed.** WebFetch read `https://www.fantacalcio.it/analisi-assist`. A plain curl from here got a CloudFront 403 ("Request blocked"), which I didn't try to get around.

**Terms: confirmed.** `https://www.fantacalcio.it/termini-e-condizioni` ("Versione Settembre 2026"):
- clause 3.1: "usare programmi software o altri meccanismi automatici o manuali per copiare o accedere alle pagine della Piattaforma (ivi compresi sistemi atti a effettuare il c.d. scraping)"
- clause 3.2: "tali divieti si estendono anche a qualsiasi elaborazione dei dati"
- IP clause 2: "rigorosamente vietate senza una autorizzazione scritta"

Robots (`/robots.txt`): no Claude line, and `/analisi-assist` isn't disallowed. Only the terms block scripts.

**Names assists with reasons: confirmed, new example.** Giornata 13, Frosinone 3-0 Parma, 28 Nov, 15:00:
- 61' Masini, assist Bobcek, "Assist standard per Masini" (a cross that led to a volley)
- 79' Zerbin, assist Bobcek (a pass in behind)
- 55' no assist for Bobcek, ruled out because the ball came off the keeper's save

That last one is exactly a dubious-goal ruling.

**Their round 12 example** (Dimarco from an Esposito corner): unverifiable. The page now shows round 13 only.

**Speed "minutes after each goal": unverifiable.** The page says so, but the entries carry no post times.

## 3. Biwenger open JSON — corrected (still dead)

**Robots: refuted as written.** The researcher said the robots file "allows the API path". `https://cf.biwenger.com/robots.txt` ends with:
```
User-agent: ClaudeBot
Disallow: /
```
So the whole API host is closed to Claude. I didn't fetch the API, so these are unverifiable: free/no login, the Raphinha event example (type 1 at 8' and 41', type 4 at 62'), and whether any event type means an assist. The www.biwenger.com robots file is open (`Allow: /`), but the API isn't on www.

**Terms: confirmed.** `https://www.biwenger.com/legal/`: "Independientemente de la finalidad para la que fueran destinados, la reproducción total o parcial, uso, explotación, distribución y comercialización, requiere en todo caso de la autorización escrita previa por parte del prestador."

## 4. Kickbase — confirmed (dead), with an extra block

**No public access: confirmed.** `https://api.kickbase.com/v4/competitions/1/players` gave HTTP 403.

**Terms: confirmed.** `https://www.kickbase.com/en/agbs`:
- bans "the use of software that enables "data mining" or otherwise intercepts or collects information related to the Game"
- "Commercial use or resale is prohibited without prior consent."

**Robots: corrected, they missed a block.** `https://www.kickbase.com/robots.txt` has the `User-agent: *` / `Content-Signal: search=yes,ai-train=no,use=reference` / `Allow: /` block they quoted. It also has `Disallow: /` for `ClaudeBot`, `anthropic-ai` and `Claude-Web`. My slip: I fetched the AGB page in the same command as robots.txt, before reading it. I made no further fetches of www.kickbase.com.

**"Official Stats Perform assists, corrections within 24h": unverifiable.** I didn't re-read the help page (en.help.kickbase.com robots: `User-Agent: *` / `Allow: /` / `Crawl-delay: 5`).

## 5. Bundesliga Fantasy Manager, LaLiga Fantasy, Fantasy SPFL, Comunio, Mister — corrected (one fix)

**Bundesliga Fantasy Manager: confirmed.** The article says the game is "available exclusively in the official Bundesliga app". It defines Goal Created ("their action makes a significant contribution to a goal ... but is not recorded as the assist", one player per goal; "For set pieces, the delivery must make a clear contribution to the goal") and Indirect assist ("the ball is deflected, blocked or parried before reaching the goalscorer or rebounds off the post or crossbar").

The bundesliga.com legal notice, §2.2: "Jegliche automatisierten Programme, Applets, Bots oder ähnliche Technologien dürfen nicht zum Zugriff ..." Its robots file explicitly allows `AnthropicCrawler` and `anthropic-ai`, but the terms still ban bots. fantasy.bundesliga.com/robots.txt has only the commented-out "ban all" template, as they said.

**LaLiga Fantasy: corrected.**
- The terms say "El Juego se proporciona para uso privado y no comercial." (§2): confirmed.
- §1 defines the game "en su versión app y web", so "app only" is wrong. There is a web version, behind an account.
- No explicit robots or scraping clause. §3.6 and §7 ban downloading, copying or reproducing content without LALIGA's written consent.
- fantasy.laliga.com/robots.txt is a 404: confirmed.
- The commonly cited `api-fantasy.llt-services.com/api/v3/players` gave 404 too, so no public data was found.

**Fantasy SPFL: confirmed.** Robots `User-agent: *` / `Allow: *`; `/v2/private/journee` gave HTTP 401.

**Comunio: confirmed.** comunio.de robots has `Disallow: /infos/termsAndConditions/` and `Disallow: /game/*`.

**Mister: confirmed.** Robots disallows `/ajax`, `/action` and `/admin`; no Claude line.

**Speed for all five: unverifiable** (as they said).

## Net effect on the shortlist

- **FPL** stays first, but only as a link a person opens, or a manual reference. Its own terms (28(d), 29) ban automated access and any use of Game data without written consent. That is firmer than "risky".
- **Fantacalcio** is unchanged: best rulings, a link to open by hand, or ask permission.
- **Biwenger and Kickbase** are dead twice over: terms, and robots `Disallow: /` for ClaudeBot.
- The rest are unchanged, except LaLiga Fantasy has a web version (still login-only, private use).
