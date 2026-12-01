# Skeptic's check: "More from our own Sportmonks feed"

Checked 28 Nov 2026 with curl only (docs pages as `.md`, sportmonks.com pages as HTML). No token, no browser, no login. Repo files and project memory read locally.

## Checks that apply to every row

- **Robots, docs:** confirmed. https://docs.sportmonks.com/v3/robots.txt: `User-agent: *` / `Content-Signal: ai-train=yes, search=yes, ai-input=yes` / `Allow: /`.
- **Robots, site:** confirmed. https://www.sportmonks.com/robots.txt: `User-agent: Claude-User` / `Allow: /` (also ClaudeBot, Claude-Web).
- **Terms quotes:** confirmed word for word at https://www.sportmonks.com/terms-of-service/: "may only be used by the User for a single domain. Any use by the User across multiple domains requires prior written consent", and "Reproduction, transfer, distribution, or storage of Sportmonks' services or data is prohibited without prior written consent", with APIs and MCP servers named.
- **Missed by the researcher:** (a) the same terms page says "Use of data and/or other materials from Sportmonks is permitted only for personal and non-commercial purposes". It sits in the website-materials paragraph, but it does say "data". (b) Sportmonks' own docs tell subscribers to store data. api-faq.md ("What should I cache, and for how long?") gives cache times and says "Never share one account's cached response with another account". best-practices.md says to "store them in your application database or cache". So the docs expect storage, while the terms ban it without consent. The one email to Sportmonks the researcher suggests should ask about the storage line, the single-domain line and this line together.
- **Free on Starter:** the docs' "Included in every plan" list (data-features-per-league.md) has "Livescores and events", "Lineup statistics" and "Trend analysis". It does not name commentary or timeline. The pricing page says "All plans include the same professional-grade data features" and names "in-game events, ball coordinate tracking". Trial reads alone don't prove base-plan access: on the trial we also saw per-player xG and pressure, which stop after 1 Dec. But memory has us reading commentary on the earlier Football Free Plan (Scottish only), which makes commentary a core feature.

## Verdicts per source

1. **Commentary (`comments`): corrected.**
   - Example: confirmed. Docs fixture 18535605 reads "New attacking attempt. Ryan Kent - Rangers - shot with left foot from outside the box is saved in the right corner. Assist - James Tavernier." and "Fouled by Matt O'Riley - Celtic".
   - Coverage: "The commentaries are available for the major leagues" (commentaries.md) is confirmed. "All five" rests only on project memory (17 Nov: "all five send the same: ... commentary naming assisters"). I could not re-check it without a token. Memory does show PL, Scotland and the Bundesliga (Bremen v Gladbach: "Commentary is thin (124 lines)"). LaLiga and Serie A are unverified.
   - Correction 1, names but no ids: the Commentary entity fields are only id, fixture_id, comment, minute, extra_minute, is_goal, is_important and order. Players appear in the text, not as ids, so we must match names. Memory's 28 Nov bug sweep already hit this ("Ryan Christie" matched an Ipswich player).
   - Correction 2, order: lines come out of order. Memory says "the goal line comes before its build-up" and "78 of 128 same-minute shot lines sit after the goal". "Same frequency as events" is the docs' typical figure, not a measured delay for the build-up lines.
   - Speed: the line "Live commentary: updated at the same frequency as events" is confirmed in api-faq.md.

2. **`timeline` include: confirmed, one detail corrected.**
   - Confirmed quotes: "returns a curated subset of in-match events"; "null for team-level entries like corners"; "observed on a single tested fixture and may not be exhaustive".
   - Docs example confirmed: type_id 126, minute 12, player_id null, "1st Corner", fixture 19714695.
   - Correction: the timeline table lists offside as 1514 only. 568 isn't there.
   - Not proven: whether shot rows carry a player id. Not named in the "every plan" list.

3. **`lineups.details` minute changes: corrected.**
   - Celtic 1-0 Kilmarnock example: confirmed from `tests/support/recorded/sportmonks-fixture.json` (fixture 19722750). The goal event is minute 26, Liam Scales, assist Camilo Durán, "Left foot shot", sub-type 1521. Durán has 117=4, 9706=4, 580=2, 79=1, 98=2 and 96=2. Nine Celtic players have 117 of 1 or more.
   - Docs lines confirmed: lineups.details "update infrequently" (best-practices.md) and "Statistics | 30–60 seconds" (api-faq.md). The live tick comment in sportmonksLive.ts says it reads the running totals every minute and writes "over the last read".
   - Correction 1: 115 (penalties won) and 9706 aren't in the docs' Lineup stats table; 580 is listed only for Player/season.
   - Correction 2: 115 isn't in our recording, though that match had no penalty, so its absence proves nothing. Memory has GW10 "Penalties Won 6" from Sportmonks stats, but also Bogle GW11: "no Penalties Won stat for him".
   - Not proven: whether the counters actually rise during play within a minute. No live read was checked, so the change-per-minute method is untested.

4. **Goal type and sub-type, plus VAR: confirmed.** events.md says "There is no standalone \"Assist\" `type_id`". The type ids are 14, 15 and 16. The sub-types are 1519 Free Kick, 1510 Hit the post, 1694 Header and 1521 Left foot shot; VAR is 10, with 1512 and 9698. "Scores: typically updated within 10 seconds of a goal" is confirmed. One addition from memory (Gvardiol GW4): the goal event can leave the assister blank while the player's stat 79 says Assists=1, so stat 79 is worth checking first.

5. **`trends` and `ballCoordinates`: confirmed.** Trends tie each value to "a specific participant (team)" and are "included in all base plans". Ball position: "There is no `player_id`", "approximately 6.3 times per minute", "~15 seconds" delay, and "typically available for" PL, La Liga, Serie A, Bundesliga and Ligue 1 (Scotland not named). Neither names anyone.

6. **Odds `winning` flag: refuted on "free".** The docs line "Determines if the odd is winning or not" is confirmed, and "Premium Odds do not have winning odds functionality yet" too. But project memory (fantasy-assist-plan.md, 28 Nov) says "Odds & Predictions add-on dropped 28 Nov at Craig's word; Sportmonks bills €29/mo Starter from 1 Dec". The researcher's "already bought (€44/mo)" is out of date: from 1 Dec this source costs money. Whether `winning` is ever set on assist markets is undocumented.

7. **xG, Pressure, Match Facts, News: confirmed as ruled out, one price corrected.**
   - Confirmed: xG Basic €19-€99 and Advanced €199-€399 (expected/coverage.md); Pressure €9-€29; News "€99/month for all plans" and "AI written in collaboration with United Robots"; no expected-assists (xA) type in expected.md.
   - Correction: Match Facts on Starter is "Basic Pre-match €29 /mo" or "Advanced + live + AI overview €149 /mo" (https://www.sportmonks.com/football-api/match-facts/). €29 doesn't cover live.
