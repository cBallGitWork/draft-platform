# Project facts for Forge's shared skills

What differs here for the skills Forge's kit brings (`kit/.claude/skills/project-facts.example.md`). A
section left out takes the skill's default; this project's own skills keep their own facts.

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
