# Football: the match page

Route: `/premier-league/match/$fixtureCode`, checked on `/premier-league/match/$fixtureCode?preview=manager`.
For #1032.

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: the scoring notice is a tag in the row with Back.

## The pictures

Arsenal 2–1 Chelsea at 67', as Saka Potatoes' manager sees it, with Saka picked.

- `1440.png`: Overview, List. Both team sheets with their substitutes, then Saka's panel, Team
  stats and the Commentary in a column on the right.
- `1440-pitch.png`: Overview, Pitch. Both lineups on one pitch, with each side's men who went off
  and its substitutes beside it.
- `1440-player-stats.png`: Player stats, Stats. Each man's stats for the match, ShB, HW and BCM
  after SoT; no Shots panel (redrawn 10 Dec 2026).
- `1440-player-stats-points.png`: Player stats, Points. The same table with the points each stat
  earned him.
- `1440-highlights.png`: Highlights, after full time. The match's YouTube highlights, and its
  Moments beside them.
- `PremierLeague-Match.dc.html`, `PremierLeague-MatchPitch.dc.html`,
  `PremierLeague-MatchStats.dc.html`, `PremierLeague-MatchStatsPoints.dc.html` and
  `PremierLeague-MatchHighlights.dc.html`: their sources from the canvas.

## Approved

10 Nov 2026: Craig, "Looks good". On the way there:

- Keep the scorers' line under the scoreboard. Yellow and red cards are two rows of the team stats.
  The team sheets' column is headed "Owner".
- "A match needs a ten for detailed stats Tab": Overview | Player stats tabs.
- "We probably need an assist icon somewhere too": a ball for a goal, a boot for an assist and
  small yellow and red cards follow a man's name on the sheets, the pitch and his panel.
- From the reviewers' ideas: a man's panel opens when he is clicked, there is a Pitch view of the
  lineups, and your own players are highlighted.
- After the check of FM and other fantasy sites (FotMob, FantasyPros, ESPN): a Stats | Points
  switch on Player stats, and a shot map with each shot's xG. The shot map was later dropped:
  Sportmonks sends no shot's position or xG, so each man's row on Player stats has his shots
  blocked, hit woodwork and big chances missed instead ("Shot counts instead", Craig, 17 Nov 2026;
  spec/10 S10.8). Redrawn without the Shots panel on 10 Dec 2026 (#2756). Craig, shown that FPL's
  live feed sends each player's gameweek xG for free, chose "No xG": shot counts only.
- Live points carry a small grey "prov." until the gameweek's points are final.
- "Oh highlights tab too for YouTube connection?": a Highlights tab with the match's YouTube
  highlights. Craig approved its picture the same day: "Yes, approve".

## The Football Manager idea

FM's match screens: team sheets and match stats round the action, the pitch view of both
formations, and the shot map with xG on its analysis tab. Their organisation, never their colours.

## Interaction notes

- **Back:** returns to Football's fixtures for that gameweek.
- **Overview | Player stats | Highlights:** the tabs under the scoreboard.
- **List | Pitch:** shows the lineups on Overview as two team sheets or on one pitch.
- **A man's name**, on a sheet or the pitch: opens his panel at the top of the right
  column, with this match's points by stat and "His card" (his player card). The picked man's row
  has the cyan bar.
- **Your own men:** their rows are lit and their owner is in white; on the pitch, a cyan underline.
- **Stats | Points:** swaps each stat's count for the points it earned him; Pts stays the same.
  Points adds an "Other" column before Pts, so a row adds up (Craig, 25 Dec 2026; S10.23).
- **Highlights:** plays the match's highlights from YouTube in the page; "Open on YouTube" opens
  them there.
- **A moment's ▶ time:** plays the highlights from that point.
- **"prov.":** shows beside live points until the gameweek's points are final, then goes.

## Placeholders

- The shot map and the shots lists are dropped, not greyed: Sportmonks sends no shot's position or
  xG on any plan, so Player stats shows shot counts instead (Craig, 17 Nov 2026; S10.8).
- The highlights video: from YouTube, each competition's own English-language coverage ("YouTube,
  each league has English language coverage", Craig, 10 Nov 2026), held per competition. Each
  moment's time in the video has no source yet, so the ▶ times are greyed placeholders.

Canvas: <https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, the "Football ·" boards.
