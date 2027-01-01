---
name: pitch
description: Design a page as a pitch. A page sheet agreed with Craig, real pictures he reacts to, unlike directions, designers who draw alone without the old page, a cull, his pick, then proof on unlike pages before a system is written. A short path for an everyday page, the full seven stages for a big page or a new look. Use when Craig asks for a page or a look to be designed, a pitch, or a design round. Named pitch so it does not clash with Claude Code's own /design command.
argument-hint: "[the page, and 'full' for a big page or a new look]"
---

# Pitch

Draws a page by looking for a good one, with options side by side and Craig picking. The method and its
reasons are in `flow.md`; read it once before a first round. **Not yet run from end to end**: keep notes on
what each stage added, and say in the report which stages you would cut.

**The name.** Claude Code ships a `/design` command for Claude Design. This skill is `/pitch` so the two
never answer to one name. A project with its own `design` skill should retire it or rename it.

**Only in a session Craig is watching,** and nothing that starts agents begins without his yes. No
pay-per-use API key, ever. A round that hits the plan limit also pauses the build pipelines (`flow.md`, Usage).

## The project's half

`.studio/design.json`, from `settings.example.json`: what the product is, the widths, the render command,
the sample data, where the sheets, references, approved pictures, decisions page and look file live, the
panel's people, and the lint's keys. If it is missing, write it with Craig before anything else.

## Which path

- **Everyday** (a page inside a look Craig has picked): stages 1, 3, 4, 5 and 6 in their short form, then
  the build check. One designer, two unlike options, no panel.
- **Full** (a page that should carry a feeling, one Craig has turned down, or any round where the look is
  open): all seven stages.

## Before a full round

1. Read the decisions page, all of it. If there is none, start one from `decisions-page.md` with Craig's
   words as the project's notes hold them, each with its date and the picture it was about.
2. Check no metered key is set: `env | grep -c '^ANTHROPIC_API_KEY='` prints 0. Never print a value.
3. Tell Craig in two lines what the round will start and in what order, and wait for his yes.

## 1. Page sheet

Fill in `page-sheet.md` from the spec, playtest findings and Craig's words. Send him the ranked list and
the "what leads" line as the question. **No drawing until he has agreed the ranked list.** One revision.

## 2. Taste check (full only)

Gather twenty or so real pictures in four or five groups and show them to him in one sitting. Take what he
likes, dislikes and finds off. Play it back in five lines, put his corrections on the decisions page, and
name two to four territories. Never choose a look for him. If nothing lands, ask for pictures of things he loves.

## 3. Direction cards

Write every card yourself, in one go, from `direction-card.md`. Full: start `pitch-director` with the cards
and the page sheet only, and rewrite once any two it could confuse. Everyday: two ideas, checked by you.
Show Craig the cards in chat, a few lines each. Draw nothing before his yes.

## 4. Key frames

For each designer make an empty folder outside the project, and put in it the page sheet, one card, its
pictures, the sample data and `fit-to-show.md`. Start each as a `pitch-designer` with `designer-brief.md`
filled in and nothing else. Never a fork, and never from a folder inside the project.

- **Leak check.** The brief asks each designer to list what it was given besides the brief. If the first
  one lists project rules or memory, stop the round and tell Craig: the drawings would not be fresh.
- **Two waves.** Start the first half, note what is left of the allowance, then start the rest.
- **The refiner** (full only) is a `pitch-refiner`, also given today's page, its source and the look file. The one to beat.
- **The rule-keeper** (full only) is a `pitch-rule-keeper`, given the look file and its own card, never today's page. It tests the look.
- **The outsider** (full only) is a `pitch-outsider`, given the outsider's copy of the sheet (`page-sheet.md`), the sample data
  and the tests: no ranked list, card, pictures or look file. It tests whether Craig's preferences are the problem.

## 5. Cull

1. Apply `fit-to-show.md`. The measured tests first; they cost nothing.
2. Full: start `pitch-director` with every page, lettered, and the page sheet, and which letters are the refiner's and the outsider's. It can bin any page, or all
   of them. Fewer than two new pages left: back to stage 3 once, then tell Craig the round fell short.
3. Full: the panel, under `panel-rules.md`. A `pitch-reviewer` per lens in the settings, side by side, then
   one `pitch-sceptic`. The panel ranks. It removes nothing.
4. Run `node scripts/design-lint.mjs` on what is left. It catches typed tells. It is not a judge of quality.

## 6. Craig picks

Show two to four pages side by side at both sizes, as pictures and not only links, each with its
one-sentence idea and its main cost. Include the refiner's, and say how the rule-keeper's and the outsider's ranked (`flow.md` says how to read each). He picks one whole.

Full: he may borrow two parts at most, and each replaces something. One designer merges. Run the same checks
on the merged page and the unmerged winner; if the merge does not win, the unmerged winner stands. Then one
round of riffs, three at most. Play back what you heard and add it to the decisions page, with the panel's
order beside his pick in the panel record.

## 7. Prove and build

Full, a new look: draw the pick's look on three unlike pages (the settings' `provePages`), each with its
own sheet. Craig's yes is to the three together. Only then write the look file from `look-file.md` and set
the lint's levels. Every round: save the picked picture and its source where approved pictures live, write
hand-off notes, and after the build set the built page beside the picture, measured, at both sizes.

## Report to Craig

Short. What he picked and his words; what was binned and why, a line each; what the panel got right and
wrong against his pick; what the round used; which stages earned their place.
