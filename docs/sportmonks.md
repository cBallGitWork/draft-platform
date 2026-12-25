# Sportmonks

Everything the site knows about Sportmonks' football API, so a new read or stat never means looking
it up again. It is the site's only football feed ([ARCHITECTURE.md](../ARCHITECTURE.md), Services and
Data, says how the site uses it). Sportmonks' own docs: <https://docs.sportmonks.com/v3>.

**Contents:** [Where things live](#where-things-live) · [The addresses](#the-addresses) ·
[Add something](#add-something) · [Limits and quirks](#limits-and-quirks) ·
[Sent and not read yet](#sent-and-not-read-yet) · [Look at a real answer](#look-at-a-real-answer)

## Where things live

All in `convex/football/feed/`:

| What | File |
|---|---|
| Every address, what each read asks for with it (`include`), page sizes, the token's setting | `sportmonksUrls.ts` |
| Every code: match states, events, lineup types, metadata, team stats | `sportmonksIds.ts` |
| Every player stat's number, or that Sportmonks has none | `sportmonksStats.ts` |
| The shape of each answer | `sportmonksRaw.ts` |
| The one call that sends the token (`getData`), and clubs, players and matches as ours | `sportmonks.ts` |
| Which competitions are read | the `sportmonksCompetitions` table, never code |

`tests/convex/football/feed/sportmonksOneHome.test.ts` fails on an address or a code typed in
any other file under `convex/`. Real recorded answers are in `tests/support/recorded/`.

League ids on our plan: Premier League 8, Scottish Premiership 501, Bundesliga 82, Serie A 384,
La Liga 564.

## The addresses

Each starts `https://api.sportmonks.com/v3/football`.

| Function | Address | Gives | Read by |
|---|---|---|---|
| `leagueUrl` | `/leagues/{league}` | the league and its current season | `sportmonksSync.ts`, every six hours |
| `leagueSeasonsUrl` | the same, with `seasons` | every season it has had | `sportmonksPositionsSync.ts`, `sportmonksPastSeasons.ts` |
| `seasonTeamsUrl` | `/teams/seasons/{season}` | clubs, squads, who is out, grounds, managers | `sportmonksSync.ts`; positions, with its own `include` |
| `scheduleUrl` | `/schedules/seasons/{season}` | rounds and their matches | `sportmonksSync.ts`, positions, past seasons |
| `liveFixturesUrl` | `/fixtures/multi/{ids}` | score, clock, line-ups, stats, events, commentary, team stats | `sportmonksLive.ts` each minute, `sportmonksLateStats.ts` |
| `loadFixturesUrl` | the same | that, with each man himself | `sportmonksReload.ts` |
| `lineupsUrl` | the same | formations and where each man lined up | `sportmonksPositionsSync.ts` |
| `teamSheetsUrl` | the same | line-ups, and whether they are confirmed | `sportmonksTeamSheets.ts`, the hour before kickoff |

## Add something

- **More from a read we make:** add its name to that read's `INCLUDES` in `sportmonksUrls.ts` and its
  shape to `sportmonksRaw.ts`. It costs no extra call.
- **A new address:** a function in `sportmonksUrls.ts`, read with `getData`. Never `fetch` it yourself:
  `getData` keeps the token out of logs and lets staging be pointed elsewhere.
- **A new code:** a named line in `sportmonksIds.ts`, with Sportmonks' own name beside it.
- **A new player stat:** its number in `SPORTMONKS_STAT_IDS`, and its name off `NOT_IN_SPORTMONKS`. The
  catalogue decides which stats exist; a test fails on one with no decision.
- **A new competition:** a row in `sportmonksCompetitions`. No code.

## Limits and quirks

- 2,000 calls an hour for each kind of thing asked for; every page counts. Past it, 429.
- 50 rows a page, 50 matches a `multi` read. A whole match is about 130 KB before its commentary, so
  a season's load asks for 10 (`MATCHES_A_CALL`).
- Times are UTC. A postponed match keeps its old date until it has a new one.
- Commentary comes in two styles: Opta's fixed words, and loose ones that differ line by line. Of this
  season's 160 played matches, 157 were loose when loaded on staging on 23 Dec 2026 (counted from the
  comments of `/fixtures/multi`, 16,505 lines). 2024/25 and 2025/26 are looser still: loaded the same day, 15,310 of their lines
  went unread by this season's words, and 795 with their own.
  `sportmonksCommentLines.ts` reads the first, `sportmonksLooseLines.ts` the second. A line neither
  can read is named in the log. Not every goal's line is marked `is_goal`.
- To see a match as Sportmonks sent it, on staging:
  `npx convex run football/feed/sportmonksRecording:matches '{"ids": [19427208]}'`.
- To see a competition's season table and its live one as Sportmonks sent them, storing nothing:
  `npx convex run football/feed/sportmonksRecording:tables '{"competition": 8}'`.
- A VAR event (type 10) with `addition` "Penalty awarded" names a man of the side given the penalty. In
  the 316 matches read on 23 Dec 2026 he was the fouled man all 5 times the commentary named one too.
- Event type 1697 is a card VAR changed. That load held 10, each worded "Red card cancelled" or "Card
  adjusted" in `addition`: in match 19722084 one sits between "Yellow card cancelled" and the red card.
- A line-up can be a guess until `lineupConfirmed` says otherwise.
- Cards before 2024/25 are in the events only, never in a man's stats.
- Our plan sends the Premier League from 2024/25 on: asked for 2021/22, 2022/23 and 2023/24 on 23 Dec
  2026, it had none of them.
- A squad is today's, so a man who left mid-season is only in his matches' line-ups. A line-up can also
  name a man with no player id (match 19134581): he is left out, and named in the log.
- No match sends a clean sheet, and none seen has sent a team's red cards: we work both out.
- A state, or a stat that isn't a number, that we don't know fails that match, on purpose. A new one
  gets a line in `sportmonksIds.ts`. State 23, the second half of extra time, isn't handled: no
  league match has one.

## Sent and not read yet

Seen in real Premier League answers, 17 Nov and 1 Dec 2026:

- **With a match:** player ratings, captain (40), referees, weather, attendance, kit colours, TV
  stations, chances to win, odds, previews and reports, a likely eleven for the next round.
- **With a player or club:** preferred foot, height, transfers, trophies, past injuries, season stats.
- **Stats in no catalogue row:** chances created (9706), expected goals on target (5305).
- **Refused on our plan:** `expectedLineups`, `matchfacts`.

## Look at a real answer

- `node scripts/record-match.mjs` records a match (its header says how).
- Signed in to Sportmonks, <https://my.sportmonks.com/api/playground> tries any address with no token.
- Loading a season, and checking what was loaded: [setup.md](setup.md#the-fresh-start).
