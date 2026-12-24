import { expect, test } from "vitest";
import { checksPassed, clashes, givenBy } from "../../scripts/spec-ids-open.mjs";

// Made-up answers under IDs no spec file has a number for (spec/98), so none reads as a citation.
const id = (number) => `S${98}.${number}`;
const specs = (answers) => givenBy([["98-made-up.md", Object.entries(answers).map(([number, words]) => `- ${words}. \`${id(number)}\``).join("\n")]]);

const MAIN = specs({ 1: "On main" });
const mine = (number) => ({ number, given: specs({ 1: "On main", 2: "Mine" }) });
const other = (number, passed, answers = { 1: "On main", 2: "Theirs" }) => ({ number, title: "Theirs", url: `https://x/pull/${number}`, given: specs(answers), passed });

test("the newer of two pull requests gives the ID up, and is told the next free one", () => {
  const [problem, ...rest] = clashes(MAIN, mine(20), [other(10, false)]);
  expect(rest).toEqual([]);
  expect(problem).toContain(`${id(2)} is another answer's in https://x/pull/10 ("Theirs")`);
  expect(problem).toContain(`give yours here ${id(3)},`);
});

test("the older keeps it, until the newer's checks have passed", () => {
  expect(clashes(MAIN, mine(10), [other(20, false)])).toEqual([]);
  expect(clashes(MAIN, mine(10), [other(20, true)])).toHaveLength(1);
});

test("the next free ID is past every open pull request's, and two are never told the same", () => {
  const given = specs({ 2: "Mine", 3: "Mine too" });
  const problems = clashes(MAIN, { number: 30, given }, [other(10, false, { 2: "Theirs", 3: "Theirs too" }), other(20, false, { 7: "Third" })]);
  expect(problems.map((problem) => /give yours here (S\d+\.\d+),/.exec(problem)[1])).toEqual([id(8), id(9)]);
});

test("the same answer under one ID on both, its lines broken differently, is no clash", () => {
  const long = (gap) => givenBy([["98-made-up.md", `- An answer${gap}over two lines. \`${id(2)}\``]]);
  expect(clashes(MAIN, { number: 20, given: long(" ") }, [{ ...other(10, true), given: long("\n  ") }])).toEqual([]);
});

test("an answer already on main, reworded by both, is no clash", () => {
  expect(clashes(MAIN, { number: 20, given: specs({ 1: "Reworded" }) }, [other(10, true, { 1: "Reworded otherwise" })])).toEqual([]);
});

test("only the newest run of the checks job counts", () => {
  const run = (startedAt, conclusion, name = "checks") => ({ name, startedAt, conclusion });
  expect(checksPassed([run("2026-12-24T16:00:00Z", "SUCCESS"), run("2026-12-24T17:00:00Z", "FAILURE")])).toBe(false);
  expect(checksPassed([run("2026-12-24T17:00:00Z", "SUCCESS"), run("2026-12-24T16:00:00Z", "FAILURE")])).toBe(true);
  expect(checksPassed([run("2026-12-24T17:00:00Z", "SUCCESS", "smoke")])).toBe(false);
  expect(checksPassed(null)).toBe(false);
});
