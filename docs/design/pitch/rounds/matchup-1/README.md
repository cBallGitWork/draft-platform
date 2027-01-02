# Matchup, the first full /pitch round (1 to 2 Jan 2027)

Where the round stands, for the session that carries it on. Craig has not picked yet.

## What was drawn

Each folder holds `page.html`, `phone.png` (390), `pc.png` (1440) and, where there is one, the designer's `report.md` and `card.md`. `shoot.mjs` is the stand-alone render script the designers used (the project's own needs the Mac's Chrome).

| Folder | Kind | Director | Panel (summed, of 9) |
|---|---|---|---|
| `gantry-telly` | fresh, card "On the telly" | show | 3 |
| `halfway-line-proper-pitch` | fresh, card "The proper pitch" | show | 6 |
| `lit-up-to-now-match-screen` | fresh, card "The manager's match screen" | show | 7 |
| `refiner` | the refiner | show | 4 |
| `weekend-skyline-rule-keeper` | the rule-keeper, card "Match by match" | bin: on a phone you can't see your own side | 5 |
| `half-and-half-outsider` | the outsider | show | 9 |
| `interlocked-fm-screen-v1` | fresh, card "The FM screen", added at Craig's asking | show | 1 |
| `flash-retro-v1` | fresh, card "Retro", added at Craig's asking | bin, on judgement: not premium | 2 |
| today's page (`docs/design/approved/matchup/1440.png`) | | | 8 |

After Craig's reactions the FM screen and Retro designers redrew, unseen by the director or the panel:
- `two-halves-fm-screen-v2-shirts`, `flash-retro-v2-shirts`: shirts, a half each on one pitch, the goal as one plain line.
- `two-halves-fm-screen-v3-tabs`, `flash-retro-v3-tabs`: the same with a tab per team on the phone (`phone-them.png` is the other tab).

`panel-findings.md` holds the three reviewers' rankings and 33 findings under one set of letters (A outsider, B proper pitch, C refiner, D match screen, E rule-keeper, F telly, G FM screen v1, H Retro v1, J today). The sceptic: 16 stand, 16 weakened, 1 falls (32). `panel-key.json` is each reviewer's own lettering.

## Craig's words this round

On `../../decisions.md`. In short: shirts, not cards; nothing cartoony (Gantry and Lit up to now were); nothing that pops up as if he had been watching, because he opens the phone, checks the scores and closes it; a vidiprinter is allowed on some; on the phone the two sides share the pitch by tabs or by scrolling down, a team at a time.

## Next

1. A scroll version of Two halves and Flash for the phone: a full-size pitch per team, yours then his. Not drawn.
2. Craig asked for Fireteam to say what is missing from these pages. Not run. The team's briefs are on his Mac, not in the repo.
3. Craig picks one whole, with up to two borrowed parts; one merge; riffs; then the panel record's line for his pick.

## Stage 6, carried on (2 Jan 2027, a second cloud session)

The work was meant to move to Craig's Mac, but this session ran in the cloud again with no computer attached, so the taste-check pictures and Fireteam's briefs were still out of reach.

- `pick.html` is the side-by-side sheet of the six pages he is choosing between: the phone pictures, and the 1440 ones with `?pc` on the address.
- The free checks on the six, re-rendered here with `shoot.mjs`: every font loaded, no sideways scroll at 390 or 1440, and `scripts/design-lint.mjs` is clean on the four it was run on (both v3 pages, The Halfway Line, the refiner's). The director and the panel have still not seen v2 or v3.
- The refiner's phone page is already a scroll version: a full pitch for Saka Potatoes, then one for Kroos Control. It is the only one of the six that is.
- The Halfway Line's phone page is a half each on one pitch with the score between them, which his 2 Jan words call neither tabs nor scrolling. Its goal is a bubble pointing at Haaland's shirt with no minute on it; his words ask for a fact already on the page, with its minute. Both are for the merge if he picks it.
- On PC, Two halves and Flash are one layout in two paints (a score column on the left, one pitch with a half each): a choice between them is a choice of look.
- The scroll redraws are still not drawn and Fireteam is still not run. No agent was started: the go-ahead question for the two designers was refused by the ask hook (`guard_ask.py`) as a phone-layout detail under "focus on desktop for now, mobile can wait" (1 Nov 2026), though this page's sheet says "Phone leads" (1 Jan 2027). It was put to Craig in chat as what should be drawn before he picks.

## 2 Jan, later: scroll versions, two disruptors and a second panel

Craig: "Yes do it all, more the merrier"; "get two more designs in from people who don't follow the rules but want to solve the problems still, a disruptor"; "For phones the scores do seem a little too big/taking up screen space"; and of the ten to share, "Maybe the top 10 from the rankings from our team".

- `two-halves-fm-screen-v4-scroll` and `flash-retro-v4-scroll`: a full pitch per team on the phone, yours then his, and a smaller score (Two halves 166px to 76px, header 344px to 211px; Flash 128px to 68px, header 263px to 158px). PC unchanged.
- `the-hole-disruptor` and `seven-behind-disruptor`: two `pitch-outsider` designers given only `disruptors-problems.md` (the eight problems the round ran into), the sample data and the tests. Both dropped the pitch and led with the gap, as the first outsider did. "7 behind" works out figures the data does not state ("27 min left", the gap at earlier stages): check against "nothing invented" before it goes further.
- All four re-shot clean at 390 and 1440 and clean on the design lint.
- `panel-2.md`: the second panel's order over all sixteen pages. Top ten: Flash a half each, Two halves scrolling, Two halves with tabs, Flash with tabs, Two halves a half each, "7 behind", The Halfway Line, Gantry, Flash first go, Flash scrolling. Seven of the ten are versions of two designs.
- `share/`: the script and list behind the pictures made for Craig to share.
- Still not done: Fireteam on what is missing, the director on the later pages, a sceptic on the second panel, Craig's pick.

## Notes on the method (its first run)

- Usage: a designer's pass was 57,000 to 84,000 tokens and about five minutes; a redraw 90,000 to 135,000; the director's cull 148,000; a reviewer about 53,000; the sceptic 57,000. The plan's remaining allowance can't be read from a cloud session.
- Isolation leaks: designers could see Craig's short chat lines from the session and the repo's name, though no project rules, memory or old pictures. `fit-to-show.md` names two of Craig's brief words ("premium, fun"), which the outsider should not see.
- The taste-check pictures live on Craig's Mac, so the telly designer had none.
- Done by hand, as the kit has no script yet: the panel's lettering and shuffle, the measuring, the planted-fault copy (all three reviewers caught its three faults). One reviewer confused the letters of three pictures.
- Today's page has no phone picture, which the reviewers counted against it.
- The director's card check earned its place (it sent two of four cards back). The director and the panel disagreed on two pages (Flash and the Skyline). Craig's own reactions changed the pages more than either.
- With shirts and a half each, the two redraws became one layout in two paints: the difference test would call them twins.
- The second panel: a reviewer over 18 pages was about 75,000 tokens and two minutes; a disruptor 55,000 to 63,000; a scroll redraw 127,000 to 152,000 (the designers' earlier work is carried along). The disruptors could see two of Craig's chat lines, the same leak as before.
