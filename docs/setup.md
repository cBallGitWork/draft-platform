# Setting up

**Contents:** [Start](#start) · [The live site](#the-live-site) · [Staging](#staging) ·
[Restoring saved data](#restoring-saved-data) · [The fresh start](#the-fresh-start) ·
[One-off runs](#one-off-runs)

How to get the app running locally, and how the live site is set up. The project's own docs are
[SPEC.md](../SPEC.md), [ARCHITECTURE.md](../ARCHITECTURE.md) and [CLAUDE.md](../CLAUDE.md).

## Start

You need:

1. Node 24.
2. Membership of the Convex team `craigdavidball14`: `npm run setup` is hardcoded to it.
3. A Resend account and its API key.

To run the gates (`npm run verify`, `npm run smoke`) and ship: python3 and git, jq at /usr/bin/jq
(built into macOS 15+; the hook tests call that path), Google Chrome (local smoke and screenshots)
and the gh CLI signed in to the repo.

Clone, then:

```
npm install && npm run setup && npm run dev
```

`npm run setup` runs once, in a terminal you can type in: it signs you in to Convex (accept its
terms when asked), gives you your own cloud dev deployment of the `draft-platform` project and
writes `.env.local` (`env.example` says what lands there). A plain first `npm run dev` can land
on a deployment on your own machine instead, which proves nothing about Convex's servers.

After pulling a change to `package-lock.json`, run `npm ci`.

The hooks deny a commit, pull request, issue or comment naming a word on Craig's private list,
kept outside the repo at `~/.claude/private-words.txt`, one per line. A Claude Code cloud
environment has no such file: put the words in its settings as the environment variable
`DRAFT_PRIVATE_WORDS_LIST` (one per line or comma-separated). With neither, nothing is checked and
the hooks say so on every commit or pull request.

`npm run dev` pushes the Convex functions to your dev deployment, keeps pushing as they change,
and starts the app at <http://localhost:5173>: the sign-in page.

Sign-in needs five settings on the deployment (JWT_PRIVATE_KEY, JWKS, SITE_URL, ADMIN_EMAIL,
AUTH_RESEND_KEY), set once from the checkout `npm run setup` ran
in (its `.env.local` names your dev deployment):

- `npx @convex-dev/auth --web-server-url http://localhost:5173` sets Convex Auth's keys and
  `SITE_URL`, where the emailed links point. It then offers its code, which `convex/` already
  holds: it edits no file that exists, so answer yes to each "Ready to continue?", and
  `git status` should show nothing changed after.
- `npx convex env set ADMIN_EMAIL` names the admin, and `npx convex env set AUTH_RESEND_KEY`
  holds Resend's API key: pipe each value in, so it stays out of your shell history. Until there
  is a sending domain, mail comes from Resend's test sender (`onboarding@resend.dev`, used
  wherever the deployment has no `EMAIL_FROM`, `convex/outbound/sender.ts`), which reaches only
  the Resend account's own address, so `ADMIN_EMAIL` must be that address and no one else gets a
  link yet.

The admin can sign in at once; anyone else is put on the allowed list first:
`npx convex run signIn/allowedEmails:add '{"email":"someone@example.com"}'`.

The admin creates a league from **Create a league** on the leagues page; its commissioner is
let sign in, and sent a link if they have no account. A commissioner adds managers from
**Invites and join requests** on the league's row of the leagues page, and removes one from its
**Teams** panel; a manager leaves from the foot of the top bar's league list. Renaming teams, the
maximum and the co-commissioner have no screen yet, so they are run from the CLI as the person
allowed to, by their `_id` in the `users` table (without `--identity` the server refuses), as
removing a manager still can be:
`npx convex run leagues/teamLeaving:removeManager '{"leagueId":"…","teamId":"…"}' --identity '{"subject":"<their _id>|cli"}'`.
The admin alone names a team's manager directly, the same way with the admin's `_id`:
`npx convex run leagues/teams:addManager '{"leagueId":"…","email":"someone@example.com"}' --identity '{"subject":"<admin's _id>|cli"}'`
(add `"teamId"` to hand them a vacated team).
A Premier League club's points deduction is set on the League points panel of the admin
dashboard's **Clubs** tab: the admin sets the club's total points this season, and **Go back**
returns it to Sportmonks' own total.

The admin moves a match to another gameweek on his dashboard's Move a match panel, which also
lists his moves. From the command line he moves it by the match's `code`, the same way, and `"gameweek":null` clears the move, back to the gameweek its kickoff
makes; it answers with any deadline warnings, and `gameweeks/matchMoves:log` lists his moves:
`npx convex run gameweeks/matchMoves:move '{"fixtureCode":121,"gameweek":15}' --identity '{"subject":"<admin's _id>|cli"}'`.

To see the screens without signing in, add `?preview=` to the address: `manager` (in two leagues),
`commissioner` (running them), `newcomer` (in none), `admin` (seeing every league) or `visitor`
(dev server only, with made-up figures). `npx vite` starts the app alone, without touching Convex,
and then only the previews work.

`npm run verify` runs the local gate; the [skills' facts](../.studio/skills.md), under Verify, list
what it checks and what CI runs besides.

The app is in `src/` and the server in `convex/`, one folder per feature in each. The tests are in
`tests/`, mirroring them (`tests/convex/`, `tests/src/`, `tests/scripts/`), with the shared
harnesses and recorded feeds in `tests/support/` and the browser smoke suite in `tests/smoke/`;
the hooks' own checks are in `.claude/hooks/tests/`.

## The live site

The live site is `https://fantasydraftmanager.net`, on its own production database in the same
Convex project, with sign-in links sent from `signin@fantasydraftmanager.net`
([spec/20](../spec/20-going-live.md)).

Craig's four steps, once, before the setup command:

1. **Buy the domain** `fantasydraftmanager.net` in Vercel (Domains, then Buy), on the account
   the site will live in. The command puts Resend's records in Vercel's DNS, so a domain bought
   elsewhere needs its records added there by hand instead: say so before running it.
2. **Log in to Convex and Vercel** in a terminal in this checkout: `npx convex login` (done already
   if `npm run setup` ran here) and `npx vercel login`. The gh CLI is signed in already (Start).
3. **Make a Resend API key** at resend.com, under API Keys, with **Full access**: the command adds
   the domain to Resend with it, the live site sends its emails with it, and the after-release
   check reads its received email with it. While there, note the account's receiving address
   from the Receiving tab (`<anything>@<id>.resend.app`): the command asks for it too.
4. **Make the Convex production deploy key** in the Convex dashboard: the `draft-platform`
   project, its Production deployment, then Settings, where the deploy key is generated. Vercel's
   build uses it to put the server code live.

Then, from an up-to-date `main` in the checkout `npm run setup` ran in (its `.env.local` names
the project):

```
npm run setup:live -- --admin-email craig@example.com
```

It asks for the two keys and the receiving address when it needs them, with nothing shown as
they're pasted, and never prints them. Without `--admin-email` it asks for the admin's address.
Each step checks first, and prints one line: `done`, `already done`, or `failed` with why, where
it stops. In order, it:

- makes the live Convex deployment, if Convex can't reach one: it shows what Convex said and asks
  first, since being signed out looks the same;
- sets its five sign-in settings (`JWT_PRIVATE_KEY` and `JWKS` made as `npx @convex-dev/auth`
  makes them, `SITE_URL`, `ADMIN_EMAIL`, `AUTH_RESEND_KEY`) and the sender, `EMAIL_FROM`;
- deploys the server code to it (`npx convex deploy`), if it has none;
- links this checkout to the Vercel project `draft-platform`, making it if needed, and puts the
  deploy key in its production settings, and only there, as `CONVEX_DEPLOY_KEY`;
- adds the domain to the Vercel project;
- adds the domain to Resend (Ireland), puts Resend's DNS records in Vercel's DNS (a record counts
  as there when DNS means it the same: closing dots and capitals aside, an MX record at the same
  priority; one still missing after it is added fails the line, naming it), and asks Resend
  to check them, waiting up to five minutes; DNS can take longer, and then the line says
  `not yet` and the rest still runs;
- runs the player-positions sync once, from Sportmonks (it needs `SPORTMONKS_API_TOKEN` set);
- connects the Vercel project to this GitHub repository, so each merge to `main` goes live and
  Vercel tells GitHub when it has (if Vercel's GitHub app isn't installed on the repository yet,
  this line fails saying so: install it, then run again);
- turns on the project's repository dispatch events, if they're off (Vercel's
  `gitProviderOptions.disableRepositoryDispatchEvents`), since the after-release check starts on
  one: while they were off, no check ran by itself (#512);
- sets the after-release check's two GitHub secrets: `RELEASE_CHECK_EMAIL`, the receiving
  address, which it also puts on the live site's allowed list, and `RELEASE_CHECK_RESEND_KEY`,
  the same Resend key.

It is safe to run again: a second run changes nothing and says every step is already done. What
it reads from and sends to each service: `scripts/live-setup/`. On the live site, anyone but the
admin is let in with `--prod`:
`npx convex run --prod signIn/allowedEmails:add '{"email":"someone@example.com"}'`.

The test account (spec/02) signs in with a secret, so Claude can drive the live site. Set
`TEST_ACCOUNT_EMAIL` and `TEST_ACCOUNT_SECRET` (long and random: `openssl rand -hex 32`) on the
live deployment (the path is off while
either is unset; a new secret ends the old one at once), then make it manager of Alpha's
second team, once (running it again changes nothing):
`npx convex run --prod signIn/testAccount:setUp '{"leagueName":"Alpha","teamNumber":2}'`.
Put the same two, and `TEST_ACCOUNT_CONVEX_URL` (the live deployment's address), in `.env.local`;
`npm run test-account` signs in and saves the session to `.auth/test-account.json` (gitignored).

The lead's wake-up (`convex/heartbeats/leadWake.ts`) runs the build pipeline's lead every half
hour, since GitHub's own schedule drops its passes. It runs on the development deployment,
never the live one, so the live site holds no GitHub token (Craig, 8 Nov 2026), and it asks
GitHub nothing until that deployment has a token. To set one, once: on GitHub, Settings, Developer settings, Fine-grained
tokens, make a token for the account the builds run as (CBHelper180). Its only repository is
`cBallGitWork/draft-platform` and its only permission is **Actions: Read and write**. Then:
`npx convex env set LEAD_WAKE_GITHUB_TOKEN <the token>` from this checkout (no `--prod`), or the
Convex dashboard's development deployment, Settings, Environment Variables. A refused wake-up (an expired
token, say) shows as a failed `wake the lead` run in the Convex dashboard's logs, and, if GitHub's
schedule has dropped too, as Healthchecks' `lead-pass` email after 3 hours with no pass.

## Staging

Every merge to `main` goes to staging, `https://staging.fantasydraftmanager.net`, on the
development deployment; the live site builds from the `release` branch, which `promote.yml`
moves up once a day at 07:00 London ([spec/20](../spec/20-going-live.md), S20.19 to S20.21;
#2464). Set up once:

1. **Claude**: makes the `release` branch on `main`'s newest commit, so live keeps its code;
   then, in the Vercel project, sets the production branch to `release` and adds the domain
   `staging.fantasydraftmanager.net` on the `main` branch.
2. **Craig**: makes the development deploy key in the Convex dashboard: the `draft-platform`
   project, its Development deployment (not Production), then Settings, where the deploy key is
   generated. It starts `dev:`. Then, in this checkout, puts it in Vercel for `main`'s previews
   only, pasting it when asked (it isn't shown):
   `npx vercel env add CONVEX_DEPLOY_KEY preview main`.

Until the key is there, staging's builds stop, saying `CONVEX_DEPLOY_KEY isn't set`, and nothing
moves up to live. A key of the wrong kind stops the build too (`scripts/release.mjs`).

Two jobs on GitHub also read the live deployment: the morning's move, which holds on a league's draft
day or first deadline (S20.33), and the lead, which files the site's feedback as issues (S15.17). Until
**Craig** adds the key, the move warns and checks no league, and no feedback is copied:

1. In the Convex dashboard, the `draft-platform` project's Production deployment, Settings: generate a
   deploy key. It starts `prod:`.
2. `gh secret set CONVEX_LIVE_DEPLOY_KEY --repo cBallGitWork/draft-platform`, pasting it when asked
   (it isn't shown).

Only those two steps get it, and only on `main`.

To move live up by hand, or see what the 07:00 run would do: the Actions tab, `promote`, Run
workflow (tick `dry_run` to only see). To undo a bad release at once, run `promote` by hand
with `back_to` set to the commit live was on before (the `release-before` branch is on it; GitHub
can refuse an older one if a workflow has changed since); then revert the merge on `main`, so the next
move up doesn't bring it back.

To sign in to staging as the admin: `npm run staging`. It opens Chrome already signed in, for 30
days (S20.51). Staging sends no email, so its sign-in page can't send you a link.

To try a league out on staging, signed in there as the admin
([spec/20](../spec/20-going-live.md), S20.27, S20.28):

1. Admin, **Test league**: press **Seed a test league**. It makes seven bots and a team of your own.
2. Switch to it in the top bar and start its draft. The bots pick at once, so it only waits on you.
3. To see what a manager sees, pick a bot in the same panel and press **Sign in as him**, then the
   link. He opens in a new tab, and you stay signed in as yourself in the others.
4. To draft again, use **Reset a league** on the same page.

To play a season through on staging, signed in there as the admin
([spec/20](../spec/20-going-live.md), S20.46 to S20.48, S20.50):

1. Finish the league's draft, then open Admin, **Play a gameweek**, and press **Play the next
   gameweek**. It plays in every league on staging, and the panel says when it is finished. A
   played gameweek can't be undone.
2. Put in bids and change line-ups, then press it again for the one after.
3. For a gameweek already begun, by **Next deadline** or the real clock, press **Full time**: its
   matches end with the scores and stats they have.
4. If it says the gameweek's results aren't loaded yet, load them. If its matches were moved by
   hand and have no real results to load, set that gameweek's deadline to the time now with **Set deadline**,
   then press **Full time**.

## Restoring saved data

The team is on Convex Professional (2 Dec 2026, #2875). Live backs up every day at 08:07 GMT, tables
only, on its **Backup & Restore** page. The spending caps are on the team's Billing page: the hard one
switches off every deployment, live too. Staging switches itself off past its own monthly limit, on
its **Usage Limits** page.

A release that could strand saved data (a table or field removed, or a type narrowed) backs it up
first (`scripts/release.mjs`); one that only adds tables or fields, or widens a type, doesn't, and
its log says it strands nothing. The backup's Vercel
build log says `Backup taken: snapshot <timestamp>`, and Convex keeps it on the production
deployment's **Backup & Restore** page. If the backup fails the release stops, nothing goes live,
and the log says why: check that page and Convex's status, then redeploy from Vercel.

To check a backup restores, put live's onto staging, which replaces staging's data (tested 2 Dec 2026):

1. Staging's **Backup & Restore** page: **Backup Now**, so its own data can come back.
2. **Restore from**: pick Production; on the backup's row menu, **Restore**. Only staging's tables are
   replaced; its code, environment variables, schedules and files stay.
3. Check the `leagues` table on staging holds live's leagues, with the same ids.

To undo such a release with its data:

1. **Backup Now** on that page first: restoring wipes the deployment's data, including whatever
   managers saved since the release.
2. Restore the release's backup, the one named in its build log, from its row's menu, **Restore**.
   Or download it and run `npx convex import --prod --replace <file>.zip`.
3. Revert the release's merge.

Convex refuses a schema the saved data doesn't fit, so the order follows the step it undoes: undo a
narrowing, the only release with a backup of its own (the backup holds what the new schema
dropped), by reverting, then restoring. A widening takes none, since it strands nothing: revert it,
and that revert, a narrowing, takes its own backup first; if data saved since doesn't fit the old
schema, Convex refuses the revert, and that data has to change or go before it can land.

## The fresh start

The move to Sportmonks empties staging, then live, and loads both again
([spec/20](../spec/20-going-live.md), S20.39 to S20.41; #3447). `scripts/fresh-start.mjs` does the
emptying, from this checkout, with nothing to deploy first. Every table has a rule at its top:
emptied, emptied on live only (the leagues), kept, or kept in part. It says which deployment it
has reached, checks that against the site you name, and changes nothing until its name is typed.

1. Before the new code merges, hold live where it is: `gh workflow disable promote.yml`, as Convex
   would refuse the new code while live holds an old row. Then, for live's
   own turn, stop its timed jobs: `npx convex env remove TIMED_JOBS_ON --prod`.
2. Take a backup the same day, into a private folder outside the repo, as it holds people's emails:
   `npx convex export --path <folder>/staging-before.zip`, or for live
   `npx convex export --prod --path <folder>/live-before.zip`. Don't copy the file:
   its date is how the script knows it is today's.
3. **This deletes data for good, but for that backup:**
   `node scripts/fresh-start.mjs empty --site staging --backup <folder>/staging-before.zip`. It
   refuses a backup from another day or another deployment, or one a letter or a setting has
   changed since: take a new one. Staging keeps its leagues, back before their draft: reset each
   one in the test mode panel first. Live's go.
4. `node scripts/fresh-start.mjs check-empty --site staging`, straight after and again just before
   the new code goes on. It counts each table, and fails while one still holds an old row.
5. Staging only: `node scripts/fresh-start.mjs copy-dates --site staging --from <folder>/live-before.zip`
   copies the dates each round began and ended.
6. Before the Sportmonks token goes on, `node scripts/fresh-start.mjs competitions --site staging`
   sets the Premier League on and Scotland off.
7. Staging only, once the new code and the token are on: nothing loads by itself there, as its timed
   jobs are off. Let Sportmonks through (`OUTSIDE_WORLD_ALLOWS`, below), then read the clubs,
   players and fixtures by hand:
   `npx convex run football/feed/sportmonksSync:run '{"trigger":"manual"}'`. Then the
   positions: `npx convex run football/feed/sportmonksPositionsSync:run '{"trigger":"manual"}'`,
   which carries on by itself until every match is read. Check both on the feeds page.
   Live only, once `check-empty` passes and step 6 is done: `gh workflow enable promote.yml`, then
   `gh workflow run promote.yml --ref main` moves it to the new code and turns its timed jobs back
   on. Once that build passes, put the token on (`npx convex env set SPORTMONKS_API_TOKEN --prod`,
   pasted when asked), then run the same two reads with `--prod` after `run` and
   `'{"trigger":"cron"}'` for the first, which sets up the live reads.
8. Both sites, after step 7's reads: load this season's played matches with
   `npx convex run football/feed/sportmonksReload:season '{"competition":8}'` (`--prod` after
   `run` for live). It carries on by itself, ten matches a call, and works out season totals, points
   and stars once at the end; its last log line names any match still not locked. If it stops, run
   the same command again: it carries on from what is held. To stop it, cancel its next step on
   Convex's Schedules page, or load a few first with `'{"competition":8,"atMost":10}'`. On staging,
   `npx convex run football/feed/sportmonksLateStats:run '{"trigger":"manual"}'` then reads
   any match it left, ten a run. On live, run the load straight after the first six-hourly read, or
   leave `TIMED_JOBS_ON` unset until it has finished: the timed late stats would otherwise reach
   some old matches first and date their locks, and so their gameweeks, the day of the load.
9. Both sites, once step 8 has finished: load the past seasons, one at a time and newest first, so a
   man no longer in the league is held under his last club:
   `npx convex run football/feed/sportmonksReload:season '{"competition":8,"season":2025}'`,
   then the same with 2024 (the year each season starts), once 2025's log says `done`. Our plan
   sends none before 2024/25. It stops, carries on and tries a few first just as step 8 does. Nothing of
   this season moves but the stars, which count 2025's matches. The log names any match not locked
   (no late stats read these: run the season again) and, before 2024/25, any card Sportmonks gave to
   no player in the match.
10. Both sites, last: count what was loaded.
   `npx convex run football/feed/sportmonksReloadCheck:run '{"competition":8}'` (`--prod` after
   `run` for live) changes nothing. `ok` must be true and `seasons` must list this season and each one loaded; if not,
   `problems` names each thing missing. On staging, close the door again after.

11. Both sites, after step 10: the [one-off runs](#one-off-runs).

To undo an emptying before new code goes on, put back that site's own backup. Without `--prod` the
command always lands on staging, so live's backup would overwrite staging and leave live empty:

- Staging: `npx convex import --replace-all <folder>/staging-before.zip`.
- Live: `npx convex import --prod --replace-all <folder>/live-before.zip`, then turn the timed jobs
  back on: `npx convex env set TIMED_JOBS_ON on --prod`.

Staging can't reach the outside world: its `OUTSIDE_WORLD_URL` is a dead address, so it emails
nobody. While it loads, `npx convex env set OUTSIDE_WORLD_ALLOWS api.sportmonks.com` lets
Sportmonks alone through. No other name works, so email stays blocked. After, close it:
`npx convex env remove OUTSIDE_WORLD_ALLOWS`. A release refuses a live site that carries either.

## One-off runs

Changes to saved data that ship in the code but do nothing until they are run by hand (#2233). Each
is safe to run again: done already, it changes nothing. Run them in this order, waiting for each to
finish, once the season's gameweeks are loaded, with no scoring patch waiting to take effect (the
scoring ones refuse while one is):

`npx convex run <name>` for staging, `npx convex run --prod <name>` for live.

| Run | What it does | Staging |
|---|---|---|
| `migrations/deadlineDefaultBackfill:moveDeadlinesToDefault` | deadlines on FPL's 90 minutes move to our 15 | none to move |
| `migrations/defaultsUpToDate:bringDefaultsUpToDate` | the defaults a new league copies move off Tuesday 23:00 waivers and get every formation | not run |
| `migrations/everyTieBreak:addEveryTieBreak` | every league, and the defaults, get all three tie-breaks | run 24 Dec 2026 |
| `migrations/teamColoursBackfill:giveTeamsColours` | a team with no colours gets a pair | run 24 Dec 2026 |
| `migrations/letterNameMarks:markOldLetterNames` | names in old letters follow a changed name | none to mark |
| `migrations/gameweekFinalsBackfill:recordFinalGameweeks` | records when each finished gameweek went final | run 24 Dec 2026 |
| `migrations/firstRolesVersion:addRedrawnRoles` | the roles' points go into the site's scoring | run 24 Dec 2026 |
| `migrations/firstRolesVersion:addFirstRuns` | the roles' run arrows go in | run 24 Dec 2026 |
| `migrations/firstInstructionsVersion:addFirstInstructions` | the team instructions' points go in | run 24 Dec 2026 |
| `migrations/firstInstructionsVersion:redrawForSportmonks` | instructions score only what Sportmonks sends | run 24 Dec 2026 |
| `migrations/goalPaysFive:add` | a goal is worth 5 for every outfield man | staging 1 Jan 2027, from gameweek 31; not live |
| `lineup/highLineDropped:dropHighLine` | Hold a high line goes from every league, and who had it gets a Mail | run 24 Dec 2026 |
| `migrations/guideEntryTexts:moveTexts` | Guide entries added before their text had its own table move to it | none to move |
| `leagues/waitingAsksToVotes:everyLeague` | an ask to be commissioner still waiting for the admin becomes a league vote | none waiting |
| `positions/positionSettingsMove:moveToPlatformSettings` | the positions settings move in with the site's other settings | none to move |
| `migrations/guideFirstEntries:addFirstEntries` | the Guide's first entries go in, Tactics included | run 24 Dec 2026; again for Auto-subs' and Free agents' keys (#5101) |
| `migrations/guideDraftedTexts:bringUpToDate` | Guide entries still on old drafted words get today's; one the admin rewrote stays | run 29 Dec 2026; again for "Rules" in three entries (#5101) |

Live has had none of them checked: its turn is the fresh start's last step. Once both sites have run
one, delete its file and its test.

Each scoring run that changes something also rates every player again and prices the past seasons
again, about 50 MB of Convex's monthly reading with two past seasons held (worked out from staging's rows, 24 Dec
2026), so do them once, not one at a time over days.
