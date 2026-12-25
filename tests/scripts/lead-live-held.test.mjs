import { describe, expect, test } from "vitest";
import { runLeadStep } from "../support/scripts/lead.harness.mjs";

// Why live held this morning, for the Today board (S20.33): the step's own shell, against promote's runs and log.

const DAY_MS = 24 * 60 * 60 * 1000;
const today = new Date().toISOString();
const yesterday = new Date(Date.now() - DAY_MS).toISOString();
const timed = (createdAt, databaseId = 7) => ({ databaseId, displayTitle: "promote timed", createdAt, url: `https://runs/${databaseId}` });
const line = (words) => `promote\tMove live up, or say why not\t${today} ${words}\n`;

/** The board's line, after these moves of live, runs of promote and log. */
function held({ moved = yesterday, runs = [timed(today)], log = "" }) {
  const { status, held } = runLeadStep("See why live held", {
    "activity?ref=refs/heads/release": moved === null ? null : [{ timestamp: moved }],
    "run list --workflow promote.yml": runs,
    "run view 7 --log": log,
  });
  expect(status).toBe(0);
  return held;
}

describe("why live held", () => {
  test("a hold is the board's line, in promote's own words", () => {
    expect(held({ log: line("Not today: 1 league drafts today.") })).toBe("Not today: 1 league drafts today: https://runs/7\n");
  });

  test("a move GitHub refused says so, as on 25 Dec 2026", () => {
    expect(held({ log: line("Move up: moving live up to 04de454.") + line("! [remote rejected] 04de454 -> release") })).toBe("It tried to move and couldn't: https://runs/7\n");
  });

  test("a run that stopped early is not passed over", () => {
    expect(held({ log: line("npm error") })).toBe("The run stopped before it said why: https://runs/7\n");
  });

  test("the newest timed run speaks, not an older one or a dry run", () => {
    const runs = [{ ...timed(today, 9), displayTitle: "promote" }, timed(today), timed(yesterday, 8)];
    expect(held({ runs, log: line("Not today: a match is on.") })).toContain("https://runs/7");
  });

  test.each([
    ["live has moved today", { moved: today, log: line("Not today: live moved already.") }],
    ["today's move hasn't been tried", { runs: [timed(yesterday)] }],
    ["live's last move can't be read", { moved: null }],
  ])("says nothing when %s", (_, given) => {
    expect(held(given)).toBe("");
  });
});
