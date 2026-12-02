# Set-piece assist sources beyond X: Scottish Premiership (2026/27)

Checked 28 Nov 2026 with web search, WebFetch and plain `curl` reads of public pages (no browser tools, no sign-in). "Verified" means I read it myself on the linked page or endpoint that day.

## 1. Fantasy SPFL (William Hill Premiership Fantasy): public API, supplier, assist rule, terms

### Takeaway
The game at fantasy.spfl.co.uk runs on a white-label French fantasy platform with its own REST API at `https://fantasy.spfl.co.uk/v2`. Its player, match and points endpoints all sit under `/private/` and return 401 without a login, so there is nothing like FPL's open `bootstrap-static` or `event/{gw}/live`. The 2026/27 rules give 6 points per assist for every position, but they never define an assist and never name a data supplier.

### Cited Findings
- **Verified:** the game lives at fantasy.spfl.co.uk ("official William Hill Premiership Fantasy game"). The SPFL pages name no developer and no data supplier. — [SPFL: 26/27 is live](https://spfl.co.uk/news/william-hill-fantasy-spfl-2627-is-live); [SPFL beginners' guide](https://spfl.co.uk/news/fantasy-spfl-beginners-guide)
- **Verified:** the page config shows a white-label platform. `card-game.js` sets `var FS_CardGame = {"identity":"640","api_url":"https://fantasy.spfl.co.uk/v2","wsapp_url":"wss://fantasy.spfl.co.uk/v2",...}`. Assets come from a shared CloudFront host (`duiuhak4urjo2.cloudfront.net/games/spfl/`). The API paths and translation keys are French (`/private/journee`, `classementjournee`, `lib_passe` = "Assists", `lib_explications_fantasy_ligue1`), and one bundle carries a `tf1.fr/copyrights` link. — [fantasy.spfl.co.uk/assets/client/card-game.js](https://fantasy.spfl.co.uk/assets/client/card-game.js), [main bundle](https://fantasy.spfl.co.uk/main-OY5U7NKX.js)
- **Verified:** without a login, `GET https://fantasy.spfl.co.uk/v2/private/journee` returns `{"status":"error","message":"Unauthorized"}` (HTTP 401). The other player and match routes the app calls are also under `/private/`: `/private/match/{id}`, `/private/journee/{id}`, `/private/classementjournee/...`, `/private/stats`. The `/public/` routes cover login, register, clubs, translations and rules, not stats. `/public/sportifs` returned a server SQL error. — [v2/private/journee](https://fantasy.spfl.co.uk/v2/private/journee)
- **Verified:** the rules text is public JSON at `https://fantasy.spfl.co.uk/v2/public/traductions/en.json?identity=640` (key `lib_reglesjeu`). Scoring: "Assist: 6 points for all positions"; goals score 15 for GK/DEF, 12 for MID and 10 for FWD; also shots on target 1, tackles 1, 60+ minutes 1, and so on. The rules hold **no definition of an assist** (nothing on set pieces, deflections or penalties won) and **name no data supplier**. — [translations JSON](https://fantasy.spfl.co.uk/v2/public/traductions/en.json?identity=640)
- **Verified:** the SPFL's player privacy policy says it gets player stats "from sports data providers such as OPTA". — [SPFL player privacy policy](https://spfl.co.uk/pages/player-privacy-policy)
- **Verified:** Stats Perform (Opta) holds the official data rights for the Premier League, EFL and SPFL through Football DataCo. — [Stats Perform press release](https://www.statsperform.com/press/stats-perform-extends-long-term-official-statistics-partnership-for-premier-league-efl-and-spfl); [Opta UK football page](https://www.statsperform.com/opta-uk-football)

### Inferences
- The game's stats, assists included, very likely come from Opta. That follows from the SPFL's official data deal and its privacy policy, but the game itself never says so. Unverified.
- The platform looks like a French white-label vendor (it may also run TF1 games), but I could not name the company. Unverified.
- A script could only read points by signing in as a user and calling `/private/` routes. That is a logged-in, undocumented API and against the spirit of normal site terms. Even then, it probably gives only per-player assist counts per match, not the type of assist.

### Gaps
- The supplier's name. No public page names it.
- The game's site terms on automated access. I did not find a terms page, and `/public/privacypolicy` returned only the key `lib_privacypolicy`.
- Whether `/private/match/{id}` gives assists per goal or per player. I could not test it without signing in, and did not try.

## 2. SPFL match centre (spfl.co.uk): assists per goal, supplier, feed, terms

### Takeaway
spfl.co.uk shows match details through Opta's embedded widgets (competition 14). The widget I checked, as configured, shows goals and cards. I did not confirm that it shows assists. The data comes from Opta's widget API under the SPFL's licence, so it is no feed for us to script against.

### Cited Findings
- **Verified:** the SPFL Premiership results page loads `https://secure.widget.cloud.opta.net/v3/v3.opta-widgets.js` and embeds tags such as `<opta-widget widget="match_summary" competition="14" season="2026" match="2643835" ... show_goals="true" show_cards="all" show_subs="false" ...>`. It has 10 widgets on the page. — [SPFL Premiership results](https://spfl.co.uk/league/premiership/results)

### Inferences
- The supplier is Opta (Stats Perform), confirmed by the widget host. The widget data is served to licensed pages only. Calling Opta's widget API directly would be using the SPFL's licence, so I don't treat it as a usable source.

### Gaps
- I did not see the rendered widget (it runs in the browser), so whether it lists assisters is not confirmed.
- SPFL site terms on automated reading: not checked.

## 3. BBC Sport match pages: do they name the assister, how fast, terms

### Takeaway
They do. Every Scottish Premiership match page I checked lists an "Assists" group with player and minute, for example "Rangers, D. Neil (60')". The same data sits as JSON in the page (`groupedActions` → "Assists"), and each player's stats include `assists`. This is the best scriptable source found. It does **not** say how the assist was made (corner, free kick, cross), and these pages had no Opta-style live commentary lines such as "Assisted by X with a cross following a corner".

### Cited Findings
- **Verified:** on Dundee 2-2 Rangers (Oct 2026), the page HTML shows `Assists | Rangers, | D. Neil (60')`. The embedded JSON holds `"groupedActions":[{"groupName":{"fullName":"Assists"},"homeTeamActions":[],"awayTeamActions":["D. Neil (60')"]}]` with `"status":"PostEvent"`. — [BBC: Dundee v Rangers](https://www.bbc.co.uk/sport/football/live/c62kev5xw9wgt)
- **Verified:** other pages do the same. Dundee United v Aberdeen shows "D. Tait (14', 72'), K. Ciubotaru (27')" and "K. Nisbet (25'), L. Smith (56')". St Mirren v Dundee shows "E. Sule (20'), K. Phillips (56')". — [BBC: Dundee United v Aberdeen](https://www.bbc.co.uk/sport/football/live/c5rmye3n2rk3t); [BBC: St Mirren v Dundee](https://www.bbc.co.uk/sport/football/live/c6gqw4v1853dt)
- **Verified:** each player in the embedded line-up JSON carries `dataField` stats: `minsPlayed, goals, assists, totalAssists, shotsOnTarget, shotsTotal, shotsSaved, totalPass, accuratePassPercentage, totalTackle, wonTacklePercentage, fouls, wasFouled`. Players have IDs like `urn:bbc:sportsdata:football:player:s-e3h1tvkjrapl7usr04np8759m`. Goal events carry `"actionType":"goal"` with the minute. The only event type in the page was "Goal"; there was no separate assist event or set-piece flag. — same Dundee v Rangers page
- **Verified:** on these pages, "cross" or "corner" only turns up in the BBC journalist's written report, for example "Killian Phillips breezed out wide to clip in a cross for Sule to head in". That is prose, not data. There were no "Goal!" or "Corner, X. Conceded by Y" commentary lines. — [BBC: St Mirren v Dundee](https://www.bbc.co.uk/sport/football/live/c6gqw4v1853dt)
- **Verified:** the BBC fixtures list links each match's page, so a script can find matches by month. — [BBC Scottish Premiership fixtures, Oct 2026](https://www.bbc.co.uk/sport/football/scottish-premiership/scores-fixtures/2026-10)

### Inferences
- The `s-` plus 25-character player IDs look like Opta's newer ID format, which suggests BBC's Scottish match data comes from Opta. That would make BBC assists agree with Opta and, likely, with the fantasy game. Unverified.
- To credit the corner or free-kick taker, a script could take the assister from BBC and the delivery type from somewhere else. BBC alone can't say whether an assist came from a set piece.
- Speed: the page is server-rendered and updates during the match, so the assist is probably there within minutes of the goal. I only saw finished matches, so this is unverified.

### Gaps
- How quickly assists appear, or get corrected, during and after a match. Not observed.
- BBC's terms on automated reading. Not checked here. BBC's general terms are known to limit commercial reuse; read them before relying on the BBC.
- No set-piece type (corner, free kick, open play) anywhere in BBC's data for Scottish matches.

## 4. Club sites, Telegram, other feeds with per-goal assists

### Takeaway
Not researched to a verified standard; I ran out of tool budget. I found no Telegram channel or club feed giving assists per goal.

### Cited Findings
- None verified in this pass.

### Inferences
- FotMob and Sofascore publish per-goal assists for the Scottish Premiership, and FotMob's shot data marks goals as from a corner, set piece or free kick. That would supply the missing delivery type. This is from general knowledge, unverified here, and both apps' terms forbid scraping.
- Club match reports are free text and vary by club and by writer, so they are poor input for a script.

### Gaps
- FotMob, Sofascore and club-site checks still need doing, with each one's terms.
- Sportmonks (the project's data feed) should be checked for Scottish Premiership per-goal assists and corner events. Sportmonks covers the Scottish Premiership, but whether its plan includes it was not checked.
