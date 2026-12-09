---
name: spark
description: Run Spark, Forge's bug hunt, on this project. The hunters Kat (access) and Linda (rules and data) read the code at a pinned commit and try the server through Cortana as a run's throwaway accounts; the Arbiter, on a different model, proves or kills every lead; Craig gets a short ranked list. Use only when Craig asks for a hunt, a Spark run or a bug sweep of an area.
argument-hint: "[area or areas, at most two, e.g. trades waivers]"
---

# Spark

Forge's bug hunt (forge#93; Craig, 8 Dec 2026). You are the lead (Spark, the Monitor): you build the
brief, start the hunters and the Arbiter, and do no hunting yourself. Agents can't start agents, so the
lead is always the main session.

**Only when Craig asks.** Never schedule it or run it unasked. A run spends the week's Claude allowance.

## 1. Settle the run

From the arguments, or ask Craig once:
- **Areas:** at most two. Wider runs skim instead of reading (Josh's handover); split them.
- **Commit:** `origin/main`'s, by default. Every hunter reads that commit, never the working copy.
- **Writes:** the run's cap is in `.studio/spark.json`; give each hunter a share and keep a third for the
  Arbiter.

Read `.studio/skills.md` for where the spec and the code for each area live.

## 2. Start the run

    node scripts/cortana.mjs start 3

It prints the run id and the accounts (A the commissioner, the others a team each). A refusal (wrong
deployment, a deploy key, the run folder not ignored) stops the run: tell Craig what it said.

## 3. The brief

One brief, the same for both hunters, written to `.spark/runs/<run>/brief.md`:
- the run id, the commit, the areas and their folders;
- the accounts as `start` printed them, and each hunter's share of the writes;
- the spec files for the areas;
- **the known bugs:** open and recently closed issues for the areas (`gh issue list --state all --search
  "<area>" --limit 30`), one line each with its full address. Hunters can't search the tracker, so this
  list is their search;
- **what nobody can read:** outside services, logs, anything on the live site;
- the sightings file each writes to: `.spark/runs/<run>/sightings-<hunter>.jsonl`.

Never put a lead, a hunch or the answer to a past bug in the brief. A hunter that knows what to find
finds it and nothing else.

## 4. Hunt

Start Kat and Linda side by side (the `kat` and `linda` agents), each with the brief's path and their own
sightings file. When any agent returns, add its tokens, as its result reports them, to the run's
`usage.jsonl`: `{"agent":"kat","tokens":N}`. Boot Camp reads them for the allowance spent per real bug.
When each returns, run `node scripts/sightings.mjs` on its file. A file that fails goes
back to its hunter once with the problems; still failing, its bad lines are dropped and counted.

## 5. Judge

Start the `arbiter` agent with the brief, both sightings files and its verdicts file
(`.spark/runs/<run>/verdicts.jsonl`). Leads it sends back go to their hunter once, then back to it. Run
`node scripts/sightings.mjs` on its verdicts file.

## 6. Finish

    node scripts/cortana.mjs finish <run>

Anything left behind is listed: clear it before you report, or report it at the top. Then keep the run in
the Library, Forge's private record of every hunt, which Boot Camp learns from:

    node ~/forge/bin/library.mjs keep <project> .spark/runs/<run>

A refusal (a line out of shape, something that looks like a secret) is fixed in the run's files, then kept.

## 7. Report to Craig

Short, ranked, plain words. Confirmed first, high severity first:
- each confirmed bug: one line on what goes wrong for a manager, the proof (the call and its control),
  and where in the code;
- still leads: one line each, and what would prove them;
- dead: how many, and two picked at random with their reason, for a second look (refuters drop real bugs
  too);
- the run: areas, commit, calls made, writes used.

Then ask Craig, as one question, which confirmed bugs to file. File only what he picks, as `bug` issues
with the proof in the body, and note each in the Library:

    node ~/forge/bin/library.mjs file <project> <run> <find id> <issue address>

The hunters and the Arbiter never post, commit or push.

## A miss

When a real bug turns up that a hunt should have found (in an area it hunted, or a lens's kind), keep it,
with the hunter whose kind it is and why it counts:

    node ~/forge/bin/library.mjs miss <project> <issue address> <kat|linda|…> "<the run that should have seen it>"
