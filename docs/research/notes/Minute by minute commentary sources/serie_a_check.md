# Serie A commentary sources: skeptic's check

**Contents:** Contents · Verdicts in short · Source by source · Gap goals: what holds · Sources the notes missed · Not checked

Checked 28 Nov 2026. I fetched the robots files, the terms pages and the round 12 match pages myself with curl (user agent `Mozilla/5.0 (compatible; Claude-User)`), plus a web search. No browser was used. Nothing a robots file shuts was fetched.

## Contents
- Verdicts in short
- Source by source
- Gap goals: what holds
- Sources the notes missed
- Not checked

## Verdicts in short

| Source | Their verdict | My verdict | What changed |
|---|---|---|---|
| Corriere dello Sport live | PERSON-ONLY | Confirmed | Its llms.txt doesn't open the site to scripts. It says automated extraction needs a paid licence |
| Sky Sport Italia live blog | PERSON-ONLY | Confirmed | Nothing |
| Tuttosport live | PERSON-ONLY | Corrected | It's Tuttosport's own live blog, not CdS's text. It's a second source naming De Ketelaere's header. I read its terms: same wording as CdS |
| Fantacalcio.it analisi assist | PERSON-ONLY | Confirmed | Nothing |
| inter.it report | PERSON-ONLY | Corrected | I read its terms: they ban automated requests and crawlers |
| legaseriea.it | PERSON-ONLY | Unverifiable | The terms ban is confirmed. No build-up text has been seen, so it's unproven as a source |

No source passes as SCRIPT-OK. Every source that describes build-up bans automated reading or commercial reuse in its terms.

## Source by source

### Corriere dello Sport live (`/live/partita/<home>-<away>-<id>`): PERSON-ONLY, confirmed
- **Build-up**: confirmed, with my own fetch of both pages.
  - Woltemade 53': "Tanta confusione nell'area del Venezia, tiro ribattuto di McKennie e conclusione lesta e veloce di Woltemade". [CdS Juventus-Venezia](https://www.corrieredellosport.it/live/partita/juventus-venezia-2638235)
  - Sučić 76': "Zappacosta salva sulla linea, ma con il braccio". [CdS Atalanta-Inter](https://www.corrieredellosport.it/live/partita/atalanta-inter-2638232)
  - Kessié 90'+1': "Colpo di testa di De Ketelaere e fallo di mano di Bastoni".
  - Esposito 16': "Ottima incursione di Barella che tenta poi la conclusione con il destro, sulla respinta si fionda Pio Esposito".
- **Robots**: confirmed. `User-agent: *` disallows `/live/widget/` and `/live/matchcentre/*`, not `/live/partita/`. There is no Claude or Anthropic line. [robots](https://www.corrieredellosport.it/robots.txt)
- **Terms**: confirmed. "1.1 È fatto espresso divieto all'Utente di utilizzare e/o far utilizzare il Sito a fini commerciali." The terms also bar any use "per fini diversi dalla conservazione e/o consultazione" without approval. [Nota legale](https://www.corrieredellosport.it/widget/utility/2017/10/30-33143936/nota_legale/)
- **Correction (llms.txt)**: the notes say the llms.txt "invites AI assistants to use its live pages". It does, but only for discovery. It says: "Use of Corriere dello Sport content for model training, dataset creation, commercial redistribution, large-scale extraction or automated republication requires a separate commercial license." It also lists "Use this file as permission for model training or commercial reuse" as something AI systems should not do. That makes the PERSON-ONLY verdict stronger. [llms.txt](https://www.corrieredellosport.it/llms.txt)
- **Speed**: confirmed. The `last_modified` stamps (UTC) are:
  - Esposito 16': 20:03:07
  - Sučić 76': 21:23:31
  - Bastoni handball line: 21:35:04
  - Kessié goal: 21:36:56
  - Woltemade 53': 12:42:26

  These are last-edit times, so the first post was at or before them.
- **Coverage**: confirmed for both test games. My count matches theirs: 55 messages in Juventus-Venezia, 64 in Atalanta-Inter.
- **The Opta guess**: a little stronger now. The page embeds `<opta-widget ... competition="21">` widgets, and its team list carries `optaId` values. That shows Opta supplies the data platform. It doesn't prove who writes the commentary text.

### Sky Sport Italia (`/calcio/serie-a/partite/2026/giornata-12/<home>-<away>/risultato-gol`): PERSON-ONLY, confirmed
- **Build-up**: confirmed.
  - Woltemade 53': "il cross del turco trova in area McKennie, che prima liscia e poi sul secondo tentativo si fa ribattere il tiro". [Sky Juventus-Venezia](https://sport.sky.it/calcio/serie-a/partite/2026/giornata-12/juventus-venezia/risultato-gol)
  - Sučić 76': the post is titled "74' - Calcio di rigore per l'Inter: fallo di mano di Zappacosta", with "Tentativo del difensore di salvare un pèallone di Thuram sulla linea". The typo "pèallone" is Sky's own; the notes tidied it to "pallone". [Sky Atalanta-Inter](https://sport.sky.it/calcio/serie-a/partite/2026/giornata-12/atalanta-inter/risultato-gol)
  - Kessié 90'+1': "fallo di mano di Bastoni" only, with no shooter named. Confirmed.
  - Esposito 16': "la palla viene deviata e finisce dritta sul destro di Esposito". Confirmed.
  - Elmas 35': the post says "Buona iniziativa sulla sinistra da parte di De Ketelaere", published 21:20:13. Sky's own stat card, "Zalewski ha fornito il suo quarto assist", followed at 21:23:05. The notes' claim that Sky's writer got this passer wrong is confirmed.
- **Robots**: confirmed. `User-agent: *` blocks `/content/*`, `/calcio_italiano/` and others, not `/calcio/serie-a/partite/`. There is no Claude line. [robots](https://sport.sky.it/robots.txt). The sky.it robots file has no Claude line either.
- **Terms**: confirmed. "1.8. L'utente non accederà, cercherà e/o raccoglierà dati da ... Sito ... con qualsiasi mezzo (sia automatizzato che manuale) a meno che Sky non abbia dato la sua espressa autorizzazione scritta". It goes on: "l'utente non può utilizzare robot, bot, spider, crawler". [Note legali](https://www.sky.it/info/note-legali.html)
- **Speed**: confirmed from the page's `datePublished` times (Italian time):
  - Woltemade 53': 13:41:36
  - 74' handball post: 22:18:44
  - Sučić 76': 22:20:33
  - Kessié 91': 22:35:40

### Tuttosport: PERSON-ONLY, corrected
- **What the page is**: the notes inferred "the same text as CdS". That's wrong.
  - `https://www.tuttosport.com/live/partita/juventus-venezia-2638235` redirects to Tuttosport's own written live blog, under `/news/calcio/serie-a/juventus/2026/11/22-152750499/juve-venezia_diretta_...`.
  - The Atalanta-Inter URL redirects to `/news/calcio/serie-a/2026/11/22-152766655/atalanta-inter_diretta_...`.
  - The text differs from CdS's.
- **Build-up**: yes, every gap goal.
  - Woltemade 53': "McKennie controlla e prima liscia poi riesce a calciare: palla deviata che arriva in zona Woltemade". [Tuttosport Juve-Venezia](https://www.tuttosport.com/live/partita/juventus-venezia-2638235)
  - Sučić 76': "Thuram salta tutti, anche Sportiello, poi dalla riga di fondo prova a calciare. Sulla linea di porta c'è Zappacosta, che dopo un primo salvataggio ferma il pallone con la mano." [Tuttosport Atalanta-Inter](https://www.tuttosport.com/live/partita/atalanta-inter-2638232)
  - **Kessié 90'+1'**: "Tocco di mano di Bastoni sul colpo di testa di De Ketelaere." **This is a second, independent source for De Ketelaere's header.** The notes' "one source only" no longer holds.
  - **Esposito 16' conflicts**: Tuttosport says "Respinta sbagliata di Scalvini sul cross di Barella, lo stesso centrocampista ne approfitta per appoggiare verso Pio Esposito". That reads as a cross, then a pass from Barella to Esposito. Sky, CdS and Fantacalcio all say Barella's shot was deflected. So three sources say shot and one says cross then pass; a person should check the clip.
- **Robots**: confirmed. `User-agent: *` disallows `/live/matchcentre/*`, not `/live/partita/` or `/news/`. There is no Claude line. [robots](https://www.tuttosport.com/robots.txt)
- **Terms**: now read. The link in the notes (`/condizioni_generali.html`) redirects to the apps' sales terms. The site's own Nota legale has CdS's wording: "1.1 È fatto espresso divieto all'Utente di utilizzare e/o far utilizzare il Sito a fini commerciali." [Tuttosport Nota legale](https://www.tuttosport.com/widget/utility/2017/10/30-33144754/nota_legale)
- **Speed**: live. The posts carry clock times: "13:41 JUVE IN VANTAGGIO! 53'" and "22:34 90' - Rigore per l'Atalanta".

### Fantacalcio.it analisi assist: PERSON-ONLY, confirmed
- **Build-up**: confirmed. It gives a ruling and a reason, but never names the shooter. [giornata 12](https://www.fantacalcio.it/analisi-assist/12)
  - Woltemade: "Woltemade dopo la deviazione su un tiro di un compagno avversario. Nessun assist."
  - Esposito: "Esposito dopo la deviazione avversaria al tiro di un compagno. Nessun assist."
  - Sučić and Kessié: "Calcio di rigore trasformato da ... Nessun assist."
  - The page lists 37 rulings for the round.
- **Robots**: confirmed. There is no Claude line, and `/analisi-assist` isn't disallowed. A note on access: a generic browser user agent got a CloudFront "403 ... Request blocked" even on robots.txt, while `Claude-User` got the file. [robots](https://www.fantacalcio.it/robots.txt)
- **Terms**: confirmed, in full: "usare programmi software o altri meccanismi automatici o manuali per copiare o accedere alle pagine della Piattaforma o al loro Contenuto (ivi compresi sistemi atti a effettuare il c.d. scraping) senza una autorizzazione scritta ed espressa di Fantacalcio". [Termini](https://www.fantacalcio.it/termini-e-condizioni)
- **Speed**: confirmed: "è realizzata in tempo reale, e pubblicata pochi minuti dopo la realizzazione del singolo gol". [analisi-assist](https://www.fantacalcio.it/analisi-assist)

### inter.it club report: PERSON-ONLY, corrected
- **Build-up**: confirmed.
  - Sučić 76': "Thuram di nuovo incontenibile, salta Sportiello e si vede negare il gol da Zappacosta, che para sulla linea con il braccio."
  - Kessié 90'+1': "al 90' Maresca assegna un rigore per un fallo di mano di Bastoni", with no shooter named.
  - [inter.it](https://www.inter.it/it/notizie/atalanta-inter-serie-a-2026-2027)
- **Robots**: confirmed. `User-agent: *` / `Disallow:` blocks nothing. [robots](https://www.inter.it/robots.txt)
- **Terms**: the notes left these unread. I read them. They bar "inviare al Servizio richieste automatizzate o generate automaticamente; utilizzare robot, crawler e applicazioni simili per raccogliere e analizzare i Contenuti". Elsewhere: "L'Utente si impegna a non utilizzare il Servizio o i Contenuti per scopi commerciali". [Termini](https://www.inter.it/it/termini-e-condizioni)
- **Coverage**: Inter's own matches only.

### legaseriea.it: unverifiable as a source
- **Robots**: confirmed: `User-agent: *` / `Allow: /`. [robots](https://www.legaseriea.it/robots.txt)
- **Terms**: confirmed. "5.2 Non è consentito estrarre e/o utilizzare ... i contenuti ... (ad esempio, non è consentito utilizzare data mining, robot o simili dispositivi di acquisizione o estrazione)." [terms](https://www.legaseriea.it/terms-and-conditions)
- **Build-up**: unknown. A guessed match URL (`/it/serie-a/match/2026-27/12/juventus-venezia`) redirected to the home page, and no build-up text has been seen.

## Gap goals: what holds

| Goal | Who made it | Sources agreeing | Check the clip? |
|---|---|---|---|
| Woltemade 53' | McKennie's shot, blocked | Sky, CdS, Tuttosport (+ Calciomercato.it, "si avventa sul pallone calciato da McKennie") | No |
| Sučić 76' pen | Thuram's shot, Zappacosta handball | Sky, CdS, Tuttosport, inter.it | No |
| Kessié 90'+1' pen | De Ketelaere's header, Bastoni handball | CdS, Tuttosport (Sky and inter.it name no shooter) | Optional now that two sources agree |
| Esposito 16' | Barella's shot, deflected | Sky, CdS, Fantacalcio. Tuttosport says cross, then Barella's pass | Yes, the sources conflict |

## Sources the notes missed
- **Tuttosport's own live blog**: written by its own staff, separate from CdS (see above). PERSON-ONLY.
- **Calciomercato.it** (not calciomercato.com): robots has no Claude line and only blocks `/wp-admin/` and search. Its ratings report went up at 23:16 on match night and names McKennie's shot: "si avventa sul pallone calciato da McKennie". It's ratings, not minute by minute. Terms unread. [Juve-Venezia ratings](https://www.calciomercato.it/2026/11/22/pagelle-e-tabellino-juventus-venezia-4-0-poker-di-spalletti-woltemade-spegne-i-fischi/)
- **ESPN** (Serie A commentary pages): espn.com and espn.co.uk robots have `User-agent: anthropic-ai` / `Disallow: /`. Treated as blocked, like Repubblica in the notes, so not fetched.
- **Sky Sports UK**: match pages exist for both games (`/football/juventus-vs-venezia/6700355009698921232`). The HTML has no commentary text, and `/commentary/` gives 404. The only Juve item is a highlights video.
- **FotMob and LiveScore**: neither robots file names Claude. Both allow match pages but block `/api/`. These are cross-league sources (see the cross_league notes) and weren't tested for Serie A here.
- **Sportmediaset**: robots `User-agent: *` blocks only preview paths. The guessed Serie A page gave 404, and live text wasn't found.
- **Virgilio Sport**: robots `Allow: /`. No round 12 live link was found.
- **Fanpage.it and Today.it**: robots.txt returned 403. Treated as no.
- **TMW network club sites** (TuttoJuve, LaLazioSiamoNoi): robots `Disallow: /partite`.
- **Football Italia** (English): robots `Allow: /`. Not tested for live text.
- **Sportmonks' own Serie A commentary** (already paid for): not checked here. It matters most, because CdS's data comes from Opta. If Sportmonks carries the same "Colpo di testa di De Ketelaere" line, our scripts can read it under our existing contract.

## Not checked
- The sources rated NO weren't re-fetched. Their robots claims stand as the researcher reported them.
- The web search index held no November 2026 Serie A results, so snippets can't stand in for blocked sources.
