# Tests

Every Vitest and Playwright test sits here (the hook checks are in `.claude/hooks/tests/`), under
one of seven roots: at the path of the code it tests, or at the root for a test that spans many
files (`tests/src/flow.test.ts`). The Convex tests that play the whole product through are under
`tests/convex/endToEnd/`: `miniBetaGameweek.test.ts`, from a league made to a gameweek's scores
stored, `matchPageReplay.test.ts`, a replayed match on its page from the team sheets to full
time, `seasonChain.test.ts`, two gameweeks from the draft's end to a waiver claim's points,
`clockChange.test.ts`, that chain carried on across the clocks going back on 25 Oct 2026, and
`testSeason.test.ts`, test mode's season on staging: a league drafted, played gameweek by gameweek
from last season's, reset and drafted again.

The season simulations, `tests/convex/simulation/*.sim.ts`, are not test files: no project of
`vitest.config.ts` runs them, and `npm run simulate` does (`vitest.simulate.config.ts`), every night
in `.github/workflows/season.yml`. In `draftedSeason.sim.ts` two leagues of bots, one classic, draft
and play 38 gameweeks in test mode, every score checked by the score checker (#3077). In
`season.sim.ts` six leagues of 80 teams play a seeded season of 39 gameweeks,
held to Convex's limits, in about an hour (the timings in `vitest.simulate.config.ts`, 14 Nov
2026). Each prints its seed, and `SIM_SEED=<seed> npm run simulate -- <file>` plays one again.
Its world is `tests/support/convex/seasonSimulation.harness.ts`, which `seasonWorld.test.ts` beside
it checks on every pull request.

**Contents:** [The seven roots](#the-seven-roots) ·
[What `tests/support/` holds](#what-testssupport-holds) · [Never cut a test](#never-cut-a-test) ·
[The scoring proof](#the-scoring-proof) · [Citing the spec](#citing-the-spec)

`tests/convex/generatedApi.test.ts` fails when `convex/_generated/api.d.ts` leaves out a module
Convex deploys, or lists one it doesn't: after adding, moving or deleting a file in `convex/`, run
`npx convex codegen` with a deployment selected.

**Contents:** [The seven roots](#the-seven-roots) ·
[What `tests/support/` holds](#what-testssupport-holds) · [Never cut a test](#never-cut-a-test) ·
[The scoring proof](#the-scoring-proof) · [Citing the spec](#citing-the-spec)

## The seven roots

| Root | What it tests | Runs with | An example |
| --- | --- | --- | --- |
| `tests/convex/` | `convex/`, in Convex's own runtime (convex-test) | Vitest, the `convex` project: `*.test.ts` | `tests/convex/scoring/scoring.test.ts` |
| `tests/src/` | `src/`, the screens, in jsdom | Vitest, the `app` project: `*.test.ts`, `*.test.tsx` | `tests/src/table/table.test.tsx` |
| `tests/scripts/` | `scripts/`, in Node | Vitest, the `scripts` project: `*.test.mjs` | `tests/scripts/port.test.mjs` |
| `tests/smoke/` | the app loaded in a real browser, no Convex | Playwright (`npm run smoke`, `playwright.config.ts`) | `tests/smoke/smoke.spec.ts` |
| `tests/clicker/` | every built screen pressed at random from a seed on preview data, no Convex, the smoke checks after each step; `&chaos=slow` or `fail` makes the preview's saves slow or fail (`src/shared/preview.ts`) | Playwright (`npm run clicker`, `playwright.clicker.config.ts`), by hand: it prints its seed, `CLICKER_SEED=<seed>` replays it and `CLICKER_STEPS` sets each screen's steps | `tests/clicker/clicker.spec.ts` |
| `tests/e2e/` | the app on a throwaway Convex server with the fake world and the seed, signed in to for real through the fake world's inbox | Playwright (`npm run e2e`, `playwright.e2e.config.ts`; `scripts/e2e.mjs` starts it inside `scripts/throwaway-convex.mjs`), by hand until CI runs it (#3858). Beside it, `npm run live-reads` (`scripts/live-minute-reads.mjs`, inside `scripts/throwaway-convex.mjs` too, so only ever on a throwaway server) drafts bot leagues and measures the documents and bytes one live minute's league scoring reads, and what that comes to in a month | `tests/e2e/signIn.e2e.spec.ts` |
| `tests/live/` | the live site after each release, signed in to for real (ARCHITECTURE.md, The after-release check) | Playwright (`npx playwright test -c playwright.live.config.ts`), run only by `.github/workflows/release-check.yml`; it skips without its two secrets. The test account's sign-in beside it runs only by hand, `npm run test-account` (`playwright.testAccount.config.ts`) | `tests/live/signIn.live.spec.ts` |

`npm test` runs the three Vitest projects (`vitest.config.ts` holds their include patterns); a
file that matches none of them never runs. `npm run verify` runs them with the install check, the
type check, the lint step, the recorded-payload check, the tests-kept check, the spec-ID check, the
contents-list check and the hook checks; CI also runs `npm run build`, `npm run smoke` and actionlint on the workflows.

## What `tests/support/` holds

Nothing in it is a test. Each kind of file:

- **`*.setup.ts`**, the setup files `vitest.config.ts` names. `test.setup.ts` puts the real timers
  back after every test. `console.setup.ts` (convex and app) fails a test that logs with
  `console.error` without calling `silenceConsoleError()`. `app.setup.ts` (app) unmounts whatever a
  test rendered, then puts the address back to `/` (unmount first, so the app never sees the reset),
  and stubs `window.scrollTo` and `Element.prototype.scrollIntoView`, which jsdom lacks and the
  app calls. `convex.setup.ts` (convex) turns the timed feed, waiver and trade jobs on, as on the
  live site (#1997); a test of them off stubs `TIMED_JOBS_ON` empty.
  Every project also puts back stubbed globals, stubbed envs and spies before each test, and the
  app project resets every `vi.fn()` fake too (`mockReset`), so no test file resets them by hand.
- **`*.harness.ts`** (and `.tsx`), one feature's shared setup: `convex/` for the Convex tests
  (`test.harness.ts` is their common base: a fresh Convex, a faked fetch, a refused read, and
  `footballRows.harness.ts` holds the clubs, players and whole match records they insert), `src/`
  for the screens' (`shell.harness.tsx` opens the app at an address with its actions faked), and
  `scripts/` for the scripts' (`liveSetup.harness.mjs` fakes Convex, Vercel and Resend for the
  live-setup command, and `gitRepo.harness.mjs` is a scratch git repo with an origin/main for the
  checks that compare with it, built on `scratchDir.mjs`, a temp folder removed when its test ends).
- **Plain helpers**, shared by more than one feature's tests, so with no feature's harness name:
  in `src/`, `columnHeads.ts` (a data table's column heads, read by name and by eye),
  `describedBy.ts` (what a screen reader hears after a box's name), `colorTokens.ts` (styles.css's
  colour tokens as written), `styledColour.ts` (a colour as jsdom hands it back) and
  `serverStore.ts` (a fake server's value a test changes under an open screen);
  `specExamples.ts`, a spec file's example table read as rows; `seededDraw.ts`, the seeded random
  source the tests on random inputs run on, so a failure names the seed that runs it again; `ruleRuns.ts`,
  how many random inputs the rule tests (`*.rules.test.ts`, fast-check) try, short on every pull
  request and long in `npm run test:rules-long` (every night, #2139,
  with a time limit that grows with the run, #2257), and a failure's seed to replay; `smoke/errorsTest.ts`, the smoke
  suite's own `test`, failing on any console or page error it didn't expect; and
  `scripts/repoRoot.mjs`, the repository's root for the script tests.
- **`importLines.ts`**, how the import checks (`tests/convex/importCycles.test.ts`,
  `tests/src/featureImports.test.ts`) read an import line.
- **`smoke/builtScreens.ts`**, the screens the smoke run opens on the phone, which
  `tests/src/smokeScreens.test.ts` checks against every route the router has.
- **`recorded/*.json`**, feed payloads, recorded once and cut down. A **`*.payloads.ts`** beside them
  loads and types each set, and says when it was recorded and how it was cut, or that it was made
  from other recordings in Sportmonks' shape. The `fpl-*` and `pl-*` files are from the feeds the
  site read before Sportmonks (#3459); most have no reader now, kept as the folder is add-only.
- **`convex/featureImports.breaches.ts`**, the imports past ARCHITECTURE.md's rules 4 and 5 that
  `tests/src/featureImports.test.ts` found on main, on lists that only shrink.
- **`convex/scoring.example.ts`**, a scoring set for the tests only, never one anyone plays; the
  first real set is in `convex/scoring/firstScoring.ts`.
- **`golden/`**, the expected output a test compares with (`toMatchFileSnapshot`):
  `gameweek6.scores.json` (a whole gameweek's scoring), `hull-everton.scores.json` (one match's
  scoring), `ipswich-forest.commentary.txt` (Ipswich v Forest's written commentary,
  `tests/convex/football/matches/commentary.test.ts`), `round-robin.txt` (the round-robin fixture draws)
  and `schema.json` (the saved tables).
- **`functionInputs.json`**, each public function's and each internal mutation's and action's
  arguments, kept in step with the code by `tests/scripts/function-inputs.test.mjs` (`-u` rewrites
  it). Not add-only, but `scripts/function-inputs.mjs`, which that test runs, fails when a branch
  drops a function main's copy holds or changes its inputs so a call queued against main may not
  fit, unless a commit carries `Inputs-changed: <function>: <how queued calls survive>` (#2172).
  A public function changed so needs `SITE_VERSION` (`convex/shared/siteVersion.ts`) raised too, so
  a page still open says a new version is out (#2205).

`recorded/` and `golden/` are add-only: `scripts/recorded-add-only.mjs`, run by `npm run verify`,
fails on a changed or deleted file unless a commit on the branch carries the trailer
`Re-record: <file>: <why>`. A trailer goes in the commit message's last paragraph, with any other
trailers such as Co-Authored-By and no blank line between: git reads none above a blank line.

## Never cut a test

`scripts/tests-kept.mjs`, run by `npm run verify`, fails when the branch, committed or not, holds
fewer of some test than origin/main did. It reads every `test()` and `it()` in a `*.test.*` or
`*.spec.*` file here from the source, named by the `describe()` titles around it and its own title,
across the whole tree: a test moved to another file, or a renamed file, passes; a renamed test, one
moved to another `describe()`, or a deleted one fails, until a commit on the branch carries the
trailer `Test-removed: <the test's name, as the check prints it, or the file it was in>: <why>`,
placed as `Re-record:` is above.
It checks names only: a test whose body is emptied, or a row cut from a `test.each()` table, still
passes.

## The scoring proof

A change near scoring proves nothing moved with three tests, green before and after. The
whole-gameweek golden, the one it owes first: recorded gameweek 6 played by a league of four to the
lock in `tests/convex/endToEnd/gameweekGolden.test.ts`, every fielded player's points and every
head-to-head result matched against `golden/gameweek6.sportmonks-scores.json`. The whole-match golden: every
recorded line of Hull v Everton, in every area, scored in
`tests/convex/scoring/scoring.test.ts` and matched against `golden/hull-everton.sportmonks-scores.json`. The
gameweek: `tests/convex/endToEnd/miniBetaGameweek.test.ts`, gameweek 6's team points checked
against points worked out man by man. How, and the other proofs a refactor owes:
`docs/REFACTORING.md`, *Proving nothing changed*.

The score checker is a second scorer, written from `spec/` with none of `convex/`'s code
(`scripts/score-checker/`). `tests/scripts/score-checker/` runs it beside the site's over random leagues
and plants mistakes for it to catch, so a scoring rule that changes on purpose changes in both, the spec
first. `node scripts/score-checker.mjs` checks every final gameweek on a deployment with it (staging's,
or the live site's with `--prod`), and names each team whose saved score is wrong, man by man.

## Citing the spec

An answer in `spec/NN-*.md` may end with an ID such as `S07.2` (#454). Every new answer gets one,
and every new check names the answer it tests (Craig, 6 Nov 2026); older answers get theirs when
next reworded. A test that asserts that answer cites it by writing the ID beside it, as a comment
or in the test's name. `scripts/spec-ids.mjs`, run by `npm run verify`, fails on an ID given twice,
a citation to an ID no answer has, a new or reworded answer with no ID, and an ID origin/main has
that the branch drops (mark it withdrawn instead). It lists, never fails on, the answers no test
cites, the tests citing an answer the branch changes, for a second look, and new test files citing
no answer. On a pull request, `scripts/spec-ids-open.mjs` also fails when another open one gives the
same ID to a different answer, and says the next free ID. Where an answer has an
example table, `tests/support/specExamples.ts` reads its rows for a test to run
(`tests/convex/stats/matchStats.examples.test.ts`).
