import { expect, test } from "vitest";
import { FEED_TYPE, fullTimeWords, kickOffWords, lineWords, withFullTimePoints } from "../../../../convex/football/matches/commentary";
import { commentaryRead, stagedGw6 } from "../../../support/convex/liveStats.harness";

// Our own commentary's words (#43). What each of Sportmonks' events and comments is worded as is in
// feed/sportmonksCommentary.test.ts and feed/sportmonksCommentLines.test.ts.

const texts = (minute?: number) => {
  const read = commentaryRead(minute === undefined ? undefined : stagedGw6(minute).match);
  return read.lines!.map((line) => line.text);
};

test("a whole match's full-time read writes every line, kick-off to full time, as the golden file has them", async () => {
  expect(commentaryRead().delayed).toBeNull();
  await expect(`${texts().join("\n")}\n`).toMatchFileSnapshot("../../../support/golden/hull-everton.commentary.txt");
});

test("before full time no full-time line is written, and after it the line is the score alone: the matchup adds the points", () => {
  expect(texts(80).filter((text) => text.startsWith("FT"))).toEqual([]);
  expect(texts()[0]).toBe("FT HUL 2–2 EVE");
});

test("the kick-off and full-time lines carry the clubs and the score", () => {
  expect(kickOffWords({ home: "ARS", away: "CHE" })).toBe("KO ARS v CHE");
  expect(fullTimeWords({ home: "ARS", away: "CHE", homeGoals: 2, awayGoals: 1 })).toBe("FT ARS 2–1 CHE");
});

test("the full-time line's points below 0 carry the true minus, never a hyphen (#564)", () => {
  expect(withFullTimePoints("FT IPS 1–1 NFO", [{ name: "Murillo", points: -1 }, { name: "Wood", points: 6 }])).toBe(
    "FT IPS 1–1 NFO: Murillo −1, Wood 6",
  );
});

test("a goal names only its scorer until a later read names the assister", () => {
  const unassisted = stagedGw6(80).match;
  const goal = unassisted.events!.find(({ minute, result }) => minute === 48 && result !== null)!;
  goal.related_player_id = null;
  const goalLine = (lines: { sourceId: number; text: string }[]) => lines.find(({ sourceId }) => sourceId === goal.id)!.text;

  expect(goalLine(commentaryRead(unassisted).lines!)).toBe("48' GOAL Joe Gelhardt");
  expect(goalLine(commentaryRead().lines!)).toBe("48' GOAL Joe Gelhardt, assist Sorba Thomas");
});

const said = (type: string, minute: number | null = 62, addedMinute: number | null = 0) => lineWords({ minute, addedMinute, type }, () => "N.Williams");

test.each([
  { line: said(FEED_TYPE.post), expected: "62' SHOT N.Williams, off the woodwork" },
  { line: said(FEED_TYPE.penaltyWon), expected: "62' PENALTY won by N.Williams" },
  { line: said(FEED_TYPE.penaltyLost), expected: "62' PENALTY conceded by N.Williams" },
  { line: said(FEED_TYPE.playerRetired, 90, 3), expected: "90+3' OFF INJURED N.Williams" },
  { line: said(FEED_TYPE.lineup, null, null), expected: "Line-ups out" },
])("a line is written $expected", ({ line, expected }) => {
  expect(line).toBe(expected);
});

test("a type with no wording has no words, for its caller to report", () => {
  expect(said("penalty saved")).toBeNull(); // one-home-ok: the feed's event type, not words on screen
});
