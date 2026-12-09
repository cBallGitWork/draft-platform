import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { parseCsv, partsOutOfStep, workbookParts, zip } from "../../scripts/qa-pack.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";

// No spec answer covers qa/'s pack (#3107): these check the export and its bookkeeping check.

const CSV = 'ID,Notes,Status\r\nMHM-001,"Header reads ""Saka Potatoes"", then Home",Pass\r\nMTM-001,"Two\nlines",Not run\r\n';

test("the CSV reader keeps quoted commas, doubled quotes and line breaks, and reads CRLF rows", () => {
  expect(parseCsv(CSV)).toEqual([
    ["ID", "Notes", "Status"],
    ["MHM-001", 'Header reads "Saka Potatoes", then Home', "Pass"],
    ["MTM-001", "Two\nlines", "Not run"],
  ]);
});

test("a workbook made from the CSV matches it", () => {
  expect(partsOutOfStep(CSV, zip(workbookParts(CSV)))).toEqual([]);
});

test("the committed .xlsx matches the committed CSV (run `npm run qa:xlsx` when this fails)", () => {
  const csv = readFileSync(join(REPO_ROOT, "qa/manual-regression-pack.csv"), "utf8");
  expect(partsOutOfStep(csv, readFileSync(join(REPO_ROOT, "qa/manual-regression-pack.xlsx")))).toEqual([]);
});

test("a changed case puts the Cases and Summary sheets out of step", () => {
  const changed = CSV.replace("Pass", "Fail");
  expect(partsOutOfStep(changed, zip(workbookParts(CSV)))).toEqual(["xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]);
});

test("a case whose area code or status isn't known stops the export with its ID", () => {
  expect(() => workbookParts("ID,Status\nMZZ-001,Pass\n")).toThrow(/MZZ-001 has area code ZZ/);
  expect(() => workbookParts("ID,Status\nMHM-001,Done\n")).toThrow(/MHM-001 has status "Done"/);
});
