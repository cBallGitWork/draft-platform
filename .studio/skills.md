# Project facts for Forge's shared skills

The skills in `.claude/skills/` named in `.studio/kit.json` are Forge's kit files (`/grill` and the
rest); this file holds what differs in draft-platform. Change a kit skill in Forge
(`cBallGitWork/forge`), never here. `design` stays this repo's own.

## Grill
- Spec: `SPEC.md` (index), one file per feature in `spec/NN-name.md`; both hold only Craig's answers.
- Glossary: `SPEC.md`, Glossary.
- Decisions log: none; the spec is the record. Wants list: `docs/to-grill.md`.
- Facts to look up, never ask: FPL's rules (fixed, so constants), what epl-draft's `packages/core`
  already does, what `CLAUDE.md` or `SPEC.md` settles. `docs/research/` is background only.
- Model to follow: none. FPL is never the rulebook; the league's rules are data. Screens
  start from how Football Manager organises its equivalent, never its look.
- Words on a screen in a recommendation are checked against `docs/design/plate.md`'s *Never* list first.
- In `SPEC.md` a feature's status lives only in the Features table; its detail is its own `spec/` file.
- Issue label: `lane:auto` on each issue the grill cuts, so the lead builds it; `lane:craig` on one
  that waits for Craig. A ticket names its stories (each pointing at its `spec/NN-*.md` line), its
  seam, its done check, what blocks it, what it reuses and the folder its code goes in
  (`ARCHITECTURE.md`, Where code lives). One past ~400 changed lines of non-test code is cut.

## Deepen
- Architecture map: `ARCHITECTURE.md` (Where code lives).
- Kept as data, never a constant: the league's rules, each competition's real-world rules.

## Refactor
- Never a refactor here: scoring, the draft and saved league data. A fix there that changes a
  function's arguments or result is reported, never made (`docs/REFACTORING.md`, What is never a
  refactor). Code copied from epl-draft stays copied.
- On the weekly drift pass the branch's own diff is empty: its range is the one `docs/REFACTORING.md`'s
  *Record* gives. A change that touches scoring replays the recorded match (*Proving nothing changed*).
- Words: the glossary's (`SPEC.md`): a *team*, not a *player*, for a manager's side.
- pr-reviewer already checks what is written twice, dead code, a new file's home and league rules as
  constants; the checklist covers the rest.

## Retro
- Checks live in: `.claude/hooks/` (tests in `.claude/hooks/tests/`), `tests/`, the lint rules in
  `eslint.config.js`. Craig's standing answers go in `.claude/hooks/guard_ask.py`.
- Docs that count: `CLAUDE.md`, `SPEC.md`, `ARCHITECTURE.md`, `.claude/rules/`.

## Verify
**On Craig's Mac, run only the tests for what you changed, and leave the full gate to CI** (Craig, 24 Dec
2026: "im trying to take load off mac"). Several sessions running every test at once put the load at 40
to 60 on 10 cores, and tests timed out with nothing wrong in them. This is the whole gate there, and
what is left to CI is reported as "not run (CI runs it)":

1. `npm test -- <files> --maxWorkers=1`: the test files you changed, and those covering the code you
   changed. One heavy command at a time. Typecheck and lint run when a turn ends (`quickCheck`,
   `.studio/project.json`).
2. Push, and report what CI says: nothing merges until its full run passes.

A build on GitHub runs its own check (`build.check`, `.studio/project.json`). Anywhere else:

1. `npm run verify`: the install check, every test, typecheck, lint, unused exports, recorded payloads
   add-only, tests kept, spec IDs, contents lists, the studio kit and its deny list, the hook checks. CI runs
   the same steps as jobs side by side, and the build, smoke and actionlint too; a pull request that changes
   only docs or the agents' prompt workflows skips the unit tests, build and smoke (`NOT_CODE` in
   `.github/workflows/verify.yml`).
- A first line `node_modules is behind package-lock.json` means no test ran: report "install stale (run
  npm ci)", never a code failure.
- Never bare `npx vitest`: `npm test` has a deadline (`scripts/with-deadline.mjs`), so a test that loops for
  ever fails. A full run can outlast the Bash tool's default timeout: give it a longer one, or run it in
  the background.

## Handover
- Where: the session's memory folder, as `handover-<YYYY-MM-DD>-<topic>.md`, with one line for it at
  the top of the handovers in `MEMORY.md`.

## Spark
- Spec: `SPEC.md` (index), one file per feature in `spec/NN-name.md`; an answer's ID is `S07.2`.
- Server code: `convex/<area>/`, one folder per area. The areas and their spec files:
  leagues and joining (`convex/leagues`, `convex/joining`; spec 01, 13), sign-in (`convex/signIn`; 02),
  league rules (`convex/rules`; 03), the draft (`convex/draft`; 04), tactics and lineups
  (`convex/lineup`; 05, 17), positions (`convex/positions`; 06), scoring (`convex/scoring`,
  `convex/gameweekScorer`, `convex/stats`; 07, 14, 24), waivers and trades (`convex/waivers`,
  `convex/trades`; 08), season admin (`convex/admin`, `convex/gameweeks`; 09, 15), mail
  (`convex/mail`; 16), classic mode (22), the guide (`convex/guide`; 23).
- Who may do what: `convex/shared/leagueAccess.ts` (`powersIn`, `callerEmail`, `getLeague`).
- The run's server: the dev deployment, with the test-only functions on and no outside calls; its
  data is what the run makes, with no feeds, so a played gameweek can't be reached yet.
- The site: `scripts/qa-walk.mjs` walks the preview on made-up data; it can't sign a run's account in.
- **The draft's own hunters** (S20.30). When an area is the draft, these add to the skill's steps:
  - *Start the run* with 5 accounts: A goes to the commissioner part, a team each to the other three parts,
    and the fifth to Kat and Linda for reads.
  - *The brief* gives the run's 50 writes as 8 to each part and 18 to the Arbiter. Kat and Linda only read.
    Check first that the server holds players to pick.
  - *Hunt:* start four `draft-hunter`s beside Kat and Linda, one a part: last-second, no-show, commissioner,
    one-club. Each part's file is `.spark/runs/<run>/sightings-draft-<part>.jsonl`; inside it `hunter` is
    `kelly`, the checker's name for this lens.
  - *Judge:* the Arbiter gets all six sightings files.
