---
name: bootcamp
description: Run Boot Camp, Spark's exam: a hunter reads this project's code as it stood before a past fix, never told the bug, and is scored on whether a lead points at the lines the fix changed. Also builds the exam from merged fix PRs and reports how Spark is doing (caught rate, false finds, misses by lens, tokens per real bug). Use only when Craig asks for Boot Camp, the exam or Spark's report.
argument-hint: "[report | exam | sit N [area] [hunter]]"
---

# Boot Camp

Spark's exam (forge#93, step 6). Questions are real bugs this project fixed: the commit before each fix
and the lines the fix changed. A hunter sits a question by hunting that commit's code; a lead whose
`where` falls within five lines of a changed line caught it. Code only: the server runs today's code.
Everything is kept in Forge's Library, never in this repository.

**Only when Craig asks.** A sitting spends the week's Claude allowance: a hunter per question.

## Report

    node ~/forge/bin/bootcamp.mjs report <project>

Give Craig its lines as they are: the exam by hunter, real hunts' confirmed and false finds, misses by
lens, tokens per real bug.

## Build the exam

    node ~/forge/bin/bootcamp.mjs exam <project>

From merged `fix:` PRs that close an issue, run in the project's own folder; again whenever fixes have
landed since. A fix over more than three folders is left out as a grab bag. It won't write a smaller exam
over the one kept unless given `--replace`. Misses kept in the
Library become questions, sat first.

## Sit

1. Pick the questions, at most ten; the hunter is `linda` unless Craig names another:

       node ~/forge/bin/bootcamp.mjs sit <project> <N> [--area convex/leagues] [--hunter kat]

   It prints a brief per question. The briefs hold the commit and the area, never the bug.
2. Start the hunter on each brief, side by side, as its own agent (`kat`, `linda`). Give it the brief's
   path and nothing else: no lead, no hint, no issue, no PR. Wait for each hunter's completion notice, not
   only its report: the notice gives its tokens. Add them to the run's `usage.jsonl`:
   `{"agent":"linda","question":"pr-12","tokens":N}`.
3. Score and keep it:

       node ~/forge/bin/bootcamp.mjs score <project> .spark/bootcamp/<run>

   It won't score while a question has no sightings file or no token line, so an early score can't keep a
   false miss. Sightings out of shape go back to their hunter once; `--no-tokens` only if the notice is lost.
4. Tell Craig in a few lines: caught of sat, each question as caught or missed with its fix's title and
   address, and the other leads the hunter raised. Those are unproven: say so, and ask once whether to run
   `/spark` on any of them. Nothing is filed from an exam.
