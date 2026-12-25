import { expect, test } from "vitest";
import { checkScores } from "../../../scripts/score-checker.mjs";
import { PREMIER_LEAGUE } from "../../../scripts/score-checker/values.mjs";
import { REPO_ROOT } from "../../support/scripts/repoRoot.mjs";
import { bySite, GAMEWEEK, randomLeague, rowsOf } from "../../support/scripts/scoreChecker.harness.mjs";

// The score checker's command with the Convex CLI faked: each read is told apart by what it asks for.

const TEAMS = randomLeague("command", 2);

function fakeConvex(score) {
  const { league: { siteScoring, abandonedMatches, ...league }, week: { start, finalScores, fixtures: _, ...week } } = rowsOf(TEAMS, score);
  const calls = [];
  const answer = (query) => {
    if (query.includes('all("leagues")')) {
      const leagues = [{ _id: "l1", name: "Sunday League", competition: PREMIER_LEAGUE }, { _id: "l2", name: "Cup League" }];
      return { leagues, siteScoring, abandonedMatches, gameweekStarts: [{ competition: PREMIER_LEAGUE, season: 2026, gameweek: GAMEWEEK, ...start }] };
    }
    if (query.includes("deadlineStars")) return { ...week, names: week.records.map(({ playerCode }) => [playerCode, `Man ${playerCode}`]) };
    const drafted = query.includes('"l1"');
    return {
      ...league,
      finalScores: drafted ? finalScores.map((row) => ({ ...row, gameweek: GAMEWEEK })) : [],
      playedFixtures: [{ gameweek: GAMEWEEK, fixtures: [{ team: "team0", opponent: "team1" }] }],
    };
  };
  const exec = async (_command, args) => {
    calls.push(args);
    return { code: 0, stdout: JSON.stringify(answer(args.at(-1))), stderr: "" };
  };
  return { exec, calls };
}

async function run(options = {}, score) {
  const { exec, calls } = fakeConvex(score);
  const printed = [];
  const ok = await checkScores({ cwd: REPO_ROOT, exec, print: (line) => printed.push(line), ...options });
  return { ok, printed, calls };
}

test("says each gameweek is right, then the table, league by league", async () => {
  const { ok, printed, calls } = await run();
  expect(ok).toBe(true);
  expect(printed).toEqual(expect.arrayContaining(["Sunday League", `  Gameweek ${GAMEWEEK}: 2 of 2 scores right`, "Cup League", "  No final gameweek to check"]));
  expect(printed.filter((line) => /^ {4}\d\. Team/.test(line))).toHaveLength(2);
  expect(calls.every((args) => !args.includes("--prod"))).toBe(true);
});

test("names a team whose saved score is wrong, man by man, and fails", async () => {
  const { ok, printed } = await run({ league: "Sunday" }, (team) => bySite(team).total + 1);
  expect(ok).toBe(false);
  expect(printed).toContain(`  Gameweek ${GAMEWEEK}: 0 of 2 scores right`);
  expect(printed.filter((line) => /Wrong: Team \d has/.test(line))).toHaveLength(2);
  expect(printed.filter((line) => /^ {6}\w+\/\w+: /.test(line))).toHaveLength(22);
  expect(printed).not.toContain("Cup League");
});

test("reads the live site with --prod, and one gameweek with its workings and no table", async () => {
  const { printed, calls } = await run({ prod: true, league: "Sunday", gameweek: GAMEWEEK, workings: true });
  expect(calls.every((args) => args.includes("--prod"))).toBe(true);
  expect(printed.some((line) => line.includes("Man "))).toBe(true);
  expect(printed.some((line) => line.includes("Table after"))).toBe(false);
});

test("a league name that matches none is said, and checking nothing isn't a pass", async () => {
  await expect(run({ league: "Monday" })).rejects.toThrow('no league has "Monday" in its name');
  expect((await run({ league: "Cup League" })).ok).toBe(false);
});
