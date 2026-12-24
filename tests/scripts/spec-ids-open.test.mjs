import { expect, test } from "vitest";
import { checksState, clashes, givenBy } from "../../scripts/spec-ids-open.mjs";

// Made-up answers under IDs no spec file has a number for (spec/98), so none reads as a citation.
const id = (number) => `S${98}.${number}`;
const specs = (answers) => givenBy([["98-made-up.md", Object.entries(answers).map(([number, words]) => `- ${words}. \`${id(number)}\``).join("\n")]]);

const MAIN = specs({ 1: "On main" });
const mine = (number) => ({ number, given: specs({ 1: "On main", 2: "Mine" }) });
const other = (number, checks, answers = { 1: "On main", 2: "Theirs" }) => ({ number, title: "Theirs", url: `https://x/pull/${number}`, given: specs(answers), checks });

test("the newer of two pull requests gives the ID up, and is told the next free one", () => {
  const [problem, ...rest] = clashes(MAIN, mine(20), [other(10, "waiting")]);
  expect(rest).toEqual([]);
  expect(problem).toContain(`${id(2)} is another answer's in https://x/pull/10 ("Theirs")`);
  expect(problem).toContain(`give yours here ${id(3)},`);
});

test("the older keeps it, until the newer's checks have passed", () => {
  expect(clashes(MAIN, mine(10), [other(20, "waiting")])).toEqual([]);
  expect(clashes(MAIN, mine(10), [other(20, "passed")])).toHaveLength(1);
});

test("of two that clash, never both give it up, whichever ran last", () => {
  // The newer passed first, so the older, pushed with the ID since, fails: a second run of the newer's still lets it keep it.
  expect(clashes(MAIN, mine(10), [other(20, "passed")])).toHaveLength(1);
  expect(clashes(MAIN, mine(20), [other(10, "failed")])).toEqual([]);
});

test("the next free ID is past every open pull request's, and two are never told the same", () => {
  const given = specs({ 2: "Mine", 3: "Mine too" });
  const problems = clashes(MAIN, { number: 30, given }, [other(10, "waiting", { 2: "Theirs", 3: "Theirs too" }), other(20, "waiting", { 7: "Third" })]);
  expect(problems.map((problem) => /give yours here (S\d+\.\d+),/.exec(problem)[1])).toEqual([id(8), id(9)]);
});

test("the same answer under one ID on both, its lines broken differently, is no clash", () => {
  const long = (gap) => givenBy([["98-made-up.md", `- An answer${gap}over two lines. \`${id(2)}\``]]);
  expect(clashes(MAIN, { number: 20, given: long(" ") }, [{ ...other(10, "passed"), given: long("\n  ") }])).toEqual([]);
});

test("an answer already on main, reworded by both, is no clash", () => {
  expect(clashes(MAIN, { number: 20, given: specs({ 1: "Reworded" }) }, [other(10, "passed", { 1: "Reworded otherwise" })])).toEqual([]);
});

test("only the newest run of the checks job counts", () => {
  const run = (startedAt, conclusion, name = "checks") => ({ name, startedAt, conclusion });
  expect(checksState([run("2026-12-24T16:00:00Z", "SUCCESS"), run("2026-12-24T17:00:00Z", "FAILURE")])).toBe("failed");
  expect(checksState([run("2026-12-24T17:00:00Z", "SUCCESS"), run("2026-12-24T16:00:00Z", "FAILURE")])).toBe("passed");
  expect(checksState([run("2026-12-24T16:00:00Z", "SUCCESS"), run("2026-12-24T17:00:00Z", "")])).toBe("waiting");
  expect(checksState([run("2026-12-24T17:00:00Z", "SUCCESS", "smoke")])).toBe("waiting");
  expect(checksState(null)).toBe("waiting");
});
