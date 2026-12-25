---
paths:
  - "src/**"
  - "tests/src/**"
  - "index.html"
  - "docs/design/**"
---

# Screens

Read `docs/design/plate.md` before drawing anything: it is the look, and every value the built
screens use is a token in `src/styles.css`; a screen needing a plate.md value with no token yet
(the pitch, fixture difficulty) adds it there. Use the tokens (`bg-plate`, `text-figure`,
`text-data`); a hex value or a stock Tailwind utility in a component is a finding, and the lint step
fails an arbitrary colour or px value (`bg-[#…]`, `w-[13px]`: `eslint.config.js`). Tailwind's own
palette, radii, shadows and type scale are switched off there, so a stock utility
(`bg-slate-900`, `rounded-lg`) draws nothing.

After any change a manager can see, run the `ui-verifier` agent: it shoots 1440 (390 only when Craig asks for the phone) and looks.

A read that takes the minute (`useMinute()`) has new arguments each minute, and Convex answers
`undefined` until the next answer lands: hold the last one with `useLastLoaded`
(`src/shared/useLastLoaded.ts`, as `MatchupPage.tsx` does), or the screen blanks to Loading and
loses what was typed. A query that no longer reads `now` drops the argument.

## Approved pictures

A screen's approved picture binds its layout (`CLAUDE.md`, Decided; the index is
`docs/design/approved/README.md`). A look call the picture doesn't settle stops for Craig.

- Before changing a screen, open its folder in `docs/design/approved/`: read its README, then open
  `1440.png` with the Read tool, and `390.png` where the folder has one. Build to their columns,
  column order, row heights and what sits where; plate.md and `src/styles.css` give the values.
- Desktop first (Craig, 1 Nov 2026: "focus on desktop for now, mobile can wait"): a picture is
  drawn at 1440, and at 390 only when Craig asks for the phone. Without a 390 picture the phone
  still must not break: no sideways scroll, nothing clipped, every tap the tap size.
- No folder for the screen: a fix keeps its layout as it is. A new layout waits for an approved
  picture, drawn by Claude through `/design` (`.claude/skills/design/SKILL.md`) and approved by
  Craig. Pictures are drawn and approved only in a session Craig is watching.
- The pull request pastes ui-verifier's Approved vs built block, signed; `gh pr create` is refused
  without it on a branch that changes a file the screen's route renders (`.claude/hooks/pr_body.py`).
  A difference listed doesn't hold the merge, and the `look-approved` check lists it
  (`.claude/hooks/approval_gate.py`), but none is left for the reskin: one Craig hasn't asked for is
  fixed in the pull request or filed as its own issue before it merges (Craig, 25 Dec 2026: "what I
  want is for the pages to all be built like we designed").
- The README's interaction notes say what can be tapped and what happens. A control they don't
  name is a question for Craig, never an invented drop-down or button.
- Data not held yet shows as its placeholder, in its real place and size (plate.md, Marks), never
  dropped and never a made-up figure (Craig, 1 Nov 2026: "placeholders, always placeholders").
- `docs/design/references/` (FM, CM) is background, never the product: each screen starts from
  how its FM equivalent is organised (FM first), never from FM's look.
- Football Manager is the reference for organisation (what sits where, panels, density, how pages
  link), never its colours or a copy of its screens (Craig, 1 Nov 2026: "dont obviously rip off FM
  but they do things right").

Where tests go, and what `tests/support/` holds (harnesses, setup files, goldens):
`tests/README.md`.

## Never

From `docs/design/plate.md` (its "Never" list, copied here so it loads with the screen files;
change both together). The tells that make a screen look AI-made:

1. Rows of stat tiles, a card for every section, small tracked uppercase labels over big numbers.
2. Pills and tinted badges; a chip, where one is needed, is square and solid.
3. Indigo or slate grounds with lavender-grey text and a neon accent; gradient buttons.
4. `·` strings, floating rows, ★ typed as text, the same 16px gutter around everything.
5. Telling a manager what he already knows: the basics any fantasy manager knows (live points can change, every team meets every other), what a screen is for, or what a control does when its label says it. A state is a word or a mark ("Live", "Provisional"), never a sentence (Craig, 31 Oct 2026: "you treat users like a 2 year old"). Our own mechanics are another matter: a role's description, what it changes in scoring, what stars mean are wanted. "When I say don't explain the game, I mean the absolute basic things like 'this is a league, round robin'; explaining game mechanics is highly encouraged" (Craig, 31 Oct 2026).
