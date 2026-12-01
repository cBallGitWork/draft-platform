# Bundesliga reading list, tested (matchday 10, 21-22 Nov 2026)

Checked 29 Nov 2026 with WebSearch and WebFetch only.

**Main finding:** the ZDFheute and Sportschau tickers have the same text word for word, so they come from one shared ticker feed. "Two sources agree" from these two is one source, not two independent ones. Only FC Augsburg's own report gave a second, separate account, and it differs on two of the three goals.

URLs used:
- ZDF Bremen v HSV: https://www.zdfheute.de/sport/fussball-bundesliga/werder-bremen-hamburger-sv-liveticker-bundesliga-highlights-saison-2026-27-100.html
- ZDF Union v Leipzig: https://www.zdfheute.de/sport/fussball-bundesliga/1-fc-union-berlin-rb-leipzig-liveticker-bundesliga-highlights-saison-2026-27-100.html
- ZDF Augsburg v Mainz: https://www.zdfheute.de/sport/fussball-bundesliga/fc-augsburg-1-fsv-mainz-05-liveticker-bundesliga-highlights-saison-2026-27-100.html
- Sportschau Bremen v HSV: https://www.sportschau.de/live-und-ergebnisse/fussball/deutschland-bundesliga/ma12193789/werder-bremen_hamburger-sv/liveticker
- Sportschau Union v Leipzig: https://www.sportschau.de/live-und-ergebnisse/fussball/deutschland-bundesliga/ma12193759/1-fc-union-berlin_rb-leipzig/liveticker
- Sportschau Augsburg v Mainz: https://www.sportschau.de/live-und-ergebnisse/fussball/deutschland-bundesliga/ma12193744/fc-augsburg_1-fsv-mainz-05/liveticker
- FCA report: https://www.fcaugsburg.de/article/3-1-fca-punktet-zuhause-gegen-mainz-dreifach-23709

| Goal | What made it | Sources that say so (URL, short quote) | Sources that disagree | Settled? |
|---|---|---|---|---|
| 1. Bremen v HSV, 55', Friedl | Corner after El Ouahdi cleared Njinmah's cross. Chuki delivered it to the near post. Friedl's header was saved by Heuer Fernandes. Omari and Amoako (HSV) failed to clear, and the ball went back to Friedl, who scored from 14 m. No team-mate set up the finish: the saved header was Friedl's own. Last touch before the goal: HSV's Omari/Amoako. | ZDF and Sportschau, same text: "Chuki bedient Friedl am ersten Pfosten"; "den Omari und Amoako nicht sauber genug treffen" | None. werder.de gave HTTP 429 (blocked); hsv.de had no report; kicker gave 403 (blocked) | Yes by the rule, but only one independent source |
| 2. Union v Leipzig, 18', Nusa pen | Penalty won by Baumgartner: Van den Bosch stood on his foot in the box (VAR check, Van den Bosch booked). | ZDF and Sportschau, same text: "steigt Van Den Bosch im Sechzehner Baumgartner auf den Fuß" | None. Union and Leipzig sites had no report found; kicker blocked | Yes by the rule, but only one independent source |
| 3. Union v Leipzig, 41', Aebischer | Open play, not a free kick: Imeri chipped the ball over Leipzig's back line from midfield, and Raum (Leipzig) headed it clear straight to Aebischer, who scored from 12 m. Pass: Imeri. Last touch: Raum, an opponent's clearance. Neither ticker has a Union free kick between 3' and 41'. | ZDF and Sportschau, same text: "Imeri chippt das Leder mittig aus dem Halbfeld"; "Raum klärt vor dem Fünfer per Kopf genau in die Füße" | None. The brief's "soon after a Union free kick" is not in either ticker. Club sites had no report found; kicker blocked | Partly: Imeri and Raum agreed; free kick not confirmed (neither ticker names one) |
| 4. Augsburg v Mainz, 19', Gregoritsch | Corner taken by Rieder. Keitel headed it, then Gregoritsch pushed it over the line from close range. Last Augsburg touch before the scorer: Keitel. | ZDF and Sportschau, same text: "Keitel im Fünfmeterraum zum Kopfball, den Zentner ... sehr stark pariert"; then a scramble on the line. FCA: Keitel "per Kopf an den zweiten Pfosten verlängerte" | Saved or flicked on? The tickers say Zentner saved Keitel's header and players scrambled on the line. FCA says Keitel flicked it on to the far post for Gregoritsch | Taker and Keitel settled; whether Keitel's header was a save-rebound or a flick-on is not |
| 5. Augsburg v Mainz, 36', Bah | Corner taken by Rieder, aimed at the far post. Schnitzer (Augsburg) failed to head it cleanly, the ball hung in the air, Zentner missed it, and Bah headed it past him and finished with his right foot. Last touch before Bah: Schnitzer's miscued header (tickers). | ZDF and Sportschau, same text: "Schnitzer nicht klar zum Kopfball"; "Zentner fliegt an der Kugel vorbei" | FCA: Mainz failed to clear, and the ball came to Bah "aus dem Gewühl heraus". It names no last touch and gives the minute as 32' | Taker settled. Last touch unsettled: Schnitzer (tickers) or a goalmouth scramble (FCA) |
| 6. Augsburg v Mainz, 48', Gregoritsch | Free kick taken by Rieder from the right half. Gregoritsch's header failed, the ball came back in after a few touches, hit Posch (Mainz) on the back of the head and dropped to Gregoritsch, who volleyed it in. Last touch: Posch, an opponent's accidental deflection. No Augsburg team-mate set up the finish. | ZDF and Sportschau, same text: "Rieder schlägt den Freistoß aus dem rechten Halbfeld"; "fällt dem ... Posch auf den Hinterkopf". FCA: Posch "verlängerte den Ball unglücklich mit seinem Hinterkopf" | None (FCA names no free-kick taker) | Yes: three sources, two of them independent |

## Blocked or empty
- kicker: HTTP 403 on the matchday page. Not tried again.
- werder.de: HTTP 429 twice.
- hsv.de, rbleipzig.com, fc-union-berlin.de: no match report on the news pages that loaded (some of these URLs gave 404).
- Web search did not index any 2026/27 match pages. Every URL was found by fetching the sites' own listing pages.

## For the reading list
- ZDFheute's URL uses full club names (`fc-augsburg-1-fsv-mainz-05`, `1-fc-union-berlin-rb-leipzig`), not short ones. Sportschau's match URLs come from `.../se121877/2026-2027/ro320912/spieltag/md10/spiele-und-ergebnisse`.
- Treat ZDF and Sportschau as one source. A real second reading needs a club site or another outlet.
