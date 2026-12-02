# Fantasy assist accounts on X: Serie A

Researched 28 Nov 2026 with web search and web fetch only (no browser). X profile pages return HTTP 402 to fetch, so every X detail below comes from search snippets and is marked as such. "Verified" means a page I fetched or a search result that states it, with the link; "unverified" means inferred or snippet-only and not cross-checked.

## Official sources: Fantacalcio, Serie A's game, Leghe Fantacalcio, Serie A accounts

### Takeaway
Fantacalcio.it is Serie A's official fantasy game (since 2021/22), and since February 2026 Lega Serie A owns 51% of it. Its per-goal assist rulings are published on the web page `fantacalcio.it/analisi-assist/<giornata>` "a few minutes" after each goal. That page, not X, is the machine-readable source. I found no evidence that @Fantacalcio on X posts a ruling per goal.

### Cited Findings
- **Verified.** Fantacalcio.it became the official fantasy game of Serie A from 2021/22, announced by Lega Serie A on 20 Aug 2021. It is now branded "Fantacalcio Serie A Enilive". See the [Fantacalcio.it press note](https://www.fantacalcio.it/news/redazionali/20_08_2021/fantacalcio-it-fantasy-game-ufficiale-della-serie-a-tim-410946) and [Calcio e Finanza](https://www.calcioefinanza.it/2021/08/20/fantacalcio-diventa-il-fantasy-game-ufficiale-della-serie-tim/).
- **Verified.** Lega Serie A made official its purchase of 51% of Quadronica (owner of the Fantacalcio brand) on 15 Feb 2026, valuing it at about €40m. The game has about 3m registered users and over 90% of the Italian fantasy market ([ItaliaOggi, 16 Feb 2026](https://www.italiaoggi.it/marketing-e-media/media/serie-a-acquisisce-fantacalcio-comprato-il-51-dellapp-leader-roo08ibu)).
- **Verified.** So "Serie A Fantasy" and "Leghe Fantacalcio" are the same official product: Leghe Fantacalcio is the private-league platform at leghe.fantacalcio.it, and Fantacalcio.it's editorial team decides assists for it ([Fantacalcio private-league rules](https://www.fantacalcio.it/regolamenti/leghe-private); [assist rules](https://www.fantacalcio.it/regolamenti/assist)). I found no separate Lega Serie A fantasy game with its own assist rule.
- **Verified.** The assist analysis page says it is "realizzata in tempo reale, e pubblicata pochi minuti dopo la realizzazione del singolo gol" (made in real time and published a few minutes after each goal). It covers every match of the round, and a match with no assists is marked "Nessun assist per questa partita" ([analisi-assist round 13, 2026-27](https://www.fantacalcio.it/analisi-assist/20)). **Unverified:** the URL path number does not equal the round number; /20 showed round 13.
- **Verified.** Format of each entry on the page: the minute, the scoreline, the scorer, the assister, a verdict with a reason, and a tier (soft, standard or gold). Examples from round 12 of 2026-27:
  - Atalanta 4-4 Inter, 32': Dimarco header from an F.P. Esposito corner, assist given, tier "soft".
  - Parma 1-5 Roma, 68': Wesley's goal, assist rated "soft" after an involuntary defender deflection.
  - Goals with no assist: penalties, own goals, a deflected shot, and a defender's clearance ([analisi-assist round 12](https://www.fantacalcio.it/analisi-assist/12)).
- **Verified, from a search snippet.** @Fantacalcio on X has about 43.5K followers and has been active since October 2009 ([x.com/Fantacalcio](https://x.com/Fantacalcio)). An older snapshot shows 49K ([twitter.com/fantacalcio](https://twitter.com/fantacalcio?lang=en)). Its bio describes a news outlet for ratings, stats, news and quotes. Its posts usually link to fantacalcio.it articles ([search snippet](https://x.com/fantacalcio?lang=en)).
- **Verified.** The footer of Fantacalcio.it links to x.com/Fantacalcio and to a Telegram channel at t.me/fantacalcioofficial ([analisi-assist page footer](https://www.fantacalcio.it/analisi-assist/20)). Its Linktree lists X, Telegram, Instagram, TikTok, Facebook, LinkedIn, Twitch and YouTube, and no assist feed ([linktr.ee/fantacalcio.it](https://linktr.ee/fantacalcio.it)).

### Inferences
- The official ruling lives on the analisi-assist web page. Reading that page each round, or polling it during matches, is more reliable than reading X. That depends on Fantacalcio.it's terms allowing it, which I did not check.
- Lega Serie A's own X accounts (e.g. @SerieA) were not researched in depth. Nothing found suggests they post fantasy assist rulings. They post real-football goals and assists, which is a different rule.

### Gaps
- Whether @Fantacalcio posts each assist ruling on X, and how fast: no post found. X is not indexed well and cannot be fetched.
- Whether t.me/fantacalcioofficial posts rulings: not checked.
- Whether Fantacalcio.it has a JSON endpoint behind analisi-assist: not checked.
- Lega Serie A's own official assist list. PianetaFanta says it takes assists from a list published by Lega Serie A ([PianetaLeague rules](https://www.pianetafanta.it/pianetaleague-fantacalcio-regolamento.asp), from a search snippet). I did not confirm where that list lives.

## Fantacalcio's assist rule, and set-piece assists ("assist da fermo")

### Takeaway
Fantacalcio counts set-piece deliveries (corners, free kicks, goal kicks, throw-ins, rebounds from penalties) as "assist da fermo" under the same rules as open play. From 2026/27 the only test is whether the pass was deliberate ("volontarietà"). The old requirement that the pass give a real advantage is now a quality tier instead: soft, standard or gold. Corner assists appear in practice, often rated "soft". Penalties, own goals and deflected shots give no assist.

### Cited Findings
- **Verified.** The official definition: a deliberate pass that contributes to a goal is an assist. Deflections are handled as follows:
  - A defender's deflection that still lets the pass reach its target: the assist stands.
  - A defender's deflection that sends the ball to a different player: no assist.
  - An attacker's flick that does not change the path much: the assist goes to the original passer.
  - An attacker deflecting to another attacker who otherwise would not have shot: no assist for either.
  - Ambiguous shot-crosses are presumed deliberate.
  The editorial team alone decides ([Fantacalcio assist rules](https://www.fantacalcio.it/regolamenti/assist)).
- **Verified, from a search snippet of the 2020 rules.** "Gli assist da fermo sono i passaggi per il marcatore che arrivano da calci di punizione, calci d'angolo, rinvii dal fondo, rimesse laterali e rigori." In English: set-piece assists are passes to the scorer from free kicks, corners, goal kicks, throw-ins and penalties. The general rules and tiers apply to them too ([2020 assist rules](https://www.fantacalcio.it/regolamenti/19_06_2020/regolamento-fantacalcio-assist-412005)).
- **Verified, from a search snippet.** In 2022-23 set-piece assists were freed from always being rated Soft ([SOS Fanta on the 2022-23 change](https://www.sosfanta.com/news/assist-con-deviazione-cosi-cambia-il-regolamento-2022-23-di-leghe-fantacalcio/)).
- **Verified.** The 2026/27 change: "il solo criterio discretivo per l'assegnazione diventa la volontarietà di passaggio" (the only test becomes whether the pass was deliberate). How big an advantage the pass gave no longer decides whether there is an assist, only its tier. Default points for new leagues: soft +0.5, standard and gold +1; a league can give gold +1.5, or give every tier +1 ([Fantacalcio, 4 Aug 2026](https://www.fantacalcio.it/news/redazionali/04_08_2026/nuovo-regolamento-assist-2026-27-495858)).
- **Verified.** In practice corner assists are given: Dimarco's and Zalewski's headers from corners in round 12 of 2026-27 were both rated "soft". Converted penalties had no assist ([analisi-assist round 12](https://www.fantacalcio.it/analisi-assist/12)).
- **Verified.** The other Italian rule sets differ:
  - **FantaMaster** offers three assist sources, and a league picks one. Its own source gives the assist to the last touch to the scorer, and gives none for own goals, direct free kicks or penalties. "Classico" is stricter, cancelling the assist on even a small opponent deflection. "Fantacampionato – La Gazzetta dello Sport", new for 2026/27, follows Gazzetta's rulings ([FantaMaster assist sources](https://www.fantamaster.it/guide-leghe-fantacalcio-fantamaster/fonte-assist/)).
  - **Fantacalcio-Online** counts a set-piece assist only if the ball reaches the scorer directly, with no player in between ([FCO assist FAQ](https://www.fantacalcio-online.com/it/faq/assist)).

### Inferences
- For our product, Fantacalcio's set-piece rule is close to what we want: the corner or free-kick taker gets the assist if the ball goes to the scorer deliberately. Its tiers (soft, standard, gold) are an extra that FPL-style scoring does not need.
- Italy has at least four competing assist rule sets: Fantacalcio, Gazzetta, FantaMaster and FCO. Any account we read must be tied to one of them.

### Gaps
- The full 2026/27 text on set pieces: the new-rules article says nothing specific about set pieces, so the 2020 "da fermo" definition is assumed to still stand. Unverified.
- How often rulings are corrected after the fact: no source states a correction process or timing.

## Fan and stat accounts posting live Serie A goals with assists

### Takeaway
SOS Fanta (@SOSFanta, about 17K followers per a search snippet) runs a live article each round that relays the Leghe Fantacalcio rulings. Its X account posts mostly news and advice. FantaMaster and Fantacalcio-Online publish their own assist rulings on their websites. I found no fan X account that posts a fantasy assist ruling for every goal, and could verify none.

### Cited Findings
- **Verified, from a search snippet.** @SOSFanta has about 17K followers and joined in January 2014. It posts Serie A transfer news, injury and lineup updates, and was active in 2026: its pinned post is the 2026-27 auction guide ([x.com/sosfanta](https://x.com/sosfanta); [example post](https://x.com/SOSFanta/status/2048728102021325287)).
- **Verified.** SOS Fanta's live page for each round ("Tutti gli assist al fantacalcio della 12a giornata LIVE") relays the "redazione Leghe Fantacalcio" rulings, is updated in real time, and explains disputed calls. Examples: no assist for Troilo (a defensive save), and a soft assist for Wesley ([SOS Fanta, round 12 live](https://www.sosfanta.com/assist-fantacalcio/tutti-assist-fantacalcio-12a-giornata-live/)). Its homepage shows no X or Telegram link ([sosfanta.com](https://www.sosfanta.com/)).
- **Verified.** FantaMaster's app and site show an assist analysis for each match. Each goal shows each source's decision, green if given and red if not, with comments from its editors ([FantaMaster assist sources](https://www.fantamaster.it/guide-leghe-fantacalcio-fantamaster/fonte-assist/)). I found no FantaMaster X handle.
- **Verified.** Fantacalcio-Online runs an "Assist Live" analysis for each round. It lists the scorer, the assister and the score, with a percentage rating and pass and shot distances, archived back to 2019-20 ([FCO round 25, 2024-25](https://www.fantacalcio-online.com/it/serie-a/2024-2025/analisi-assist/25-giornata)). I found no FCO X handle.
- **Verified, from search snippets only; activity and content not checked.** Other fantacalcio X accounts exist: @fantacalcio_, @Fantacalciok, @fantacalcioME, @PFantacalcio (Pianeta Fantacalcio), @FantaCalcioGame, @myfantacalcio, @TFantacalcio (Tutto Fantacalcio) ([search results listing them](https://x.com/pfantacalcio); [x.com/tfantacalcio](https://x.com/tfantacalcio?lang=en)). @fantapiu3 (Fanta+3) posts ratings from the former FantaGazzetta editorial team ([x.com/fantapiu3 post](https://x.com/fantapiu3/status/2025609047873864098)).

### Inferences
- Reading X for Serie A assist rulings looks weak. The rulings are published on websites: Fantacalcio.it's analisi-assist, SOS Fanta's live page, FantaMaster and FCO. Those pages are the realistic sources to read automatically, subject to their terms.
- None of these sources is a feed you can rely on to the minute, as an FPL-style live account is. Fantacalcio.it says "a few minutes" after each goal.

### Gaps
- For each fan X account: speed, coverage of every match, set-piece assists and corrections are all unknown, because X could not be fetched. Every handle in the last bullet above is unverified on those points.
- Follower counts come from cached snippets and may be out of date.
- Calcio d'Angolo, PianetaFanta and Gazzetta (Fantacampionato) X accounts were not researched.
