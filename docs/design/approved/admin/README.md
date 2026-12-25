# Admin dashboard

**Contents:** [The pictures](#the-pictures) · [Approved](#approved) ·
[The Football Manager idea](#the-football-manager-idea) · [Interaction notes](#interaction-notes) ·
[Placeholders](#placeholders) · [Canvas](#canvas)

Route: `/admin` (Positions, its first tab), with Clubs, Matches, Settings and staging's Test beside it. The
Dubious goals tab is drawn in `admin-dubious-goals`, a match's goals and players in `admin-matches`, Scoring in `admin-scoring`, Availability in `auto-team`; Feeds (#2272)
and Feedback have no picture yet. Each tab is its own file under `src/admin/`
(#2271, part of #1034).

## The pictures

- `1440.png`: Positions, the queue waiting for the admin (new signings, no position, starts,
  flagged, removed) with Kota Takai, a new signing, open on the right.
- `1440-positions-starts.png`: Carlos Baleba's proposed CM from his starts, his starts by
  position, and "Approve Baleba's starts".
- `1440-positions-flagged.png`: Mohammed Kudus's CAM flagged after 4 starts in a row at W, his
  starts by position, and "Keep CAM", which sets CAM on him so it stays.
- `1440-positions-no-position.png`: Jaden Philogene, placed by no feed: his area until one does.
- `1440-clubs.png`: every club's shirt, trim and pattern, Sunderland first with no colours, its
  editor empty until set.
- `1440-matches.png`: a gameweek's fixtures, Man City v Everton picked to move, and the log of
  matches moved.
- `1440-settings.png`: positions from starts, when positions change, and the site's settings,
  including the dubious goals lock (3 hours, `S24.22`), and Late feeds: how long each feed can
  go without data before it's late (`S15.10`, #2870).
  Under them, Draft ranking just uploaded with two players skipped (`S04.8`, `S04.40`, #3989) and
  Booking limits (`S05.60`, `S05.86`, #4002).
- `1440-settings-ranking-refused.png`: a ranking file refused, its bad lines listed (source
  `Admin-Settings-RankingRefused.dc.html`).
- `1440-clubs-points.png`: Clubs with each club's league points, Everton's set by hand (`spec/18`,
  #3991; source `Admin-Clubs-Points.dc.html`).
- `1440-dubious-goals.png`: the goals waiting, Mitoma's 34' open: the commentary around it, the
  rules' pick and why, Brighton's players plus No assist, and where to check (`S24.19`, `S24.29`;
  source `Admin-DubiousGoals.dc.html`).
- `1440-guide.png`: the Guide tab, Roles open (`spec/23`, Writing it; source `Admin-Guide.dc.html`).
- `1440-test.png`: staging's Test tab (`S20.25`): what reaches every league on the left, the leagues in
  the middle, and Test league 3 picked, Jamie's sign-in link ready (`/admin/test`; source
  `Admin-Test.dc.html`).

## Approved

30 Nov 2026: Craig, "Approve it". With it:
- "From the fixture list": the admin picks the match to move from that gameweek's fixtures.
- "Draw them first": the Positions panel for a starts row, a flagged row and a player with no
  position.
- "Its shirt": each club's shirt sits beside its name in the Clubs list.

The four reviewers' fixes, before Craig saw it: matchday mode 3 hours before the first kick-off
and 2 after the last whistle (spec/12); the stat-correction window in hours (1, `S07.2`; the code
stores minutes); the dubious goals lock named as a lock; the club inside the Player cell; an
outline chip for a player with no position; Sunderland's editor empty rather than a made-up red;
"No colours" in the Pattern column; Save as the white action.

10 Dec 2026: Craig, "Approve", of the Guide tab (#2984, #2980; the tab built in #2975 was never
merged): Guide's sections and entries in the order managers see them, the open entry beside them.

10 Dec 2026: Craig, "Approve", of Late feeds on Settings (#2870): one row per feed, the gap typed
in minutes with the same time in hours beside it. The same day the first box was reworded, Craig
having found it confusing: "Positions from starts", I check them first or Use them straight away. Also that day, Site settings gained "Show player
photos, from Sportmonks", a tick box (`S12.46`).

10 Dec 2026: Craig approved the Dubious goals tab (#2814) after three changes: each scorer's club
shown, the highlights linked as a YouTube search for the match, and each player's real club
number beside his name.

24 Dec 2026: Craig, "Yes, do both", to merging Scoring and building the Test tab as drawn. He had
asked for "a tab just for the stage/debug stuff" the day before. The four reviewers' fixes, before
he saw it: one league list for every job, in place of three pickers; each note beside its button;
Settle bids on one press; Reset offered on every league, bots or not.

25 Dec 2026: Craig, "Yes, build them", of Draft ranking, Booking limits and League points. With it,
"Yes, add it", to downloading the players with their ids: Download the players was drawn in after
his yes. The four reviewers' fixes, before he saw them: the players skipped are listed; the refusal
sits above the button; a set total in lilac, and it says it stays put; Save greyed until something
changes; the booking headings over their figures.

## The Football Manager idea

FM's inbox: the list on the left, the picked item on the right, one tab per job.

## Interaction notes

- **Tab counts:** orange, the items waiting (Positions, Clubs, Dubious goals).
- **Positions filters:** All and each kind, with its count.
- **A queue row:** opens the player on the right; its panel follows the row's kind.
- **✕ on a position:** removes it; a removed one stays off.
- **Give him / Set:** sets a position, which stays until removed.
- **Approve (name)'s starts / Approve the club:** the positions from starts count (spec/06).
- **Keep (position):** sets it on him, so the flag can't remove it.
- **His area / Set:** the area he counts towards until a feed places him (`S06.1`).
- **Find any player:** opens that player on the right, queue or not.
- **Clubs row:** opens the editor; Save sets shirt, trim and pattern.
- **Matches gameweek tabs and rows:** pick the match; Move it moves it and adds a log line.
- **Settings:** each panel saves on its own; Positions from starts saves on click. Late feeds: a
  feed with no data for longer than its time shows Late on the Feeds tab and emails the admin.
- **Draft ranking:** Download the players saves a file of every player with his name, club and
  Sportmonks id, to type the ranks into. Upload a new ranking opens the file picker and uploads the
  file picked, or says which lines to fix and keeps the ranking held. The list of lines scrolls past
  six. A file refused whole (empty, or too long) shows its reason with no list. With none uploaded,
  Players ranked is 0, Uploaded says Never, and the button is Upload a ranking.
- **Booking limits:** a table per competition. Add a limit adds an empty row, ✕ takes one out, and
  Save, lit once something has changed, saves that competition. "Any" is an empty box: any time in
  the season.
- **League points:** opens with the picked club. Save, lit once the number changes, sets the total,
  which stays until it's changed, whatever the club's results. Go back to 23 (Sportmonks' own
  number) clears it, and shows only while a total is set.
- **Dubious goals:** a row opens the goal on the right. Pick the assister or No assist, then
  Settle it: the goal leaves the list and the pick counts in every league. Unsettled, the rules'
  pick stands when it locks. The highlights link opens a YouTube search for the match.
- **Guide:** an entry opens it on the right; Save shows the change to managers at once (S23.15).
  Up and Down move a section or an entry, the end one's greyed; Move to puts an added entry in
  another section (S23.17); Rename and Add a section name a section; Add an entry adds one to the
  open section. Remove section is there only for an empty one; one with entries says "Remove or
  move its entries first", and Tactics "Holds the formations, so it stays" (S23.14, S23.17).
  Formations and Classic sides follow the formations list: Up and Down only, no Move to or Remove
  (S23.16). The text is plain; [Rules] marks the link to the reader's league rules (S23.18).

- **Test, every league:** the orange strip says how far the gameweek last played or ended has got: being
  played, stopped part-way and what to press, or the leagues a step failed in. No strip before the
  first. Play the next gameweek, Full time and Next deadline each ask first, in their own row. Set
  deadline takes a gameweek and a time. What came of each, or why it was refused, shows under it.
- **Test, Leagues:** a row opens the league on the right; Bots is blank for one with none. Make a
  test league adds one. "No leagues yet." with none, and "More leagues not shown." past what the
  list holds.
- **Test, the picked league:** Settle bids goes on one press. A bot's name gets his link, "Open as
  Jamie", in his row, which opens a tab of its own; the last name pressed is the only one with a link.
  A league with no bots shows only Settle bids and Reset. Reset asks first.

## Placeholders

- None. Names, counts and times are samples.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, boards `Admin-Positions` (and its `-Starts`,
`-Flagged`, `-NoPosition`), `Admin-Clubs`, `Admin-Matches`, `Admin-Settings`, `Admin-DubiousGoals`,
`Admin-Test`, `Admin-Settings-RankingRefused`, `Admin-Clubs-Points`.
