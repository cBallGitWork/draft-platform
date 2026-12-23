import { expect, test } from "vitest";
import { REPORT_HEADS, reportParts } from "../../../convex/scouting/reportParts";
import { REPORT_SYSTEM } from "../../../convex/scouting/scoutWords";

// A scout's report in its four headed parts (spec/19, The report; Scouting's approved picture).

const FOUR = "Fit: A natural Target man.\nForm: Two in three.\nJob security: Starts every week.\nFixtures: Two kind ones.";

test("a report reads as its four parts, in order, each under its head", () => {
  expect(reportParts(FOUR)).toEqual([
    { head: "Fit", text: "A natural Target man." },
    { head: "Form", text: "Two in three." },
    { head: "Job security", text: "Starts every week." },
    { head: "Fixtures", text: "Two kind ones." },
  ]);
});

test("bold marks round a head, blank lines and a part running on to a second line are read past", () => {
  const written = "**Fit:** A natural.\n\nHe wins headers.\n**Form**: Rising.\n\n- Job security: Safe.\nFixtures: Kind.";
  expect(reportParts(written).map(({ text }) => text)).toEqual(["A natural. He wins headers.", "Rising.", "Safe.", "Kind."]);
});

test.each([
  ["written before reports came in parts", "A strong fit as a Number 10. His form is rising."],
  ["missing a part", "Fit: Good.\nForm: Good.\nFixtures: Good."],
  ["with its parts out of order", "Form: Good.\nFit: Good.\nJob security: Good.\nFixtures: Good."],
  ["with an empty part", "Fit: Good.\nForm:\nJob security: Good.\nFixtures: Good."],
])("a report %s is shown whole, with no head", (_, text) => {
  expect(reportParts(text)).toEqual([{ head: null, text }]);
});

test("Claude is asked for exactly those parts, in that order", () => {
  expect(REPORT_SYSTEM).toContain(REPORT_HEADS.join(", "));
});
