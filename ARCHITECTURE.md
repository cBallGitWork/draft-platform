# Architecture

**Contents:** [Services (Craig's)](#services-craigs) · [Libraries (Claude's)](#libraries-claudes) ·
[Data](#data) · [Where code lives](#where-code-lives) · [With the first code](#with-the-first-code)

How the product in [SPEC.md](SPEC.md) is built. Settled in the stack `/grill` (16 Oct 2026).

**Who decides:** Craig picks the services, because they cost money and are hard to leave. Claude
picks the libraries inside them, because they are cheap to change. Both are written here with a
reason, and a change to either changes this file.

## Services (Craig's)

| What | Choice | Why |
|---|---|---|
| Language | TypeScript | the football layer is copied from epl-draft's TypeScript `packages/core` |
| Backend | [Convex](https://docs.convex.dev): database, live queries, timers, sign-in | a pick's timer is saved with the pick, so pause and undo cancel it; live scores reach browsers with no extra service; one vendor |
| Pages | Vercel, free (Hobby) plan | the companion's host |
| Releases | a merge to `main` is staging: Vercel's preview of `main`, built against the development Convex deployment with a development deploy key, which `scripts/release.mjs` deploys there and nothing else, no backup, no recorded shape, timed jobs left off (spec/20, S20.19, S20.21; #2464). The live site is Vercel's production build of the `release` branch, which `promote.yml` (`scripts/promote.mjs`) moves up once a day from 07:00 London (before 12:00, and only once a London day, read from the branch's push record; GitHub's schedule starts it eight hours late or more, so the lead's passes start it in those hours too) to the commit `main`'s last full test run passed on, when staging's newest real build at or before it succeeded (the "Vercel" status on main's commits, passing over those whose build Vercel skipped) and no Premier League match is on or within the hour (S20.20), a match past its kick-off counting as on for up to four hours even before the feed marks it started (`LATE_START_HOURS`, as long as a match is read live), nor any league's draft that day or still running, nor its first deadline that day (S20.33, read from the live deployment's `release/releaseHolds:today`); a failed night, a failed staging build or a failed GitHub read turns that run red, while a staging build still running waits quietly, and live left two days behind turns any timed run red (2 Dec 2026: it stalled unseen from 16 Nov). The production build command (`vercel.json`) is `node scripts/release.mjs`, which runs `npx convex deploy --cmd 'npm run build'`: the server code goes live on the live Convex deployment, then the site is built against it (Craig, 22 Oct 2026). Before deploying, it backs up saved data only if the release could strand it, a table or field removed or a type narrowed (spec/20, Rolling back, S20.9; #1996): it reads the shape of `convex/schema.ts`'s tables and document types (`scripts/schema-shape.mjs`; bundled with esbuild, pinned to the version `convex` uses so there is one copy, and read through Convex's own serialised schema), and compares it with the shape the last release left on the live deployment, compressed in `LIVE_SCHEMA_SHAPE_1`, `_2`, … beside its fingerprint in `LIVE_SCHEMA_FINGERPRINT`. Anything that could strand data, no record yet, a record that doesn't match its fingerprint, or a schema it can't read means `npx convex export` first, which has Convex keep a snapshot on the deployment's Backup & Restore page; if that fails, nothing deploys and the build says why. The same shape, or one that only adds tables or fields or widens a type, deploys with no backup. How to restore: [docs/setup.md](docs/setup.md#restoring-saved-data). No Claude session deploys around this path: `.claude/settings.json`'s deny list blocks `vercel --prod`, `promote` and `rollback` and the Vercel connector's deploy tools (named by the connector's id, so a reinstalled connector needs its rules renamed; forge#56). Nothing else deploys: `git.deploymentEnabled` turns off every branch but `main` and `release`, and `scripts/release.mjs` refuses, before anything else and saying why in the build log, a preview build of any other branch, one without `CONVEX_DEPLOY_KEY`, and one whose key is the wrong kind (`prod:` for live, `dev:` for staging), so no other preview, from git or the CLI, can deploy Convex, and neither build can reach the other's deployment. A merge that changes only docs, specs, tests, `.claude/`, `.github/` or markdown builds nothing: vercel.json's `ignoreCommand`, `scripts/release-skip.mjs`, compares with the last release (`VERCEL_GIT_PREVIOUS_SHA`) and skips only when git lists every changed file and none ships; any doubt builds, since #512's ignore command once skipped production too (14 Nov 2026: 39 of a day's 86 merges shipped nothing, about half the day's build cost) | one step ships site and server together, and reverting the merge undoes both; staging catches a broken build before managers see it, and once a day keeps live changes few and away from matches (#1347's release gate); no preview sites for unmerged changes (spec/20); the backup is automatic, and Convex keeps it, since a Vercel build's files are thrown away; Convex documents no way to read a deployment's schema back, so the release records its own |
| The after-release check | `.github/workflows/release-check.yml`, on Vercel's `vercel.deployment.success` dispatch for production (sent only while the project's `gitProviderOptions.disableRepositoryDispatchEvents` is off, which `npm run setup:live` sees to, #512), and by hand, where `site` points it elsewhere: `tests/live/signIn.live.spec.ts` (`playwright.live.config.ts`) opens the live site in Playwright's container image, asks for a sign-in link for its own address, reads the email back through Resend's receiving API (`scripts/sign-in-inbox.mjs`), opens the link and sees Sign out; a failure turns the run red. Its two secrets: `RELEASE_CHECK_EMAIL`, an address Resend receives for the account (`<anything>@<id>.resend.app`, so no mailbox or MX record), put on the live site's allowed list; and `RELEASE_CHECK_RESEND_KEY`, a full-access Resend key, the only kind that reads received emails. While either is missing it skips and says so | it signs in exactly as a manager does, so the live site has no test-only way in; each run spends two of Resend's 3,000 a month, the link sent and then received (Resend's pricing page: "each received email counts towards your transactional emails quota", 28 Oct 2026), and one sent of its 100 a day; the address is a secret, since anyone who knew it could spend the day's emails asking for links; a release within 60 minutes of the last sign-in run (`SIGN_IN_GAP_MINUTES`) skips, saying so, and a run by hand always signs in; otherwise the hour's sign-in link limit turns it red, like any failure (spec/20, Every release; #908) |
| Timed work | Convex scheduled functions and crons | Vercel Hobby cron runs once a day and GitHub Actions cron can't hold a minute, so every timer lives with the data |
| The gate in CI | GitHub Actions on `ubuntu-latest`: `.github/workflows/verify.yml` runs the steps of `npm run verify` and `npm run build` split into jobs side by side, `checks`, `unit` (vitest shards) and `build`, and a `verify` job that fails when any of them failed (split to halve a pull request's wait, 5 Nov 2026; its header holds the job list), beside `npm run smoke` (Craig, 4 Nov 2026), on every pull request to main (Craig, 20 Oct 2026), and on main once a night (03:30 UTC) and by hand from the Actions tab, not on every merge (Craig, 4 Nov 2026); on those nightly and manual runs only, a `nightly` job runs `npm run nightly`, the suites too long for a pull request (`scripts/nightly.mjs`, where builds add them; testing plan v3, 14 Nov 2026), and the night's scheduled run starts `season.yml`, the two whole seasons (`npm run simulate`), apart so that hours of play never hold or stop the morning's move to live; a failed nightly run turns main's last commit red and opens or comments on the `nightly-ci` issue, as does a failed manual run started with the `alert` input; GitHub skipped or delayed every scheduled nightly run, 5-13 Nov 2026, so when 26 hours pass with no nightly or manual run on main, the lead starts one with `alert` (`lead.yml`, "The nightly backstop", `NIGHTLY_GAP_HOURS`, #2170), and between 04:00 and 07:00 London time it also starts one when main's newest commit has had none and no nightly or manual run started in the last 3 hours, so the 07:00 move to live has it (`NIGHT_FROM_HOUR`, `NIGHT_TO_HOUR`, `NIGHT_REST_HOURS`, #4053); a pull request that changes only docs, spec, `.claude/`, markdown or the agents' prompt workflows skips the unit tests, build and smoke, but still runs the tests that read a doc (`npm run test:docs`, #1556), and the jobs `verify` and `smoke` are the results the ruleset requires (Craig, 3 Nov 2026), with `look-approved` (`.github/workflows/look-gate.yml`), the approved-picture check, the third (Craig, 5 Nov 2026), which lists layout differences for the UI reskin and holds no merge (Craig, 7 Nov 2026), and `review-landed` (`.github/workflows/review-gate.yml`) the fourth, waiting for `pr-reviewer`'s verdict to land (Craig, 5 Nov 2026); the checks job checks out full history, so verify's add-only check on recorded payloads and goldens can compare with origin/main, as its tests-kept check does (`scripts/tests-kept.mjs`, #156); the smoke job runs in Playwright's own container image (`mcr.microsoft.com/playwright`), tagged with the Playwright version the changes job reads from `package-lock.json`, so Chromium and its OS packages come baked in (#281, #372) | two pull requests that pass alone can break main together (#69 and #77), which the nightly run catches once a branch need not hold all of main; Linux is the cheapest runner, and the hook checks need only bash, Python, git and jq; no secrets, since no test in it touches a deployment: the secrets in GitHub are the after-release check's two (below), read only by its workflow; `CLAUDE_CODE_OAUTH_TOKEN`, Craig's Claude subscription, read by `.github/workflows/claude-build.yml`, which builds an issue into a pull request when Craig puts the `build` label on it, when `lead.yml` or `drift-pass.yml` starts it, or when Craig answers its open rules (docs/PLAN.md, "The pipeline"; Craig, 2 Nov 2026), and by `review.yml`; `BUILD_TOKEN`, the pipeline's own account, read by `claude-build.yml` and `lead.yml`; and `HEALTHCHECKS_PING_URL`, read by `lead.yml`; no workflow reads the metered `ANTHROPIC_API_KEY` since 11 Nov 2026, which `verify` enforces |
| Error reports | Sentry, from the browser only (`@sentry/react`, `src/app/errorReports.tsx`): on only when the build has `VITE_SENTRY_DSN`, errors only, no tracing or replays, every report scrubbed of the signed-in user, email addresses, sign-in codes, change-email tokens and invite links before it leaves | docs/PLAN.md, "No monitoring": a breakage would otherwise reach us from players; the beta's managers are friends, so nothing personal goes to a third party |
| Job heartbeats | Healthchecks.io (`convex/heartbeats/heartbeat.ts`): each of spec/20's timed jobs in `convex/crons.ts` pings its check when it finishes, `/fail` when it throws, once `HEALTHCHECKS_PING_URL` is set; a feed's failed read is caught inside the job and goes on its run row and the admin's failure email, so it still pings as finished. Craig makes each job's check in Healthchecks, `waiver-runs` and `trade-offers` included (#1346). The lead (`lead.yml`) pings `lead-pass` every pass and `main-merged` when something merged in the last `MERGE_CHECK_HOURS` (`lead.yml`'s env), from the `HEALTHCHECKS_PING_URL` GitHub secret. GitHub's schedule drops the lead's passes, so a Convex cron on the development deployment (`convex/heartbeats/leadWake.ts`) also runs it every half hour, once `LEAD_WAKE_GITHUB_TOKEN` is set there (Craig, 7 Nov 2026: a Convex cron over cron-job.org; 8 Nov 2026, after the CTO review: on dev, so the live site holds no GitHub token and the pipeline's wake-up never shows as a product error). The Sportmonks live tick has no check either: its `sportmonks-live-tick` check was deleted on 19 Nov 2026, so it pings nothing, and its failures show on the feeds page and the admin's failure email (#2097). The wake-up is the other cron with no check of its own: a dead one (a token never set, expired or refused) shows as the lead's missing `lead-pass` pings, which Healthchecks emails Craig about after 3 hours | docs/PLAN.md, "No monitoring": a dead scheduled job would otherwise go unseen; on 5 Nov 2026 the lead never ran on GitHub's schedule and nobody knew for hours |
| The pipeline's account | CBHelper180, a GitHub account with write on this repo only, whose classic token, `repo` scope only (`workflow` removed 15 Nov 2026, so a build cannot push a change to `.github/workflows/`), is the `BUILD_TOKEN` secret: a build run from a branch, and an unfinished build's draft, push and open their pull requests as it | a push with the job's own token runs no CI, and lane-auto (approving as the github-actions bot) can't approve that bot's own pull request; the Claude app's token is refused for a workflow that differs from main's (5 Nov 2026) |
| Football data | Sportmonks, on its Starter plan's five leagues (England, Scotland, Italy, Spain, Germany): the site's only football feed since FPL's and the Premier League's public APIs went (#1391, #3459; Data, below), read only where `SPORTMONKS_API_TOKEN` is set, so a deployment without one gets no football data | "stop with fpl and prem, thats not scalable" (Craig, 9 Nov 2026, on #1196): one feed for every league the product will run |
| Email | Resend | free: 3,000 a month, **100 a day**, which is why a live draft sends no "on the clock" email |
| AI | Anthropic's API, Claude Haiku 5.5, with a $10 monthly spending cap in Anthropic's console (Craig, 29 Oct 2026); called with one `fetch` to the Messages API and no SDK (`convex/outbound/claude.ts`), its key the deployment's `ANTHROPIC_API_KEY`; used by a scout's report (spec/19, `convex/scouting/scoutReports.ts`) and League home's weekly recap (#387, `convex/home/recaps.ts`) | the cheapest big lab's price, $0.10 in and $0.50 out per million tokens (Anthropic's model table, as of 6 Oct 2026), from a model able to name the right player from an article; a note is the player's, so the bill follows players, not leagues |
| Money | Convex Professional from 2 Dec 2026 for daily backups (#2875), with its $5/$10 spending caps; every other service on its free plan; Craig sets a monthly ceiling for the whole bill before August 2027 | |

**Before building on Convex:** a short test that its servers can reach the football feeds, and that a
scheduled function fires with no browser open. If either failed, the backend choice went back to
Craig; Supabase was the runner-up. **Tested, 19 Oct 2026 (#7): both passed.** Convex's servers were
answered by FPL's and the Premier League's public APIs, which the site read until Sportmonks took over
(#3459), and a check scheduled 10 minutes ahead fired 0.6 seconds after it was due, with no browser
and no `convex dev` running.

**The commentary (#37): read live on 23 Oct 2026,** Ipswich 1–1 Nott'm Forest, from the Premier League's
stream. It is not append-only (lines vanish and are reworded), so each read replaces what the page
shows. Sportmonks' text commentary has the same words, Opta's, so the recorded lines still check our
patterns (`tests/support/recorded/commentary.payloads.ts`), and `scripts/record-match.mjs` records a
match from Sportmonks the same way, every 30 s. Sportmonks' live tick writes the commentary (#1426,
below), and stores the written lines in `commentaryChunks`, counted
from the oldest, so a new line rewrites only the newest chunk (#2004, `convex/football/matches/commentaryChunks.ts`), delayed
when a read fails or the stream trails the clock (`COMMENTARY_BEHIND_MINUTES`)
(`convex/football/matches/matchCommentary.ts`, #43). The timings and
counts: [docs/pl-commentary.md](docs/pl-commentary.md) and
[docs/pl-match-stats.md](docs/pl-match-stats.md).

**When the free plans stop being enough:**

- Vercel Hobby is for non-commercial use: payments, ads, a donate button or anyone paid to work on
  it means Pro ($20 a month), and arguably so does opening signups to the public.
- Resend's 100 a day: sign-in links, a busy waiver night across several leagues, or a slow
  draft's emails,
  means Resend Pro or another sender.

## Libraries (Claude's)

| What | Choice | Why |
|---|---|---|
| App | a Vite single-page React app with TanStack Router | Convex's main path, and the only setup its own sign-in officially supports; typed routes for filter-heavy tables; server rendering buys little where everyone is signed in and every screen is live. TanStack Start uses the same router if that changes |
| Sign-in | Convex Auth (`@convex-dev/auth`) magic links, with Auth.js's Resend provider (`@auth/core`, its required peer); the email is sent with one `fetch` to Resend's API, no Resend package | the backend's own; beta, so read its current docs first. The hourly and daily limits are counted in our own tables (the hour's in `convex/signIn/signInLinks.ts`, the day's in `convex/outbound/emailLimit.ts`), not `@convex-dev/rate-limiter`: a Convex mutation is one transaction, so the count can't race, and it's one component less to install |
| Components | shadcn/ui on Base UI, added with the first component that needs Base UI's behaviour (a dialog, or a true ARIA menu with arrow-key roving focus); a disclosure list like the league switcher (`src/frame/topBar/LeagueSwitcher.tsx`) is hand-built and needs none | the code is copied into the repo, so it is ours to restyle |
| Styling | Tailwind 4 with our own design values | the defaults are the generic AI look Craig wants to get far from |
| Typeface | Archivo Narrow from Fontsource, and Archivo's variable font with its width axis (`@fontsource-variable/archivo`, `wdth.css`) | plate.md's two faces, served with the app: no call to Google from the sign-in page, and screenshots don't wait on a font server. The variable font is one file for the heavy wide titles (weight 800, width 125), where static files would need a width the package doesn't ship |
| Tables | hand-built `<table>`s styled with Tailwind, such as Scouting's players list (`src/scouting/PlayersTable.tsx`), sorted by the server; TanStack Table and TanStack Virtual when a table needs virtualising | a plain table takes Championship Manager density with no library to learn; TanStack's are unstyled, so they would too, and its Table v9 is newer than Claude's knowledge, so read its docs first |
| Tactics pitch | the browser's own drag and drop (`draggable`, in `src/myTeam/tactics/pitch/PlayerBlock.tsx` and `src/myTeam/tactics/SelectionRow.tsx`), plus a tap, click or Enter to pick a player up and another to place him, both reaching one `onDrop` | a phone and a keyboard need the tap anyway, so drag is only the desk's shortcut and needs no package; Pragmatic drag and drop if drag ever needs more than the browser gives |
| Motion | considered, not needed yet: Motion when a screen needs animating | the live points change without it |
| Forms | React Hook Form with Zod, when a form needs them | the league-rules forms are large. The scoring editor (#30) didn't: its form is the scoring set itself, edited as data (`src/scoring/editing.ts`) and checked by the server's `validateScoringSet`, which a Zod schema would only repeat |
| Charts | Recharts | what shadcn's charts use |
| Tests | Vitest; `convex-test` with fake timers for the backend, on `@edge-runtime/vm`; Testing Library on jsdom for the app; a test that logs with `console.error` fails unless it calls `silenceConsoleError()`; Vitest's on-disk module cache is off (`fsModuleCache: false`); fast-check for the rule tests on random inputs (`*.rules.test.ts`, #2126) | the companion's runner; the draft clock can be tested without waiting; `convex-test` needs Convex's runtime mimicked; screens are tested by role and name, as a manager finds them; the cache kept a typed `import.meta.glob`'s file list from before a file was added, and a full `npm test` took about 25s with or without it (31 Oct 2026, #766); fast-check runs inside Vitest with no plugin, shrinks a failure to its smallest case and prints the seed to replay it, and has model-based runs built in |
| Coverage | `@vitest/coverage-v8`, at Vitest's exact version, since it names that one version as its peer, so the two are bumped together; `npm run coverage` prints four totals (statements, branches, functions, lines) counted over every file under `convex/`, `src/` and `scripts/`, where a file no test loads counts as 0%; `npm run coverage -- --coverage.reporter=text` lists each file | read, never gated: no thresholds, and neither `npm run verify` nor CI runs it, because we don't write tests for a coverage number ([docs/PHILOSOPHY.md](docs/PHILOSOPHY.md)); V8 counts natively, so no source is rewritten to count it, and it is Vitest's default (#155) |
| Mutation testing (a trial) | Stryker (`@stryker-mutator/core` with its Vitest runner, pinned together since the runner names one core version as its peer; `stryker.config.mjs`); `npm run mutation -- <file> [tests...]` plants small changes in one source file and runs its own folder's tests (`tests/<its folder>/`) against each, listing each change no test caught | it shows a line a test runs but never checks, which coverage counts as tested; one file against its own folder's tests runs in 30s to under 5 minutes (values.ts 67s, snakeOrder.ts 268s, priced.ts 33s), where every test that reaches values.ts is 468 files and over ten minutes before the first change (14 Nov 2026); read, never gated, the score never a target, like coverage (#2173) |
| Lint | ESLint with `eslint-plugin-react-hooks`, its two rules (`rules-of-hooks`, `exhaustive-deps`, both errors), over `src/` and its tests (`eslint.config.js`), and ESLint's own `no-restricted-syntax` failing a value typed again where one owner holds it, each ban's message naming the owner: a string in `src/` with an arbitrary Tailwind colour or px value (`[#`, `-[Npx]`), a patch version's heading id, a literal locale passed to `toLocale*` in `src/` and `convex/`, `NaN` in `src/leagueSettings/`, `?preview=` in `tests/smoke/` (#1810), and, in `src/` and `convex/`, a rule written out by hand where a named helper holds it (one entry per helper, its message naming the helper and its file; #1806), parsed by `@typescript-eslint/parser` with no type-aware rules; knip (`knip.json`, run by `scripts/unused-exports.mjs`) over the app, `convex/` and `scripts/`, for exports nothing reads, against a baseline that only shrinks (`scripts/unused-exports.baseline.txt`), run by `npm run verify` after the lint step and by CI's `verify.yml` (#1811); `scripts/named-literals.mjs`, run by `npm run lint` after ESLint, failing a string in `convex/` or `src/` that retypes a stat key, locale or id prefix another file exports as a named constant (#1808); `npm run lint`, inside `npm run verify`, so CI runs it, and any warning fails it (#154) | a dependency list is written by hand and a missing entry shows stale data with no error, which no test or typecheck catches; this plugin is React's own and ESLint is its only host; no style rule sets, so it adds no churn; the arbitrary-value rule keeps every design value a token in `src/styles.css`, plate.md's one source. `convex/` and its tests import no React, and their harnesses' `use...Deployment()` set up Vitest hooks, so they get no hook rules; `convex/` and `tests/smoke/` get only the parser and their bans. `rules-of-hooks` sees `useX()` and `React.useX()` but not `seam.useX()` (a lowercase object), so a seam hook after an early return stays a review check. knip finds exports nobody reads, which tsc's `noUnusedLocals` and ESLint never look at; it runs `--production`, since the tests' `import.meta.glob` marks every Convex export as read, and that run reads neither the tests nor the config files at the repo's top, so the script counts what those read itself |
| Screenshots | Playwright, on the Mac's Chrome (`scripts/shoot.mjs` for the running app; `scripts/design/shoot-board.mjs` for a canvas board, after `scripts/design/expand.mjs`) | the `ui-verifier` agent's camera and the `/design` skill's render check, and the same tool as the smoke tests |
| Smoke tests | `@playwright/test` (`npm run smoke`, `tests/smoke/`), on the Mac's Chrome locally and Chromium in CI; `@axe-core/playwright` for WCAG 2.1 AA (`tests/smoke/accessibility.spec.ts`, #2137, spec/12 S12.14) | loads the built app in a real browser on the preview sessions, no deployment needed; axe is Deque's own engine and its Playwright binding, and measures contrast on what the browser really draws, see-through panels included, which a jsdom test can't |
| Going live | the Vercel CLI (`vercel`, a devDependency pinned to one version), driven by `npm run setup:live` (`scripts/live-setup/`, docs/setup.md) with the Convex CLI and one `fetch` per call to Resend's API | Craig signs in to each CLI once and the setup command does the rest, with no token of ours to keep; pinned because the command's flags were read from that version's `--help` |
| Score checker | `scripts/score-checker.mjs`, its working in `scripts/score-checker/` (Where code lives, below), plain node with no package, reading a deployment's saved data through the Convex CLI, run by hand | a second scorer that works each final gameweek out again from `spec/` and names any saved score that differs, so a scoring mistake shows before managers find it; written apart from `convex/` so it can't share the site's mistakes (Craig, 23 Dec 2026: "Yes, build it"; 24 Dec 2026, on #3639: "Keep it") |

Each is installed with the first feature that needs it; for now package.json has the app, sign-in,
styling, typeface, test, coverage, lint, screenshot, smoke-test and going-live rows. Tables and the
Tactics pitch are built with no package, and components, motion, forms and charts are the plan.

## Data

- Clubs, players, fixtures, rounds and scores sit behind one seam, so another feed can replace
  Sportmonks: `Football` in `convex/football/matches/football.ts`, filled by Sportmonks' adapter
  (`convex/football/feed/sportmonks.ts`, below) and written by the one writer,
  `convex/football/matches/footballRows.ts`, a competition at a time, its held rows the feed no
  longer sends marked dropped by `droppedRows.ts`, so a sync marks no other competition's rows
  dropped (#3467, #3468). Nothing else goes through it. The rest of `convex/football/feed/`
  reads Sportmonks' own shapes directly, so another feed would replace it too.
- Players, clubs and matches are keyed on Sportmonks' ids, named `playerId`, `clubId` and
  `fixtureId`, with no FPL code kept: a fresh start empties every table holding one and reloads
  from Sportmonks, past seasons too (spec/20 S20.39 to S20.44; Craig, 12 Dec 2026). It must run on a
  deployment before this code does, as the code reads no other feed. A row pointing at a player, club or match
  names it `playerId`, `clubId` or `fixtureId`, as the football tables name their own key (S20.43).
- Every football row (`clubs`, `players`, `fixtures`, `rounds`, `matchScores`), league, round
  table (`gameweekStarts`, `gameweekKickoffs`, `roundStarts`, `matchMoves`), match record
  (`playerMatchStats`) and match's place in the stats window (`matchStatsStatus`) carries its `competition`, Sportmonks' league id (`competition` in `convex/schema/footballData.ts`;
  S20.39, #3464): the Premier League's, `PREMIER_LEAGUE` in `convex/shared/competitions.ts`, for
  every one but what Sportmonks reads of another competition. Every read of `clubs`, `players` and `fixtures` but the three below is of the Premier League's
  alone (`premierLeagueOnly` there), as those tables can hold another competition's rows, and so is
  every read of a player's own match records: a match outside it is written by the same
  `upsertLive` and `upsertMatch` but moves no season totals, points, stars or final gameweek (#3470); a man or
  club found by id can be in any, so a squad still names one who moved, and `hasLeft` says he left.
  Three readers of `clubs`, `players` or `fixtures` read every competition's rows on purpose: the
  balance lab names a past starter and his club by id, wherever they are held
  (`convex/balanceLab/balanceLabRun.ts`); a season rebuild pages through every player
  (`convex/stats/seasonRebuilds.ts`), and what it rebuilds reads only his Premier League match
  records, as above; and the Sportmonks readers in `convex/football/feed/` read the rows of
  the competition they sync (#3490).
- `rounds` holds every competition's rounds, one row a competition, season and number (#3468), the
  number Sportmonks names its round by. A league's
  gameweeks are the Premier League's (`convex/gameweeks/seasonGameweeks.ts`), read for how many the
  season has and which season it is, never for a deadline: that is worked out from the kickoffs.
- Each competition's clubs, players, fixtures, rounds and scores refresh every six hours
  (`convex/crons.ts`), by hand where timed jobs are off, as on staging (S20.8): nothing
  held moves during a match, and what does (a signing, a rescheduled match) is known days ahead.
  Every run, failed or not, is a row in `sportmonksSyncs`.
- Sportmonks (#1391): the adapter filling the `Football` seam, in `convex/football/feed/`, reading each competition on the
  `sportmonksCompetitions` list that is on (#1414; seeded with the Scottish Premiership, league
  501, on, and the Premier League, 8, off until the fresh start) into `clubs`, `players`,
  `rounds` and `fixtures`, its scores into `matchScores`, each man's match stats into `playerMatchStats` and
  each match's lineups and events into its own `sportmonksMatches`, keyed on
  Sportmonks' ids, every row naming its competition; the site shows the Premier League's alone, so
  nothing of another's yet. Each competition's run is its own row on the feeds page, so one the
  plan refuses fails alone. A daily positions read at 06:00 UK time (#1419,
  `convex/football/feed/sportmonksPositionsSync.ts`), for each competition on the list that is
  on and marked `positionsRead` (#1427), files each played match's lineups once (`sportmonksLineupsRead`) and
  Sportmonks' label for each man into `playerPositions`, each competition's run a row in
  `sportmonksPositionsSyncs`. Each Premier League match's commentary (#1418, #1426, S10.4) is written
  by the live tick and late stats from the read its points come from: goals, cards, substitutions and
  VAR from its events, by id (`convex/football/feed/sportmonksCommentary.ts`), the shots, fouls, corners and stoppages between from its
  text commentary, known by Opta's wording (`sportmonksCommentLines.ts`), and the kick-off and full
  time from the score. `matchCommentary.ts` stores them; a comment worded a new way is left out and
  logged. Its two
  crons, the six-hourly run and the positions read, do nothing where `SPORTMONKS_API_TOKEN`
  isn't set or timed jobs are off (`TIMED_JOBS_ON`), as on development, and its live tick is never
  scheduled there (S20.8, S20.23, #1999, #2936). Calls, per competition that is on,
  against the plan's 2,000 an entity an hour (Sportmonks' plan page and livescores docs, checked
  9 Nov 2026, as league 501 was): a six-hourly run makes three (the league with its current
  season, the season's clubs with their squads in one page, the season's schedule), one more per
  50 clubs past the first 50; the live tick makes none with none of its matches on and one a
  minute while any is, all of a round's matches in one `fixtures/multi` read with their lineups,
  `lineups.details`, events, text commentary and team stats, so 60 an hour on the fixture entity at most for each competition
  with a match on, and as many again for the team sheets before Premier League kickoffs, five such well inside its 2,000 and Sportmonks' "no faster than 10 seconds".
  Every address is in `convex/football/feed/sportmonksUrls.ts`, every code Sportmonks sends in
  `sportmonksIds.ts`, and each catalogue stat's type, or that it has none, in `sportmonksStats.ts`;
  what each read sends, and how to add one: `docs/sportmonks.md`. Each man's stats in each match are worked out from
  the newest live read (#1415, `sportmonksPlayerStats.ts`) and written by the site's own writers,
  `upsertLive` until full time and `upsertMatch` from it on, nothing before kickoff, a full-time
  write that fails, or lacks a man who played, tried again next tick (#3470, #3457), and a match
  not read marked delayed (S10.12). A match Sportmonks calls postponed has no kickoff until its new
  date; one it calls abandoned or awarded gets the admin's own mark (`convex/match/abandonedMatches.ts`,
  #2164), set by whichever read sees it first, and never again once he takes it back
  (`abandonedMarksTakenBack`), unless the match has a new date, which puts it back to one not yet
  played. A season's played matches are loaded by hand after a fresh start, ten a call, each locked
  at once and dated from its kickoff, with totals, points and stars worked out once at the end
  (`convex/football/feed/sportmonksReload.ts`, #3446). A past season's are loaded by the same
  command (S20.40), its clubs, men and matches held as dropped, so in no current list, a row already
  held never overwritten (`sportmonksPastSeasons.ts`); its points are rows in `playerSeasonPoints`,
  priced under the site's set as it stands. `sportmonksReloadCheck.ts`, run by hand after a load,
  counts what is held and names what is missing. A goal sent with no assister takes the site's assist rules, read off that commentary, its rule and whether it is
  settled or dubious (#2811, `convex/football/feed/sportmonksAssists.ts`, pure); each live
  read stores the answers on the match's `sportmonksMatches` row as `ruledAssists`, the rules
  named in `sportmonksAssistRule.ts` so the schema needn't import the rules (#2819); each
  adds one to the assister's own count when his match's stats are worked out, unless Sportmonks'
  count already holds it (S24.15, #3457). A dubious one is a row in `dubiousGoals` while it waits
  for the admin, and his answer stays there, laid over the rules' pick at every later read
  (`convex/stats/dubiousGoalRows.ts`, which also says when its match locks, S24.22);
  `convex/stats/dubiousGoals.ts` lists and settles them, moving the men's own match stats, so every
  league's points follow (#2812).
- Match stats (#27): one record per player per match in `playerMatchStats`, keyed on
  Sportmonks' ids (above).
  Late stats (`convex/football/feed/sportmonksLateStats.ts`, #3457) read each match past full
  time and not locked, of each competition that is on, from Sportmonks; every run of a competition,
  failed or not, is a row in `matchStatsSyncs`, except a cron run with no match due, which writes
  none (#2002). Each match's place in the window, provisional to locked, is its row in `matchStatsStatus`, and a correction seen after it locked a row in
  `lateStatCorrections` (`convex/schema/matchStats.ts`). A run reads ten matches of a competition at most, the least
  lately tried first (`matchStatsTries`), so ones that fail or wait every run hold up no newer
  match. The lock is a scheduled function, so it fires
  with no run due; the window is a row in `platformSettings`.
  A cron runs it every 10 minutes (spec/20): full time counts from the first
  read that finds it, so a match locks up to one interval after its true hour; one first read more
  than four hours after kickoff (`LIVE_WINDOW_MS`) counts it from the end of those, so an old match
  locks at once. A run with no
  match due reads no feed; otherwise it is one Sportmonks call a competition, and a locked match is read again hourly for the
  late-correction watch (`LATE_CORRECTION_WATCH_MS`, 6 hours) to catch late corrections. Finding
  the due matches (`matchStatsDue.due`, #199) reads only what can still be due: this season's
  status rows not yet locked, those locked within the watch, each with its match, and the matches kicked off since the oldest one not yet read at
  full time, or a week back (`matchStatsUnseenFrom`, one row a competition), each with its status row, and
  each match due's last try: at most about 100 reads a run on a weekend of ten matches, whenever
  in the season, where it was about 760 a run by May (counted 28 Oct 2026). Both are hand
  counts from the code, not measurements. The new one (31 Oct 2026) adds up to 20 status rows
  open or watched and their 20 matches, 10 to 20 matches from the week (the read reaches a week
  and one run back, so it holds the last weekend's matches only when they kicked off inside
  that) and their status rows, and up to 20 tries. It stays unverified until the Convex usage
  page shows it, once the code is live. It grows only while a match stays unread: one the feed never calls full time holds the fixtures' read at
  its kickoff until it is. The leagues' count changes none of it.
- Live stats (#28): a tick every minute (`sportmonksLive.tick`) reads each match from kickoff
  until it is complete, or four hours on; outside that window it reads no feed and writes no row.
  A function rescheduling itself, not a cron, since the free plan ran out (#1995, #1999): a
  cron every minute cost one action and one indexed query a minute between matches too, about
  43,000 calls a month. Each tick schedules the next a minute on while it had
  a match to read, and otherwise sleeps until the next match's window (`convex/stats/liveTicks.ts`,
  from kickoff, or an hour before a Premier League one). Convex runs a scheduled action at most once, so a
  tick schedules its next even when it throws; the six-hourly sync re-arms it when a kickoff
  moves, and late stats every 10 minutes restart a chain that died (a tick killed before it
  could schedule), and `liveTickChains` holds the tick's next run, so arming never starts a
  second chain. Sportmonks sends running totals, so the next tick catches up any failed one.
  Each live match's men are one row of prints in `liveMatchPrints` (#2006,
  `convex/stats/livePrints.ts`), so a tick writes only the men who moved, and season totals wait
  for full time, which deletes it; a match whose points stay as last read ("Live points delayed",
  S10.12) is a row in `livePointsDelays` until the next full read.
  Each tick that found a match live is a row a competition in `sportmonksLiveTicks`, failed or not.
  A match's five team stats (#45) are Sportmonks' (#1426, `convex/football/feed/sportmonksTeamStats.ts`):
  `statistics` in the live read its points come from, so no call more, and in late stats' after full
  time, kept as one row a match in `matchTeamStats` (`convex/football/matches/matchTeamStats.ts`). The reds
  are counted from the read's events, and a figure not sent is null, shown as a dash, never 0.
  Team sheets are Sportmonks' (#1426, `convex/football/feed/sportmonksTeamSheets.ts`): in the
  hour before a Premier League kickoff its live tick reads every match due in one `fixtures/multi`
  call a minute, with lineups and metadata, and keeps the lineups as one row a match in
  `matchTeamSheets`, only once Sportmonks marks them confirmed (metadata type 572, #2807), each
  starter with his place in the formation, for the match page's pitch. No tick row, as nothing is
  scored yet.
  The ticks' side reads, the team sheets before kickoff and each live match's team stats and
  threshold steps, are each a feed of their own (#522; `convex/admin/sideRuns.ts`): a row a run
  with a match to work on, in `teamSheetsRuns`, `teamStatsRuns` and `thresholdStepsRuns`, so
  one failing is "failing" on the feeds page and emails the admin, and is never only a log line.
  They stay off the tick's row, as they never stop a match's points. Late stats' reads
  of team stats write a `teamStatsRuns` row too. That is two more rows each live tick,
  however many matches it reads, and one a minute in the hour before a kickoff; none grows with
  leagues or teams, and the run logs' prune clears them as it does the tick's.
  A live read's threshold steps are rows in `thresholdStepReads`, a capped number a row (#871),
  so a match's rows stay about as few as its reads.
- Match scores (#49): each match's state, score and clock in `matchScores`, apart from
  `fixtures`, because more than one read writes it, each row naming its competition and the read
  (#3469): Sportmonks' six-hourly read and its live tick. Both go through one rule
  (`convex/football/matches/matchScores.ts`): the newest read wins, but neither moves a match back a
  state the other moved it on to. `fullTimeAt` is when a match was seen reaching full time; one first
  read more than four hours after kickoff (`LIVE_WINDOW_MS`) has none, so a first load never makes
  old gameweeks look as if they ended that day. A read that gives no score for a match (none sent once it has
  kicked off, or a status never seen) is a problem on that run's row, and the held score stands.
  `football/matches/matchScores:ofGameweek` reads a gameweek's matches with their scores.
- The run logs (#146): `admin/runLogs:prune` deletes a run row 7 days after its run if it
  succeeded (Craig, 13 Nov 2026, #2002, the Convex quota; it was 30), and 180 days after if it
  failed (Craig, 22 Oct 2026). It always keeps each feed's newest five rows and its newest
  success, and reads only rows past the 7 days, by the creation-time index. It goes in batches,
  the live tick's tables first. A cron runs it daily (spec/20). A match-stats cron run with no
  match due writes no row (#2002): the feeds page owes late stats a success only while a match
  this season is past full time and not locked (`admin/feeds.ts`). `unemailedDeletions` rows
  keep their own 30 days (`leagues/deletionNotices.ts`).
- The feeds page (#35): `admin/feeds:feeds` reads each feed's status row, kept as each run is
  logged (`admin/feedStatuses.ts`, #2500), and the screen calls a feed late when it has gone
  longer than its expected gap without data: the admin's, a platform setting per feed of a minute
  or more, else its schedule and grace (`admin/platformSettingDefaults.ts`, S15.10, #2871); the
  `late feeds` cron emails him, in the failure email's once-a-day slot. Each feed's interval is in
  `convex/football/feed/feedSchedule.ts`, which `crons.ts` runs from. `admin/feeds:owed` takes the
  time, a new minute each minute, since a query mustn't read the clock.
- Positions (#22): each player's in `playerPositions`, keyed on FPL's `code`, apart from
  `players` so no feed read touches the admin's say; `sportmonksPositionsSync` files each match's
  starts once and runs daily at 06:00 UK time by a cron, where timed jobs are on (#1194, spec/20;
  [docs/positions.md](docs/positions.md)). How starts count, and change a
  position, is the one row in `positionSettings`, absent until the admin first sets it. Each
  warning Mail has sent a manager about a player's
  position, flagged and then lost (#23), is a row in `positionWarnings` while it stands, so each
  step is told once (`convex/positions/positionWarnings.ts`).
- League rules are rows, never constants; FPL's own rules can be constants. Each league's are rows
  in `leagueRules`, one from each gameweek they changed in, copied at creation from
  `defaultLeagueRules` (#25), the squad maximum read instead from `squadMaximums` by the league's
  size (#316). A row holds the whole rules or only the parts its save changed, stacked on the row
  before when read (`savedForm`, `convex/rules/rulesHistory.ts`, #1617). The scoring set moved out of them to the site's scoring (#354, below): a row saved
  before then still carries one, which is ignored (`heldRules` in
  `convex/rules/leagueRulesShape.ts`).
- The site's scoring (#354-#356): every league plays on one scoring set, which only the admin
  changes. Each version is a row in `siteScoring`, announced as a patch or a fix, and found by
  `takesEffectAt`, so a past gameweek keeps the set it was played under (`convex/scoring/siteVersions.ts`);
  with none, the first set (`convex/scoring/firstScoring.ts`). A gameweek's first kickoff is kept once it passes, in
  `gameweekStarts` (#414), so the version it plays on can't change if that match moves, with when
  it first went final (`finalAt`, `convex/scoring/gameweekFinals.ts`): a fix reaches a gameweek
  under way, never one already final (S14.39 to S14.41, #3368). The
  admin's unannounced patch is the one row in `siteScoringDraft`, and who dismissed a waiting
  patch's banner is a row a person and version in `patchBannerDismissals`, so it stays dismissed on
  every device (`convex/scoring/siteScoring.ts`).
- Lineups (#8): a row in `lineups` for each gameweek a team's lineup was saved from, its first
  lineup's included: that one (`firstLineup: true`) is picked again on each squad change until the
  manager saves (`convex/lineup/lineups.ts`). A league's deadline for a gameweek is kept once it passes, in
  `passedDeadlines` (#150, `convex/gameweeks/deadlineRecorder.ts`), so it stays put if the first
  match is then postponed; one the feed stopped sending keeps its last deadline in `keptDeadlines`
  (#202) until it passes. A feed's round's first kickoff, as first seen, is a row a season and
  round in `roundStarts` (#1416, `convex/gameweeks/roundStarts.ts`), so a later move never shifts
  a gameweek's window, which opens on that kickoff's Friday, or its Tuesday midweek (#3612). A match the admin moves to another gameweek is a row in `matchMoves`, which
  `roundStarts` yields to until he clears it, and each move and clear a row in `matchMoveLog`, his
  log (#1417, `convex/gameweeks/matchMoves.ts`). Each gameweek's first and last kickoff is a row in
  `gameweekKickoffs` (#2009), what a deadline reads in place of the season's matches. The one
  deadline alarm pending, site-wide, is the one row in
  `deadlineAlarms` (#1329), so it is kept or cancelled by its id. The gameweek a manager last opened Tactics in is `tacticsOpenedInGameweek`
  on his team's row, so Continue stops leading him there on every device (#526,
  `convex/lineup/lineupDue.ts`); a new manager of a vacated team starts without it. Each team's
  saved plans (#992), a formation and every slot's role by name, never players, are rows in
  `savedPlans` (`convex/lineup/savedPlans.ts`).
- Leagues (#24): `leagues`, `teams` and `leagueEvents`, people known by their email, so one can be
  named before they have an account; joining's rows are `invites`, `inviteLinks` and
  `joinRequests` (#73).
- Mail (#26): a letter is a row in `letters` for each person it's to, filed when it's sent, so
  someone who joins later doesn't get old ones. It names people by a mark that is read as their
  display name now, so a later change shows in old letters too (`convex/mail/namesNow.ts`, S25.13);
  each letter ends with its one link (`convex/mail/letterLinks.ts`, S16.2); Mail reads a page at a
  time (`convex/mail/letterPages.ts`, Older). The latest gameweek whose deadline letter was filed is
  `deadlineLetterFiled` on the league's `leagueChecks` row, so each is filed once
  (`convex/mail/deadlineLetter.ts`, S16.5).
- An ask to be commissioner of a league with none is a row in `commissionerAsks`, its 24-hour vote
  of the other managers on it, with its scheduled end and who voted each way
  (`convex/leagues/commissionerAsks.ts`, S01.6 to S01.9).
- A deleted league is gone for good 24 hours on: `deleteForGood`, a scheduled function, removes
  it and every row keyed to it, in batches, archiving nothing (#75). Each person who couldn't be
  emailed that it was deleted is a row in `unemailedDeletions` (#320), naming the league, until
  it ages out (`convex/leagues/deletionNotices.ts`, #897).
- Each ask for a sign-in link that was answered "check your email" is a row in `signInAsks`, a
  failed send kept with its error, and each day's emails are counted in `emailSends` against
  Resend's 100 (#20).
- When the admin was last emailed that a feed failed is a row in `feedFailureEmails`, one per
  feed, so he hears at most once a day for each (#319). A league job that fails (a waiver run, a
  trade's close, live or gameweek scoring) emails him the same way, a row a league and job in
  `leagueJobFailureEmails` (`convex/shared/leagueJobFailures.ts`, `convex/admin/leagueJobEmails.ts`;
  S15.15, #2874).
- The league each person used last is a row in `lastLeagues`, by email, not in the browser, so
  the app opens it on any device they sign in on (#76).
- Squads (#122): a `squadPlayers` row (league, team, FPL `code`) for each player on a team, one
  team per player per league (index `by_leagueId_and_playerId`). Assigning, moving and
  releasing a player are filed as `leagueEvents` for Mail, and so is a draft pick, as an
  assignment; each pick is also a `draftPicks` row (league, pick number, team, `code`), and the
  draft's row in `drafts` (#1089, one a league at most) keeps the squad rules its picks follow
  (#1090). The admin's ranking that auto-pick takes from is the one row in `draftRanking` (#1093).
- Fixtures and the table (#129, #131, #137): a gameweek's fixtures are stored in
  `playedFixtures` once it begins, at the league's own deadline, and read from there ever after;
  the gameweeks still to come are drawn on every read, seeded by the league's id. The football
  sync's deadline recorder stores them, and a new team is never made without them stored first.
  Each team's points in a gameweek are worked out on every read until every match in it has
  locked, then stored in `finalScores` (#418, `convex/table/finalScores.ts`) and read from there,
  while the gameweek holds the matches they were scored from. `rescore` drops a gameweek's stored
  scores and stores them again, for when scoring code or a player's positions change after.
- Live scores (#2007): while a match is on, each live tick (`sportmonksLive.tick`, #3457) scores each
  league's live gameweek once into a row a league and gameweek in `liveScores`
  (`convex/table/liveScores.ts`): each team's points and the gameweek's Vidiprinter lines, priced,
  with the teams and matches it was scored from. A row is rewritten only when it changes, so a
  minute where nothing moves re-runs no viewer's query. The screens' queries read it, never the
  match records, by passing `SCREEN_READ` to `leagueScores` (`convex/gameweekScorer/gameweekScores.ts`;
  the Table, Fixtures and Home); Home's matchday takes its lines, and the matchup its league
  average, working out only its own two sides. A row stands only while the league's teams and the gameweek's matches are those it was
  scored from; otherwise the screen works the gameweek out as before. A change between ticks that
  moves scores (a match's records, full time or lock, an override, a squad move) asks for the row
  again at once (`convex/shared/liveRescore.ts`), and the first tick with no match live clears every
  row. A change that stores scores never reads the row.
- Points overrides (#32): a commissioner's override of one player's points in one locked match is a
  row in `pointsOverrides`, a second replacing the first, and it rescores that gameweek
  (`convex/table/pointsOverrides.ts`). His override of one team's total in one gameweek (#903) is a
  row a league, gameweek and team in `teamOverrides`, standing over the player overrides and any
  later correction (`convex/table/teamOverrides.ts`).
- Fixture edits (#1208): a commissioner's edit of a gameweek not yet begun is a row a league and
  gameweek in `fixtureEdits`, held while the gameweek still draws as it did when edited; a change
  that redraws it replaces them, and once it begins it is stored as edited
  (`convex/table/fixtureEdits.ts`).
- Awards (#2711, #2678): each is a row in `awards`, given once from the gameweeks just stored final
  (`convex/table/awards.ts`) and Mailed once: Manager of the Month a row a league and month, Player
  of the Season a row a league, season and winner, counted a gameweek a scheduled run so a season of
  match records stays inside Convex's read limits (`convex/table/playerOfTheSeason.ts`).
- Season totals: each player's stats for a season in one competition are a row in
  `playerSeasonStats`, kept in step as each match record is written (`convex/stats/seasonStats.ts`).
  Each match record names its competition and season too, so his card, totals, points and stars read
  only the season they need (`playerRecords`, `convex/stats/seasonRecords.ts`; S20.42); stars add
  last season's until this one fills their window. Scouting's list reads
  `scoutingPlayers` (#1559), one row a player copying his `players` row, his positions and his
  newest season's totals, so it sorts by any stat reading one row a player
  (`convex/scouting/scoutingPlayers.ts`).
- Stars (#11): each player's points per match under each role he is rated for, and his stars for
  each, are a row in `playerRoleStars`, one a player with a counted match, so no read prices every
  player under every role. A match's lock sets its players' rows afresh and ranks everyone again;
  a version of the site's scoring taking effect does every player's. A player gone from the
  Premier League keeps his row while a squad in any league holds him
  (`convex/stars/starsRefresh.ts`). Each bench player's stars at a league's deadline, with the
  lineup's men, clubs and positions then, are a row a league, gameweek and team in
  `deadlineStars`, so scoring the gameweek again never moves an auto-sub's role
  (`convex/stars/deadlineStars.ts`).
- Season points (#525): each player's base points in a season of one competition, summed at every
  position, are a row in `playerSeasonPoints`, set afresh from his records just after a record
  write changes what one counts or a played match leaves the feed or moves gameweek, so Scouting lists every player's
  without pricing a season of records; it picks his main position and puts the league's overrides
  in on each read (`convex/stats/seasonPoints.ts`). A deployment whose season totals show a played
  match but no row starts the rebuild by itself at the next football sync or record write
  (`convex/stats/seasonPointsQueue.ts`); a match move never stops the sync
  (`convex/stats/seasonPointsMoves.ts`).
- The stat race (#800): each team's season stats, counting only its starters and the bench players
  who came on, are a row in `teamSeasonStats`, the sum of its rows in `teamGameweekStats`, one a
  team and final gameweek, kept so a gameweek reopened takes away what it added. A match's lock
  adds in each league's newly final gameweeks, one a run (`convex/stats/teamSeasonStats.ts`); the
  race reads them through `convex/stats/teamSeasonTotals.ts`.
- The shortlist (#374): each team's own list of players for the season, a row each in
  `shortlistPlayers` by FPL's `code`, read and changed only by its manager
  (`convex/scouting/shortlist.ts`).
- The draft queue and do-not-draft list (#1092): each team's, one row in `draftLists` holding both
  as lists of FPL's `code`, the queue in its order, read and changed only by its manager
  (`convex/draft/draftLists.ts`).
- Trades (#383): each offer still open or in review is a row in `tradeOffers`, with any draft picks
  in it (#1096) and who reviews it once accepted; one that closes, goes through or is blocked
  leaves the table, and Mail and the squad moves it files say what happened. One that ended
  without going through is kept as it was made, with when and why, in `closedTradeOffers`
  (`convex/trades/`).
- Waivers (#1197, #1198): each player on waivers in a league is a row in `waiverPlayers`, by FPL's
  `code`, with when a run may first take him; a player no team holds and with no row is a free
  agent. A manager's pending claims, in his order, are rows in `waiverClaims`, gone once a run
  tries them. A league's order between runs and its last run are one row in `waiverOrders`, and
  the order it starts from after its commissioner changes the order type one row in
  `waiverStarts` (#1200; the switch in `orderSwitch.ts`, #2773) (`convex/waivers/`). Run waivers
  now runs a league's claims at once (`waiverRunNow.ts`, S08.31).
- Scouts (#375): each time a team sends a scout to a player is a row in `scouts`, kept for good so
  its report stays readable with its date, read only by its manager; Claude writes the report
  (`convex/scouting/scouts.ts`, `convex/scouting/scoutReports.ts`).
- Recaps (#387): League home's weekly recap is a row a league and gameweek in `recaps`, written by
  Claude from facts once every match of the gameweek is final, and never rewritten
  (`convex/home/recaps.ts`).
- Availability (spec/06): the admin's say over the feed's, out, doubtful or available, is a row a
  player in `availabilitySettings`, by his `code`, apart from `players` so no feed read touches
  it; clearing it deletes the row (`convex/availability/availability.ts`). Every screen reads whether
  he can play, and the feed's reason, through `flagOf` (`convex/shared/playerAvailability.ts`).
- Past seasons (S20.40): the same rows as this season's, their clubs, men and matches held as
  dropped, as is a man of this season's matches who has left since. The last one's points, off
  `playerSeasonPoints`, are what the draft and Scouting go by until this season's first match is
  priced (`lastPricedSeason`, `convex/stats/seasonPoints.ts`), and a season is priced as a past one
  once the next one's matches are held (`afterSeasonMoved`, `convex/football/matches/afterFootballSync.ts`).
  Each starter's match record keeps where he lined up (`formationPlace`), read off his side's
  starters, so the balance lab (#843) backtests a draft patch on the past seasons' starts, each in
  the slot he played, and saves nothing.
- Club data beside the feed's: each club's colours and shirt pattern, set by the admin (#838), are a
  row in `clubColours`; a club's points total in a season's Premier League table, which the admin
  sets for a deduction (#898), a row in `clubPointsOverrides` (`convex/football/competitionTable/clubPointsOverrides.ts`); both by the club's `code`. Each
  player's number at his club (#13) is on his `players` row, from Sportmonks' squads (#1427).
- Team colours (#2797): a team's one to three colours, from the palette of 16 in
  `convex/shared/teamColours.ts`, are a field on its `teams` row, a new team starting on two at
  random and its manager or the admin setting them (`setColours`, `convex/leagues/teamSettings.ts`).
- Feedback (#357): each message to the admin is a row in `feedback`, kept for him to read on his
  dashboard (`convex/feedback/feedback.ts`).
- Each person's time zone, as their browser last named it, is a row in `timeZones` by email, so
  what they read tells time in it (#442, `convex/signIn/timeZone.ts`).
- Your account (spec/25): each person's display name, once it differs from the start of their email,
  is a row in `displayNames` (`convex/signIn/displayName.ts`), read by every feature through
  `convex/shared/displayNames.ts`; each email they switched off a row in `emailsOff`
  (`convex/signIn/emailSwitches.ts`, S25.4); each ask to change their email a row in
  `emailChanges` until its link ends (`convex/signIn/emailChange.ts`). Every saved place holding a
  person by email is listed once, in `convex/signIn/emailMove.ts`, which moves them to a new address
  (S25.6, S25.7); deleting an account (`convex/signIn/deleteAccount.ts`, S25.8 to S25.10) leaves his
  leagues and erases his email from those places (`convex/signIn/emailErase.ts`, S25.11), each
  then holding `ERASED_EMAIL` (`convex/shared/siteMark.ts`), which a letter reads as Caretaker.
- The Guide (spec/23): its sections and entries are rows in `guideSections` and `guideEntries`, an
  entry's text apart in `guideEntryTexts` so the list reads titles alone and the text loads as it
  is opened (#2779, `convex/guide/entryTexts.ts`), and the admin's edit to a formation's entry a row
  in `guideFormationEntries` (`convex/guide/`).
- Changing a saved shape (#147): a shape only widens in place, a field added optional, as
  every deployment's rows must still pass the schema on the next push. To narrow or rename one:
  widen it, run a backfill `internalMutation` on each deployment, then narrow it. A pull request
  may do it in one step only while no deployment holds such rows, and its Merge danger says which
  case applies. Never delete rows or turn off schema validation to get a push through.

## Where code lives

The homes the folder pass set (29 Oct 2026), so new code has one place to go:

- The Forge kit: the files `.studio/kit.json` lists (hook helpers and checks every Forge project shares)
  are copies from the private `cBallGitWork/forge` repository, pinned to the commit it names.
  Change them there and copy the kit in again (`node bin/copy-kit.mjs <this checkout>` in Forge);
  `scripts/studio-kit.mjs`, in verify, fails a copy edited here (11 Nov 2026). The QA panel is kit
  (`/qa-panel`, the `qa-tester` agent, `scripts/qa-walk.mjs`, forge#27; Craig, 16 Nov 2026); this
  project's own panel, its start command, personas and jobs, is `.studio/qa-panel.json`. knip skips
  `scripts/qa-walk.mjs`, whose tests are Forge's. So are the `cto`, `backend-engineer` and
  `devops-engineer` agents, read-only reviews of go-live readiness, the server code and how it ships
  (Craig, 17 Nov 2026: "Keep them"; #2542). Spark, Forge's bug hunt, is kit too
  (forge#93; Craig, 8 Dec 2026): `scripts/cortana.mjs` calls one public function on the dev
  deployment `.studio/spark.json` names, and no other, as a run's throwaway account or signed out;
  `scripts/sightings.mjs` checks each find's shape; knip skips both and `spark-secrets.mjs`, whose
  tests are Forge's. A run's accounts are `convex/e2e/spark.ts`'s, behind the test-only setting like
  the seed; its logs are in `.spark/`, which git ignores.
  `/pitch`, the design flow for the UI overhaul, is kit (forge#109; 1 Jan 2027): its seven `pitch-*`
  agents, and `scripts/design-lint.mjs` with `scripts/design-page.mjs`, which take their rules from
  `.studio/design.json`; this project's half is that file and `docs/design/pitch/` (page sheets,
  sample data, Craig's words). `/design` keeps its own lint, `scripts/design/lint.mjs`, until it is
  retired: each skill runs its own. Fireteam, the playtesters, is kit too (`/fireteam`, the
  `fireteam-player` and `fireteam-checker` agents, `scripts/fireteam*.mjs`; forge#108). knip skips
  `design-lint.mjs`, `design-page.mjs` and `fireteam-parts.mjs`, whose tests are Forge's.
  Craig's shared skills (`grill`, `deepen`, `refactor`, `retro`, `verify`, `wait-what`, `handover`,
  `regression-pack`) are kit too (forge#83), so cloud runs and builds, which can't reach the private repo,
  read the same copy as his sessions; what differs here is `.studio/skills.md`. knip skips
  `scripts/regression-pack.mjs`, whose tests are Forge's: this project has no pack yet, so nothing runs it.
  The kit's one deny list, `.studio/deny.json`, must sit in `.claude/settings.json`'s, which the kit check
  enforces (forge#85).

- `src/shared/`: non-visual code every screen uses: the hooks (`useEscapeCloses.ts`: Escape closes a
  panel as its cross does, #2312), refusal handling, the common words.
  The common words sit in `words.ts` and, by job, four sub-folders' `words.ts` (#2232):
  `when/` (times and days, countdowns, gameweeks, seasons), `match/` (a match's sides, score and
  clock, results and form, commentary), `controls/` (Cancel and Delete, the stepper and folding
  glyphs, Back, sortable column heads) and `trade/` (a trade offer, on Trades and in Mail's offer
  letter, #2970); the Guide's loading and empty words, which its page and the admin's Guide tab
  both say, are `guideWords.ts`.
- `src/ui/`: `docs/design/plate.md`'s controls and panel parts that no feature owns. It imports only
  `src/shared/` and convex's pure modules. Among them `AskToRun.tsx`, asking to run a league with no
  commissioner, for Mail and Home alike; `ManagerName.tsx`, the display name under a team's name
  (S25.12); `GuideTerm.tsx`, hover help opening a Guide entry (S23.11); and a trade's
  `OfferParts.tsx` and `TradedPlayer.tsx`, which Trades and Mail share. Its sub-folders: `pitch/`,
  the pitch's drawing, shirts and lines (#1948), and `match/`, a match's points breakdown and its
  played state (#3716).
- Code one feature owns but others import stays with its owner: `src/matchup/MatchupLink.tsx`,
  `src/leagues/LeagueLinks.tsx`, `src/mail/DateBlock.tsx`.
- `src/rules/`: the editing kit the two rules screens share, League settings (`src/leagueSettings/`)
  and Player scoring (`src/scoring/`): a part's edits and its save (`rulesEdits.ts`), a box left
  blank (`blank.ts`), `NumberBox.tsx`, `SaveBar.tsx`, and their words and preview.
- `src/frame/menu.ts`: the top menu, its sections' tabs and the sections' paths (`HOME_PATH`,
  `MY_TEAM_PATH` and the rest); a feature's `paths.ts` builds its own pages' paths from them.
- `src/app/`: how the app starts. `src/routes/`: the routes and the router, the league pages in
  `leaguePages.tsx`, the admin dashboard's tabs in `adminPages.tsx`, and Feedback and the Guide,
  reached from the top bar on either frame, in `sitePages.tsx`. `src/`'s top level
  keeps only `main.tsx` and `styles.css`. The tokens stay in `styles.css`; a screen's own long
  utilities sit beside it and `styles.css` imports them (the pitch's, `src/ui/pitch/pitch.css`, 31 Oct 2026),
  as it does the controls' shared styles (`src/ui/controls.css`: the action, keys, boxes, the tick well, the radio well).
- `convex/schema/`: the schema's tables, one file per feature, imported only by `convex/schema.ts`.
  The football data, the site's own tables and Sportmonks' reads beside them, is `footballData.ts`.
  `convex/stars/`: stars, which role suits a player (#11): the rating, its stored rows and their
  refresh, the reads, the role a player dropped into a slot starts on, and each
  deadline's kept copy that picks an auto-sub's role.
  `convex/gameweekScorer/`: the gameweek scorer.
  `convex/draft/`: the draft (spec/04): the snake order, and which players a pick may take (#1088);
  the draft settings' limits and kinds, and the commissioner's draft order (#1087); the admin's
  ranking, its file read and checked and the one row it is stored as (#1093); the draft's row,
  its start date, start and read, and the order drawn at random (#1089); a manager's pick (#1090);
  each team's queue and do-not-draft list (#1092); and the live room's clock, pause, timeouts,
  auto-pick, board and letters.
- The feed adapter: `convex/football/feed/`, Sportmonks' (#1391), with each feed's interval
  (`feedSchedule.ts`) and the matches a read is due for (`dueMatches.ts`).
- A real competition's table (#50, #898, #899): `convex/football/competitionTable/`, the table from
  Sportmonks' standings (S18.2), its lines per competition (`tableLines.ts`), the admin's totals (`clubPointsOverrides.ts`), the section's table
  (`standings.ts`) and each round's first kickoff (`rounds.ts`).
- A real competition's clubs: `convex/football/clubs/`, their players (`players.ts`), kits and colours
  (`clubKits.ts`, `clubColours.ts`) and a club's page (`clubPage.ts`, `clubFixtures.ts`).
- A real competition's matches: `convex/football/matches/`, the `Football` seam (`football.ts`) and
  its one writer (`footballRows.ts`), the marking of rows the feed no longer sends
  (`droppedRows.ts`), the held matches (`fixtures.ts`), each match's scores, team
  sheets, team stats and commentary, and what a sync's rows set off (`afterFootballSync.ts`).
- A gameweek played or ended in test mode (S20.46 to S20.48, S20.50): the admin's buttons in
  `convex/admin/testGameweek.ts` and `src/admin/testGameweek/`; the run in `convex/e2e/`
  (`startGameweek.ts` starts it, `gameweekRun.ts` takes its steps, `matchSteps.ts` plays a match,
  `recording.ts` reads last season's); and `convex/shared/testGameweeks.ts`, which whatever writes a
  match asks first, so the real feed can't change it.
- Every other feature folder, one job each. Server (`convex/`): `admin` (the feeds page, run logs,
  failure emails, a league job's failure email in `leagueJobEmails.ts`, platform settings, and
  staging's test mode panel in `testMode.ts`, S20.24 to S20.26, and its test leagues in
  `testLeague.ts`, S20.27, S20.28), `availability` (a player's availability, #1211), `balanceLab`
  (the rule balance lab, #843), `e2e` (test-only functions, every one internal and refused unless
  the deployment carries `E2E_FUNCTIONS_ON`, which a release refuses on live; S20.17, #2519;
  the setting's one check is `convex/shared/e2eGate.ts`, and who counts as a seeded bot
  `convex/shared/testManagers.ts`),
  `feedback`, `football` (the feeds and what they fill), `gameweeks`
  (deadlines, a league's gameweeks, the scoring start), `guide` (the Guide's sections and entries,
  its formation entries following the formations list, spec/23; an entry's text read only as it is
  opened, `entryTexts.ts`, #2779; its search, `guideSearch.ts`; Claude's first draft of the entries,
  `firstEntries.ts`), `heartbeats` (Healthchecks pings and the
  lead's wake-up), `home` (League home: the glance, matchday, news, recaps and the Calendar), `joining`, `leagues`,
  `lineup` (a team's lineup: its pitch, roles, instructions, saved plans and auto-subs), `mail`
  (letters, each ending with its one link, `letterLinks.ts`, S16.2; Needs you, `needsYou.ts`; the
  deadline letter, `deadlineLetter.ts`, S16.5), `match` (one Premier League match's page), `matchup`, `migrations` (the one-offs run by hand on
  each deployment, `npx convex run migrations/<file>:<name>`, each deleted once every deployment
  has run it, #1581), `outbound` (what leaves the app: email
  through Resend, Claude, the deployment's settings, and `outsideWorld.ts`'s one e2e address for
  every outside call, #2288), `playerCard`, `positions`, `release` (what any open tab asks the server: its version
  for the Reload bar, S12.13, and its time for countdowns, S05.50; and what holds the morning's
  move up to live, `releaseHolds.ts`, S20.33), `rules` (a league's rules: its settings, their checks, history
  and locks), `scoring` (the site's scoring set, its versions and patches, and a team's points),
  `scouting` (the players list, compare, shortlist, scouts and the stat race), `shared` (helpers
  every feature uses; the competitions' ids, `competitions.ts`; display names, `displayNames.ts`),
  `signIn` (sign-in, with `nextPath.ts`, the address a sign-in link leads back to, #2312, and Your
  account, spec/25: the display name, the email switches, changing and moving an email, deleting
  an account), `squads` (a team's squad: its limits, numbers and transactions),
  `stats` (match records and their totals), `table` (the table, its fixtures, final scores,
  points overrides and awards), `trades` (#383) and `waivers` (waivers and free agents, #1197; a
  switch of the order's type in `orderSwitch.ts`, #2773; Run waivers now in `waiverRunNow.ts`,
  S08.31). Screens (`src/`): `account` (the Account page, spec/25), `admin` (the admin's
  dashboard, its Feeds tab in `feedsTab/` (#3652), its Positions tab in `positionsTab/` (#3636), its Guide tab in `guideTab/`, S23.13, its Dubious goals tab in `dubiousGoalsTab/`, spec/24, and test mode's panels, the test leagues' in `testLeague/`
  and the played gameweek's in `testGameweek/`), `competition` (the Football section, a club's
  page, a match's page and the competition's table), `draft` (the draft
  room), `feedback`, `gameweeks` (the Commissioner section's Gameweeks tab, #74, S12.18, with its
  Waivers panel, S08.31), `guide` (the Guide page, its link and where hover help opens, spec/23),
  `home` (League home, its news and its Calendar tab), `joining`, `leagues`, `leagueSettings`
  (League settings), `mail` (with `letterLinks.ts`, where a letter's link opens), `matchup` (with
  its Stats view, S10.14), `myTeam` (squad, tactics and waiver claims in `claims/`), `patches` (patch notes, the banner, the lab's report), `playerCard`,
  `scoring` (Player scoring), `scouting` (with `shortlist/` and `scouts/`),
  `signIn`, `squads` (a league's squads, #31), `table` (the table, fixtures, cup and the Scoring tab) and `trades`
  (offers, #383).
- `qa/` (#2847): the QA team's manual regression pack, outside the app's code. Its CSV is the
  source of truth, plain text that diffs: a case is changed in the CSV and the `.xlsx` re-exported
  from it in the same commit, never edited on its own (#2849): `npm run qa:xlsx`
  (`scripts/qa-pack.mjs`) writes it, and `npm run check:rules` fails when the two differ (#3107).
- The score checker (`scripts/score-checker.mjs`, its working in `scripts/score-checker/`) is a second scorer:
  it works each final gameweek out again from `spec/` and names any saved score that differs
  (Craig, 23 Dec 2026: "Yes, build it", before the bots play staging's season). It imports nothing of
  `convex/`, which its tests hold it to, so the rules are written in it a second time on purpose: a
  shared module would share its mistakes. It only reads, by hand, never on the site.
- A run that needs a real Convex server starts its own: `node scripts/throwaway-convex.mjs <command...>`
  runs the command against Convex's open-source server on that machine, one pinned version with this
  checkout's `convex/` on it, and deletes it after (S20.17, #2320). A headless build may run `node` but not
  `docker`, `curl` or a command with a setting in front of it, so a build starts one this way and no other. The
  downloaded server, not Convex's Docker image: on GitHub's runner it starts in 0.2 seconds against 0.4, and
  downloads in 2.3 against a 4.3 second pull (24 Dec 2026). The app is on it 4 to 8 seconds later.
- `convex/table/` keeps its name, because the browser and the scheduler call its functions.
- Where a screen's feature and its server split their jobs differently, they have different names
  (rule 1 holds for every other feature):

  | Screens (`src/`) | Server (`convex/`) |
  |---|---|
  | `src/myTeam` | `convex/lineup` and `convex/squads` |
  | `src/myTeam/claims` | `convex/waivers` |
  | `src/account` | `convex/signIn` |
  | `src/patches` (the lab's report) | `convex/balanceLab` |
  | `src/leagueSettings` | `convex/rules` |
  | `src/patches` | `convex/scoring/patch*` (`patchChanges.ts`, `patchKickoffs.ts`, `patchNotes.ts`) |
  | `src/competition` | `convex/football` and `convex/match` |
- Sub-folders: past about 12 files, a job with its own files and name gets a sub-folder
  (`src/frame/topBar/`, `src/myTeam/header/`, `src/myTeam/squad/`, `src/myTeam/tactics/`,
  `src/scouting/shortlist/`, `src/scouting/scouts/`, `src/myTeam/claims/`, `src/admin/guideTab/`,
  `src/admin/clubsTab/`, `src/admin/matchesTab/`, `src/admin/dubiousGoalsTab/`, `src/admin/settingsTab/`, `src/admin/testTab/`,
  `src/admin/testLeague/`, `src/admin/testGameweek/`, `src/admin/feedsTab/`, `src/admin/positionsTab/`,
  `src/leagueSettings/handOn/` and `src/leagueSettings/stepDown/` (the League tab's Hand the league on
  and Step down words), `src/ui/pitch/`, `src/ui/match/`,
  `src/shared/when/`, `src/shared/match/`, `src/shared/controls/` (#2232) and `src/shared/trade/`,
  and inside Tactics the pitch's drawing in `pitch/`, the formation window
  in `formationWindow/` and its panels in `widgets/`, 1 Nov 2026, the role card in `roleCard/`, and a classic
  league's Tactics in `classic/`, 25 Dec 2026). A folder over 12 that is one job, or whose
  tests mirror its sources, stays flat.

**The rules**, from how the folder pass left the code (29 Oct 2026, counts from `find src convex`):

1. One name per feature, the same in `src/`, `convex/`, `tests/src/` and `tests/convex/`
   (`playerCard`). Folders are camelCase, no hyphens; a component is `PascalCase.tsx`, anything
   else `camelCase.ts`.
2. A feature folder's parts carry fixed names: the screen `<Name>Page.tsx`; `seam.ts`, what the
   screen reads and does, so tests can stand in; `live<Feature>.ts`, the Convex side of the seam;
   `preview.ts`, its stand-in data for previews and tests; `paths.ts`, its pages' paths beyond its
   section's own in `src/frame/menu.ts`; `words.ts`, everything it says (what the server says, a
   letter or a refusal, in convex's `*Words.ts`; both read for the words tests by
   `tests/support/wordsFiles.ts`). The server's numbers sit
   in `convex/<feature>/<name>Limits.ts`, which `words.ts` imports, never retypes. A sub-folder
   uses the same names (27 `words.ts`, 22 `seam.ts`, 21 `preview.ts` and 16 `paths.ts` on
   8 Nov 2026, the sub-folders `src/myTeam/tactics/` and `src/scouting/shortlist/` among them).
3. The top level holds only entry files: `src/` keeps `main.tsx` and `styles.css`; `convex/` keeps
   `auth.config.ts`, `auth.ts`, `crons.ts`, `http.ts`, `process.d.ts` and `schema.ts`.
4. Imports run one way: a feature, then `src/ui/`, then `src/shared/`, then convex's pure modules.
   A feature imports another only through what that one offers others, never its insides: its
   Link component, its seam's types, its `paths.ts`, its `live<Feature>.ts` (into another's
   `live<Feature>.ts`, or `src/app/liveApp.tsx`, which joins them) and its `preview.ts` (into
   another's `preview.ts`). A `words.ts` never re-exports another feature's words: words two
   features say move to `src/shared/words.ts`, or the `when/`, `match/` or `controls/` one
   beside it that fits their job (#1330, #2232). Only `convex/schema.ts` imports a
   `convex/schema/` file. `tests/src/featureImports.test.ts` holds all three, with the imports
   still to move on lists that only shrink (#1581, #1815). No import cycles
   (`tests/convex/importCycles.test.ts`).
5. Something two features use stays with its owner; at the third, it moves to `shared/` or `ui/`.
   `tests/src/featureImports.test.ts` counts the features importing each file, in `src/` and
   in `convex/`, with the files still to move on a list that only shrinks (#1815).
   `tests/convex/oneHome.test.ts` fails a type, a function body of 3 or more lines or an object of
   only literals written in 3 or more files under `convex/`, and a test restating a value a
   `tests/support/` harness exports, with today's copies on lists that only shrink (#1813).
6. A file stops at 300 lines and is split along a seam; a folder in `src/` past about 12 files
   gets a sub-folder (above). `convex/` stays flat, one folder per feature however many files
   it holds (`convex/scouting` keeps the jobs `src/scouting` splits into sub-folders): the browser
   and the scheduler call its functions by path, so a move leaves re-exports behind (rule 8).
7. A test mirrors its source's path; setup two test files share lives in `tests/support/convex/`
   or `tests/support/src/`, by feature (`tests/convex/testTwins.test.ts`).
8. Moving a Convex file whose functions the browser or the scheduler call keeps a thin re-export at
   the old path (`docs/REFACTORING.md`, "Function paths").
9. The server's folders have layers, and new code imports down them, never up: the feed
   (`convex/football/feed/`), then football data and stats
   (`football`, `gameweeks`, `positions`, `stats`), then scoring (`scoring`, `gameweekScorer`),
   then the league's features (`lineup`, `squads`, `draft`, `waivers`, `trades`, `table` and the
   rest), then the screens' reads (`home`, `playerCard`, `scouting`, `match`, `matchup`). `shared`
   sits under them all. What a football sync's rows set off in the layers above, the deadlines,
   season points, a waiting patch, waivers and Scouting, runs from one home,
   `convex/football/matches/afterFootballSync.ts`, which a feed adapter writing the site's tables calls
   instead of naming those features (#1581). Today's imports up the layers stay until each moves
   (#1581's 11 Nov count: 56 folder pairs import each other).

## With the first code

Craig's picks from the guide videos (16 Oct 2026; [docs/research/guide-videos.md](docs/research/guide-videos.md)),
meant to land with the first code; the ones still open are tracked in issues, linked below:

- [x] **Verify gate**: retired as a Stop hook on 2 Nov 2026 (`docs/PLAN.md`); CI runs
      `npm run verify` on every pull request and the `main` ruleset requires it. A `/verify` skill
      runs the local gate and reports the count (epl-draft's;
      [what it runs](.studio/skills.md)). Since 17 Nov 2026 a lighter Stop hook, Forge's
      `quick_check.py`, runs `npm run typecheck && npm run lint` (about 18 seconds, `.studio/project.json`)
      when a turn changed the work, and sends Claude back on a failure. It runs only in sessions, never on
      GitHub's runners (Craig, 17 Nov 2026: "Only sessions I watch"; #2548). It is not the gate, which stays CI's `npm run verify`.
- [x] **Line ceiling**: a note when a file passes 250 and 300 lines (epl-draft's
      `.claude/hooks/line_ceiling.sh`, landed as `line_ceiling.py`).
- [x] **UI rules by path**: `docs/design/plate.md`'s "Never" list in `.claude/rules/` so it loads
      only when screen files are touched, and a UI verifier agent that shoots a screen at 1440
      (390 when asked) and looks (epl-draft's `ui-verifier`). Landed as `.claude/rules/ui.md` and
      `.claude/agents/ui-verifier.md` (#19).
- [x] **MCPs**: Convex, with the Convex test above, its `envSet` and `envRemove` tools off (`.mcp.json`) so no session changes a deployment's settings. Playwright's was dropped (4 Nov 2026): nothing used it, as `ui-verifier` and `/design` shoot through `scripts/shoot.mjs` and `scripts/design/shoot-board.mjs`.
- [x] **The reviewer in CI** (#162): `.github/workflows/review.yml` runs `pr-reviewer` on every
      pull request and posts its verdict as a comment, and the merge waits for it to land
      (`.github/workflows/review-gate.yml`). Their headers hold the live rules.
- [x] **`env.example`** from the services above.
- [x] **One-command start**: clone, fill the env, run one command; docs/setup.md says how
      (`docs/PHILOSOPHY.md`, *Knowledge Is Shared*).
- [ ] **Bug hunts as we go**: the hunt over scoring, deadlines and the round robin done (#165);
      not yet a hunt scoped to each feature as it lands, or a full one (split by area, a skeptic
      per finding, a token budget) at the mini beta.
- [ ] **One design skill tested** (#163): Impeccable or the Taste skill run once against R3·1,
      kept only if it beats what we have.
- [ ] After a few build sessions: `/fewer-permission-prompts` to pre-approve safe commands (#164).
