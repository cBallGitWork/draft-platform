# The design flow

How a page gets designed in any Forge project: from what the page is for, to a picture Craig picked, to a
built page checked against it. `/pitch` (`SKILL.md`) runs it. This file says why each stage is there.

**Status: written on 1 January 2027 from four outside reviews, and not yet run from end to end.** Parts
came from Flol's working process. What nobody has tested is listed in [What is unproven](#6-what-is-unproven),
and each such part is marked *(unproven)* where it appears. Take a stage out when a round shows it adds nothing.

## Contents

1. [Two paths](#1-two-paths)
2. [The seven stages](#2-the-seven-stages)
3. [Craig's words](#3-craigs-words)
4. [Usage](#4-usage)
5. [Who does what](#5-who-does-what)
6. [What is unproven](#6-what-is-unproven)
7. [Where the reviews disagreed](#7-where-the-reviews-disagreed)
8. [Forge issue 104](#8-forge-issue-104)
9. [Not built yet](#9-not-built-yet)

## 1. Two paths

A long method gets skipped. The sceptic's review judged that about six steps of a nineteen-step plan would
be done every time. So there is a short path for every page, and the rest is kept for a big page or a new look.

**The everyday path**, for a page inside a look Craig has already picked:

1. The page sheet, agreed with Craig.
2. Two unlike ideas for the page, in a sentence each.
3. One designer draws both, phone and PC.
4. The checks in `fit-to-show.md`.
5. Craig picks one.
6. The built page is checked against the picked picture.

**The full pitch**, for a big page or a new look: all seven stages below. A big page is one that should carry
a feeling, or that Craig has already turned down once. A new look is any round where the look itself is open.

| Stage | Every page | A big page or a new look |
|---|---|---|
| 1 Page sheet | yes | yes |
| 2 Taste check | no | yes |
| 3 Direction cards | two ideas, checked by the lead | a card per designer, checked by the creative director |
| 4 Key frames | one designer, two options | fresh designers, the refiner, the rule-keeper and the outsider |
| 5 Cull | the fit-to-show checks | the checks, the director, then the blind panel |
| 6 Craig picks | picks one | picks one whole, borrows, one merge, one round of riffs |
| 7 Prove and build | the build check | three unlike pages, then the system, then the build check |

## 2. The seven stages

Each stage has who does it, what goes in, what comes out and when to stop.

### 1. Page sheet

- **Who:** the lead writes it; Craig agrees it.
- **In:** the spec, playtest findings, and Craig's own words from the decisions page.
- **Out:** one page from `page-sheet.md`: the moments the page serves, the question it answers in three
  seconds, a ranked list of five things at most, what leads and how big, every state, which size leads (phone
  or PC), and today's page named as a skeleton under "Must not be".
- **Stop:** no drawing until Craig has agreed the ranked list. One revision. If the list can't be ranked from
  what is known, that is the question to ask him.

Why: without it a designer fills the gap with the page that already exists, and a reviewer can only say
whether a rule was broken. The ranked list is a quicker and firmer decision for Craig than judging a drawing.

### 2. Taste check

- **Who:** the lead gathers; Craig reacts.
- **In:** real reference pictures in four or five groups. Real products, never drawings of ours.
- **Out:** what he liked and didn't, with reasons, played back in five lines; two to four territories he
  wants to see.
- **Stop:** one sitting. Claude never picks a look unasked: if no territory comes out of it, ask for two or
  three pictures of things he loves before drawing anything.

### 3. Direction cards

- **Who:** one planner (the lead) writes every card in one go; the creative director checks them; Craig sees them.
- **In:** the page sheet and the territories.
- **Out:** a card per designer from `direction-card.md`: a territory and a one-sentence idea of what the page
  is. Colours and type are the designer's to choose inside it.
- **Stop:** the director can't mistake any card for another. One rewrite. Craig sees the cards in chat, a
  few lines each, and can strike or swap one. Nothing is drawn before his yes.

Why one planner: designers who each choose a direction cluster. Why an idea and not a palette: four paint
jobs on one skeleton is the failure this flow exists to stop.

### 4. Key frames

- **Who:** each fresh designer alone (`pitch-designer`); one refiner (`pitch-refiner`); one rule-keeper
  (`pitch-rule-keeper`); one outsider (`pitch-outsider`).
- **In:** `designer-brief.md`, filled in: the page sheet, one card, its few pictures, the sample data. The
  outsider gets the sheet's facts and the sample data, and no card or pictures.
- **Out:** one key moment, phone and PC, full colour, real content; a small picture at a tenth of the size;
  the designer's own measurements and its three weakest points.
- **Stop:** one drawing pass and two self-check rounds. No third.

Designers work in an empty folder outside the project, with no project rules or memory loaded, at high
effort, and are never forks: a fork has seen the whole conversation. This is what "fresh" has to mean. A
helper agent started the ordinary way is handed the project's rules and memory, and arrives knowing the old look.

A full round has four kinds of designer, and the panel is never told which drew which.

| Kind | Handed today's page | Handed the look file | "Must not be" applies | Handed Craig's ranked list and taste | What it shows |
|---|---|---|---|---|---|
| Fresh | no | no | yes | yes | what is possible with nothing fixed |
| Refiner | yes, with its source | yes | no | yes | today's page at its best: the one to beat |
| Rule-keeper | no | yes | yes, on layout | yes | whether the look is what holds the work back |
| Outsider | no | no | yes | no, the sheet's facts only | whether Craig's preferences are what hold the work back |

The refiner gets both the page and the look file. With the page alone it would drift into a new look, and
then it is no longer today's page made better. It fixes what playtests and the page sheet found wrong.

The rule-keeper draws a new idea inside the look as it stands (Craig, 1 Jan 2027: "what about one designer
has the rules?"). How to read it *(unproven)*: if its page ranks with the fresh ones, the rules were not
the problem and the layouts were, so the look can stay. If it comes out flat, the rules themselves are
holding the work back. One page is thin evidence either way, so say which rules it reports as costing most.

The outsider draws without Craig's preferences (Craig, 1 Jan 2027: "but also, im open to other designs",
and "so a desinger (another one) should acgively ignore my "preferences" as i might be wrong, im not a
designer after all"). It is handed the page sheet's facts only: the moments, the three-second questions,
every state, which size leads and the "Must not be" sentence. It is not handed the ranked list, what leads,
his brief or taste (his likes and dislikes, his pictures, his taste-check reactions, a direction card),
the look file or today's page. It decides what is on the page and what leads, and is told to set aside
what it might guess he likes. It must still serve the moments and answer the three-second questions, and
is binned on those like any page. It is not binned for leaving something off the ranked list.

It is never shown his preferences, before or after: there is one drawing pass. It reports its own ranked
list, its lead and what it left off, and the lead sets that beside the page sheet and writes down which of
his preferences it broke, with the outsider's reason for each.

How to read it *(unproven)*: if its page ranks with or above the others, his preferences may be holding
the work back, and he is shown that plainly, with the picture and the list of what it broke. If it ranks
flat, his preferences stand. He still picks. The reviewers hold his ranked list, so the outsider starts a
little behind with them; one page is thin evidence here too.

### 5. Cull

- **Who:** the creative director (`pitch-director`), then a small blind panel (`pitch-reviewer`, then `pitch-sceptic`).
- **In:** every key frame, lettered, with today's page in the set.
- **Out:** two to four pages fit to show, ranked, each with its three weakest things.
- **Stop:** a page that fails a test in `fit-to-show.md` is out. Fewer than two new pages left: back to
  stage 3 once, then tell Craig plainly that the round fell short.

The director can bin work, the whole round included. The panel ranks and never marks pass or fail, runs on a
different model from the designers, and is kept blind by the steps in `panel-rules.md`. What stands out on a
page is measured from the page, never asked of a model: a model reads small grey type as easily as a giant
number, so its answer to "what did you notice first?" is worth little.

Playtesters may be given pictures only for tasks whose right answer was written down first (`panel-rules.md`).

### 6. Craig picks

- **Who:** Craig; then one designer.
- **In:** the pages that are fit to show, side by side at both sizes, each with its one-sentence idea and its main cost.
- **Out:** one page picked whole. For a big page: up to two borrowed parts, one merged page, one round of riffs.
- **Stop:** a borrowed part replaces something and never adds. One designer merges. The merged page must
  beat the unmerged winner on the same checks, or the unmerged winner stands. If he picks none, he names the
  closest and what is wrong, and stages 3 to 5 run once more. A second "none" means the page sheet is wrong.

### 7. Prove and build

- **Who:** the designer who owns the pick; the lead; the builders.
- **In:** the picked page.
- **Out, for a new look:** the look drawn on three unlike pages (a busy live page, a long table, a home
  page), each with its own sheet. Only then is the system written: the tokens and the shared parts, from all
  three pages, in `look-file.md`'s shape.
- **Out, always:** hand-off notes, and a check of the built page against the picked picture, side by side and measured.
- **Stop:** approval of a new look is Craig's yes to all three pages together, never to one. A look that
  needs a new rule for every part of the table page is not a system yet: fix the look, not the table.

Why three pages: a system written from one page is a copy of that page. Flol's look won every vote on one
page and the built site was called "a sea of blue and white" eleven days later.

## 3. Craig's words

One decisions page per project (`decisions-page.md`), kept by Claude and read by Claude at the start of
every round. Craig is never asked to read it.

- **One line per decision:** his exact words, the date, the picture he was looking at, what it covers, and
  whether it stands or what replaced it.
- **A remark covers only the page he was looking at.** It becomes wider when he says it again about a
  different kind of page, or says so.
- **Never ask him to recall a rule. Show two pictures.** One with the thing and one without. He points.
- **When today's reaction clashes with an old one,** show both pictures and both lines, and go with today's.
- **Play back what was heard, every round,** in five lines. He corrects it in chat. Then it goes on the page.
- **Take reactions, not instructions.** What he likes, dislikes and finds off, pinned to a spot. Turning that
  into a fix is the designer's job.
- **Every reaction gets an owner and a next round,** or is marked dropped with a reason.
- **Playtest findings go on the same page, marked as theirs.** They never outrank his own words.

## 4. Usage

A pitch is many agents. It runs on the Claude plan and nothing else.

- **No pay-per-use API key, ever.** Before a round the lead checks none is set, with a command that prints a
  count and never a value: `env | grep -c '^ANTHROPIC_API_KEY='` should print 0.
- **Nothing starts without Craig's yes.** Each stage that starts agents waits for it.
- **Designers run in two waves.** The first wave, then a look at what is left of the allowance, then the
  rest. Write both figures in the round's notes, so the next round has a real number.
- **Scripts before agents.** The lint and the measurements cost nothing.
- **A round that hits the plan limit pauses the build pipelines too.** They sign in with the same plan. Run
  a round when the build queue is quiet.
- Nobody has measured what a round uses. The first one should.

## 5. Who does what

| Agent | Model | Effort | Sees the project's rules | Job |
|---|---|---|---|---|
| `pitch-designer` | opus | high | no | draws one page to one card |
| `pitch-refiner` | opus | high | no | improves today's page; the one to beat |
| `pitch-rule-keeper` | opus | high | no | a new layout inside today's look; tests the look |
| `pitch-outsider` | opus | high | no | a page from the sheet's facts alone; tests Craig's preferences |
| `pitch-director` | opus | high | no | checks the cards apart; culls; can bin |
| `pitch-reviewer` | sonnet | high | no | one blind lens; ranks; three weakest things |
| `pitch-sceptic` | sonnet | high | no | knocks findings down; says why the leader loses |

The panel is on a different model from the designers so their blind spots differ (a test in Forge holds
this). Effort is set in each file because an agent otherwise takes whatever the session happens to be on.
High and no higher: Anthropic's own figures put most of the gain at high, measured on code and office work.

## 6. What is unproven

- **The pitch itself.** No project has run these seven stages in order.
- **Blind panels predicting Craig's pick.** Flol's panel put one look first, he picked it, and later
  disliked the built site. Each round writes the panel's order beside his pick, so after a few rounds it is
  known whether the panel helps. If it doesn't, cut it to the checks and the sceptic.
- **The rule-keeper's reading.** That one page drawn inside today's look can show whether the look is the problem.
- **The outsider's reading.** That one page drawn without Craig's preferences can show whether they are the problem.
- **The creative director.** One agent holding a standard is a studio habit; whether a Claude agent can is untested.
- **Isolation.** The agent files leave out the project's rules. Whether that also leaves out the memory
  index has not been checked, so the first designer of each round lists what it was given (`SKILL.md`, stage 4).
- **High effort giving better drawings.** The figures are for code.
- **A different model reading a picture better or worse.** No source measures it.
- **The wall** (every approved page as a small picture, checked for sameness and drift). Proposed, never tried.
- **Playtesters on pictures.** Proposed, never tried.

## 7. Where the reviews disagreed

| Question | Settled as | Why |
|---|---|---|
| A panel in round one? The sceptic said no, the director said three reviewers | A small panel, for a big page only, that ranks and cannot bin | Craig picks anyway; the panel's record is kept so it can be dropped |
| A refiner? The sceptic said cut it | Kept, exempt from "Must not be", and the one to beat | If nothing beats today's page made better, that should be said |
| Ringers and planted faults? | Today's page is in the set; one planted-fault copy on a big round | Tests the reviewers cheaply; more controls test nothing new |
| How many designers? Three to five | Three fresh, the refiner, the rule-keeper and the outsider; a fourth fresh one only when the taste check gave four territories | Craig should see two to four pages |
| Every moment drawn by every designer? | One key moment each; the rest only for the pick | Forty drawings before one idea is judged |
| Colours on the direction card? | No: a territory and an idea | The turned-down drawings differed in paint and column order |
| Render checks before the cull? | Only "it renders". Contrast and tap sizes on the pick | Checking work about to be binned is waste |
| Riffs: three or five? | One round, three at most | Five riffs on a mix are five shades of one thing |

## 8. Forge issue 104

[Forge issue 104, bringing Flol's design foundations into Forge](https://github.com/cBallGitWork/forge/issues/104), asks for four things.

- **Covered: the design lint, with its levels in `.studio/design.json`.** `scripts/design-lint.mjs` is
  Flol's, unchanged but for its path. Its keys are unchanged too, so a settings file written for it still works
  (`settings.example.json`).
- **Covered in part: a blank look file.** `look-file.md` is a blank one, in a new shape: Craig's words and
  Claude's values in separate lists, and no Never list to begin with. Flol's own file is not brought over.
- **Left: the theme split into layers** (`core`, `game`, `league`). That is code shape, and wants its own issue.
- **Left: Flol's foundations page,** which Flol has to bring up to date first.

## 9. Not built yet

The flow names three scripts that are not in the kit. Until they are, the lead does the job by hand and
says so in the round's notes.

- **A blinding script:** letters and shuffles the pictures, a different order per reviewer, the key kept
  where no reviewer is given it. By hand: `panel-rules.md`, "For the caller".
- **A measuring script:** from a rendered page, the biggest text by size, the lead against the body text,
  sideways scroll, fonts that failed, clipped text, and a block outline to compare pages. By hand: each
  designer reports sizes from its own page, and the director checks them against the source.
- **A build check script:** the picked picture against the built page, measured.
