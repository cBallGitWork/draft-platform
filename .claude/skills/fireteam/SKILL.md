---
name: fireteam
description: Send in Fireteam, the playtesters. A group of AI players with different habits use a project's site together for real, over several stages, on a throwaway copy; jobs are checked against what the site saved, and a separate checker replays every finding. Finds where people get stuck and what breaks between them; never says whether it's fun. Use when Craig asks for Fireteam, the playtesters or another go.
argument-hint: "[stages to play, or the area to focus on]"
---

# Fireteam

QA checks it works. Fireteam plays it (Craig, 1 Jan 2027: "We have qa but maybe we need a name for the play
testers team": "Fireteam"). Use `/qa-panel` for one sitting by strangers; use this for anything that only
makes sense with a group over time: a draft, a season, a week of trades.

**Only when Craig asks.** It spends the week's Claude allowance.

**What it can't tell you.** Whether it's fun, whether people come back, which look they'd like, or whether a
trade starts a row. Nothing published shows AI players can judge those. Say so in the report, and give those to people.

## The project's half

`.studio/fireteam/` (or the folder in `FIRETEAM_HOME`):
- `team.json`: `league`, `people` (each a `name`, `email`, `brief`; `runner` for the runner's own hands, `random`
  for the random presser, `"phone": true` for one who plays on a phone-sized window, by touch) and `ports`. Write a brief as habits, "looks for the gap in every rule", not a
  life story: habits find more, life stories make them less like people.
- `site.mjs`: starts the site, and holds the jobs and the kit checks. What it exports is at the top of
  `scripts/fireteam-site.mjs`.
- `run/`: this run's diaries, log, pictures and findings. Git must ignore it, and the site won't start until it does.

## 1. Settle the go

From the arguments, or ask Craig once: which stages, and the one question this go answers. Start from the saved
start nearest to it, never from sign-up when the question is line-ups. Move the last go's `run/` aside first.

Write each job as a goal, never as a button: "field a legal eleven before the deadline". Keep what you
hope or fear they'll find out of every brief; it goes in your own notes. Every job that leaves something saved
gets a `done` check.

## 2. Check the kit before anyone plays

    node scripts/fireteam-site.mjs --from <saved start>     in the background, through the project's own wrapper
    node scripts/fireteam.mjs run ready

Nobody can play until every check passes. A false alarm from the set-up costs more than a missed bug. When
the checker finds a `kit` fault, add a check for it, so it can't come back.

Start `node scripts/fireteam-live.mjs` and send Craig its address.

## 3. Play a stage

    node scripts/fireteam.mjs run stage <stage>

Start a `fireteam-player` for each person, in the background, with: his name and brief, the Fireteam folder, where
`fireteam.mjs` is, the stage's name, and what the site is ("real players, a made-up season"). Nothing else. All at
once when they need each other, else three at a time; watch the machine's memory. Run the random presser beside them.

When they are back:

    node scripts/fireteam.mjs run score

It sets what each said beside what the site saved, and counts tries that failed. Waiting for a turn is counted
apart. Look hardest at: gave up; "says done, but it isn't saved"; no word; and anybody with far fewer calls than the rest.

## 4. Check the findings

Start one `fireteam-checker` with the folder, the stage, where the spec is, and the read-only commands. It runs
before the next stage, while the site is as the players left it. Then save, and play the next stage.

Fix an obvious fault between stages when it stops people playing, then put someone new on that job. Anything that
needs a rule, or is taste, waits for Craig.

## 5. Report to Craig

Short and ranked, no marks out of ten:
- the site's faults, worst first, and what each does to a person;
- jobs: how many done, gave up, or said done and weren't, and where people would slip;
- taste, as questions for him;
- Fireteam itself: findings that held up, false alarms by kind, and planted faults caught if any were planted;
- what nobody tried.

Never compare marks or feelings between goes: the players and the site both changed. "Four gave up on trades, now
none do" on the same jobs is fair, if you say what else changed. Head-counts aren't votes: the players share a model.

File only what Craig picks.
