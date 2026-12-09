# Manual regression pack

`manual-regression-pack.xlsx` is for the QA team; `manual-regression-pack.csv` is the same cases, for diffs. Columns match the spec-driven pack in https://github.com/cBallGitWork/draft-platform/pull/2567.

The CSV is the source of truth: change it, never the `.xlsx`, then run `npm run qa:xlsx` to remake the `.xlsx` and commit both. `npm run check:rules` fails when the two differ.

- Every case was written by clicking through the site on its preview data (`npx vite`, then `/?preview=manager`, `commissioner` or `admin`), 1 Dec 2026; LV cases on the live site as the test account, commissioner of the QA league. Names and numbers in Expected result are that preview data's; on alpha, check the same thing against the real data.
- Status: Pass and Fail were walked. Blocked means the preview's made-up data or its saves that don't stick got in the way, and Notes says what to recheck on alpha. Not run means the preview can't reach it (email, a moving clock, a second user, a league with real teams), or it is an open question.
- 2 Dec 2026: the non-admin Blocked cases were walked again on the live site as the test account (Run by says so). The live site was then on 16 Nov's code, so a Fail there may already be fixed on main. Admin cases stay Blocked: the test account isn't an admin.
- Open question: the spec doesn't settle it; Notes says what the site does now.
- IDs start with M and the area code: HM Home and the frame, TM My team, DF draft (manager), DC draft (commissioner and admin), MT matchup, table and scoring, SC scouting and the player card, TR trades, FB football and help, LG Mail, leagues and running a league, CM commissioner, AD admin dashboard, AL admin league tools, LV the live site's QA league. A new case takes the next number up; an ID is never reused.
