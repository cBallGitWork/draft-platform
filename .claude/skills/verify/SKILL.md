---
name: verify
description: Check a change before a commit or a pull request - on Craig's Mac only the test files the change touches, as CI runs the full gate (every test, typecheck, the lint step, the scripts' checks, the hook checks, the build, smoke, actionlint) on the pull request - and report the count. Use before any commit, before /refactor and pr-reviewer, and whenever Craig asks whether it passes. Adapted from epl-draft's verify (17 Oct 2026).
---

# Verify

**On Craig's Mac, run only the tests for what you changed, and leave the full gate to CI** (Craig,
24 Dec 2026: "im trying to take load off mac"; "Yes, do both"). Several sessions running every test
at once put the load at 40 to 60 on 10 cores, and tests timed out with nothing wrong in them.

- Run the test files you changed and those covering the code you changed: `npm test -- <files> --maxWorkers=1`.
- One heavy command at a time, never `npm run verify` or the whole suite.
- Typecheck and lint already run when a turn ends (`quickCheck`, `.studio/project.json`).
- Then push: nothing merges until CI's full run passes. Report what CI says, and what you left to it.

A build on GitHub isn't on the Mac: it runs its own check (`build.check`, `.studio/project.json`).

## The full gate

```bash
npm run verify   # install check, vitest run, tsc on convex/ and on the app, the lint step
                 # (eslint's hook rules, no arbitrary Tailwind values), then
                 # scripts/unused-exports.mjs (no export nothing reads, past its shrinking baseline),
                 # scripts/recorded-add-only.mjs (payloads, goldens add-only),
                 # scripts/tests-kept.mjs (no test origin/main has is cut),
                 # scripts/spec-ids.mjs (spec answer IDs and tests' citations),
                 # scripts/contents-lists.mjs (a doc over 100 lines opens with a contents list),
                 # scripts/studio-kit.mjs (the studio kit's copies match .studio/kit.json),
                 # .claude/hooks/test.sh
npm test -- <file>   # one test file
```

CI runs the same steps, as jobs side by side, on every pull request, which the `main` ruleset
requires, so a failure you didn't catch here stops the merge.

CI also runs `npm run build`, `npm run smoke` and actionlint on the workflows (with shellcheck, warnings and above). A pull request that changes only docs (docs/, spec/, .claude/, *.md) or the agents' prompt workflows skips the unit tests, build and smoke; any other change runs all three (`NOT_CODE` in `.github/workflows/verify.yml`). Smoke needs Google Chrome locally (the Smoke
tests row in [ARCHITECTURE.md](../../../ARCHITECTURE.md#libraries-claudes)).

**After a change to a screen, the router, `src/main.tsx`, `index.html` or the Vite config,**
leave `npm run build` and `npm run smoke` to CI, and report them as "not run (CI runs them)".

Never run bare `npx vitest`: `npm test` wraps vitest in `scripts/with-deadline.mjs`, which kills
the run at its deadline (`package.json`'s `test` script), so a test that loops forever fails
instead of hanging the session. On a 4-core cloud box vitest alone took
108-134s (27 Oct 2026, #467), about the Bash tool's default timeout, so give the tool call a
timeout over the deadline or run it in the background.

**Report the test count.** "3 passed" is a fact the next session can compare against;
"tests pass" is not. If the count fell, say which file lost tests before anything else.

**A gate you did not run did not pass.** If one is skipped (no network, no `node_modules`, no
Chrome for smoke, or left to CI), say so in those words.

**A stale install is not a code failure.** Verify first checks `node_modules` against
`package-lock.json`. If it prints `node_modules is behind package-lock.json: run npm ci`, no test ran:
report "install stale (run npm ci)" in place of the test counts, and never present it as a code
failure.

## Report

```
test       <n> passed / FAILED (<which>) / install stale (run npm ci)
typecheck  clean / <n> errors
lint       clean / <n> problems (<which files>)
exports    none unread past the baseline / FAILED (<which exports, or stale baseline lines>)
recorded   add-only / FAILED (<which file>)
tests kept none cut / FAILED (<which tests>)
spec IDs   <n> answers, uncited: <ids or none> / FAILED (<which>)
contents   every long doc has one / FAILED (<which docs>)
hooks      all checks pass / <n> FAIL
build      passed / FAILED / not run (CI runs it)
smoke      <n> passed / FAILED (<which>) / not run (CI runs it)
```
