# Matchup's second panel (2 Jan 2027)

All sixteen pages drawn in the round, with today's page and the planted-fault copy, ranked blind by three fresh reviewers. Letters were shuffled by hand, a different order for each (`panel-2-key.json`). No sceptic ran on this panel. All three reviewers caught the three planted faults, and every reviewer's letters matched the key.

| Order | Page | Visual | Phone, Saturday | PC, Sunday | Sum |
|---|---|---|---|---|---|
| 1 | Flash, a half each | 7 | 3 | 5 | 15 |
| 2 | Two halves, scrolling | 8 | 5 | 2 | 15 |
| 3 | Two halves, with tabs | 10 | 2 | 3 | 15 |
| 4 | Flash, with tabs | 9 | 1 | 7 | 17 |
| 5 | Two halves, a half each | 4 | 12 | 1 | 17 |
| 6 | 7 behind | 2 | 7 | 9 | 18 |
| 7 | The Halfway Line | 3 | 8 | 10 | 21 |
| 8 | Gantry | 1 | 9 | 11 | 21 |
| 9 | Flash, first go | 12 | 4 | 8 | 24 |
| 10 | Flash, scrolling | 14 | 6 | 6 | 26 |
| 11 | The match screen | 15 | 10 | 4 | 29 |
| 12 | Lit up to now | 5 | 16 | 14 | 35 |
| 13 | The Weekend Skyline | 6 | 14 | 17 | 37 |
| 14 | Interlocked | 13 | 11 | 16 | 40 |
| 15 | Half and Half | 11 | 13 | 18 | 42 |
| 16 | The Hole | 16 | 15 | 13 | 44 |
| 17 | today's page | 18 | 18 | 12 | 48 |
| 18 | the planted-fault copy | 17 | 17 | 15 | 49 |

The three Two halves versions share one PC picture, as do Flash's halves, tabs and scroll versions, so the PC reviewer split each trio on the phone alone.

## What the reviewers found that holds whichever page is picked

- Only today's page lets a first-season manager see in full how a player got his points. Every new page gives a total and marks, and a sum only if a tap opens one, which a picture can't show (PC, Sunday).
- Two halves' key says a blue shirt means "still to play", but Pickford wears blue and is playing (PC, Sunday).
- "Rogers taken off 0" in the feed sits against his 3 on the pitch, and reads as if he lost his points (PC, Sunday; Two halves and Flash).
- The boot mark has no key on most pages (PC, Sunday).
- Gantry and The Halfway Line put Kroos Control's score above Saka Potatoes'. The phone reviewer asks whether your own score should always come first (taste, Craig's call).
- Tabs hide the other eleven and scroll puts it below the first screen: the phone reviewer ranked the tab versions first and second, the PC reviewer ranked scroll above tabs.
- "7 behind" was ranked second by the visual reviewer, who said it has the more distinctive look and the clearer lead and lost first place only for having no pitch. The Hole ranked sixteenth: "it could be a budget dashboard".

## The share pack

`share/build.mjs` makes one titled picture per page (phone and PC side by side) and an overview, from `share/top10.json`: the ten highest by the summed order above, lettered A to J in that order. Run as `node share/build.mjs <this folder> <out folder> share/top10.json`.
