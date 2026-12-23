import { describe, expect, test } from "vitest";
import { FEED_TYPE, lineWords } from "../../../../convex/football/commentary";
import { namedMen } from "../../../../convex/football/feedIds";
import type { RawPlCommentaryLine, RawPlFixture } from "../../../../convex/football/premierLeague/premierLeague";
import { commentKind, commentLines } from "../../../../convex/football/sportmonks/sportmonksCommentLines";
import { mapSportmonksMatch, type SportmonksComment } from "../../../../convex/football/sportmonks/sportmonksMatch";
import { FINISHED_MATCHES, recordedCommentary, recordedSheets } from "../../../support/recorded/commentary.payloads";
import { recordedLiveCommentary, recordedLiveSheets } from "../../../support/recorded/live.payloads";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";

// Sportmonks' text commentary as our short lines (#1426, spec/10 `S10.4`). No whole match's is
// recorded in the repo, only the five lines of the Old Firm; but its words are Opta's, as the
// Premier League feed's are, and that feed sends each line's type and men too. So the recorded
// Premier League matches say whether each kind is told by its words alone.

/** Every recorded Premier League line, with its match's sheets. */
const RECORDED: { line: RawPlCommentaryLine; sheets: RawPlFixture }[] = [
  ...FINISHED_MATCHES.map((id) => ({ lines: recordedCommentary(id).events.content, sheets: recordedSheets(id) })),
  { lines: recordedLiveCommentary("final").events.content, sheets: recordedLiveSheets() },
].flatMap(({ lines, sheets }) => lines.map((line) => ({ line, sheets })));

/** The types written from the events timeline or the score. */
const TOLD = new Set<string>([
  FEED_TYPE.goal, FEED_TYPE.penaltyGoal, FEED_TYPE.ownGoal, FEED_TYPE.varCancelledGoal, FEED_TYPE.yellowCard, FEED_TYPE.secondYellow,
  FEED_TYPE.redCard, FEED_TYPE.substitution, FEED_TYPE.refereeDecision, FEED_TYPE.end2, FEED_TYPE.matchEnds,
]);

describe("each recorded Premier League line's words", () => {
  test("give the type the feed sent for it, or say it is told elsewhere", () => {
    expect(RECORDED.length).toBeGreaterThan(500);
    const wrong = RECORDED.flatMap(({ line }) => {
      const kind = commentKind(line.text);
      const told = TOLD.has(line.type) || line.text.startsWith("First Half begins");
      const right = told ? kind === "told" : kind !== null && kind !== "told" && kind.type === line.type;
      return right ? [] : [[line.type, line.text, kind]];
    });
    expect(wrong).toEqual([]);
  });

  test("name the man the feed sent for it, and have our own words", () => {
    for (const { line, sheets } of RECORDED) {
      const kind = commentKind(line.text);
      if (kind === null || kind === "told") continue;
      // The man offside is an offside's second, after the one who played the ball.
      const id = (line.playerIds ?? [])[kind.type === FEED_TYPE.offside ? 1 : 0];
      const man = namedMen(sheets).find((each) => each.id === id)?.name.display ?? null;
      expect([line.text, kind.name]).toEqual([line.text, man]);
      expect(lineWords({ minute: 1, addedMinute: null, type: kind.type, playerCodes: [] }, () => kind.name!)).not.toBeNull();
    }
  });
});

const comment = (id: number, text: string, order = id): SportmonksComment => ({ id, comment: text, minute: 30, extraMinute: null, isGoal: false, order });

test("the recorded Old Firm's comments give the shot and the penalty won, its goals left to the events", () => {
  const { comments, nameById } = mapSportmonksMatch(sportmonksLiveRead().data[0]!);
  const { lines, unread } = commentLines(comments, new Map([...nameById, [SM.mcCowan, "Luke McCowan"]]));
  expect(lines.map((line) => line.text)).toEqual(["11' SHOT Luke McCowan, saved", "53' PENALTY won by James Tavernier"]);
  expect(lines[0]).toMatchObject({ type: FEED_TYPE.attemptSaved, playerCodes: [SM.mcCowan], minute: 11 });
  expect(unread).toEqual([]);
});

test("a comment sent twice is one line, its newest words; one in words not known here is left out and handed back", () => {
  const { lines, unread } = commentLines([comment(2, "Foul by A Man (Celtic)."), comment(1, "进球"), comment(2, "Handball by B Man (Celtic).")], new Map());
  expect(lines.map((line) => line.text)).toEqual(["30' Foul B Man"]);
  expect(unread).toEqual(["进球"]);
});

test("a man is matched by his whole name, and by no one's where two share it", () => {
  const offside = [comment(1, "Offside, Celtic. A Man is caught offside.")];
  expect(commentLines(offside, new Map([[7, "A Man"]])).lines[0].playerCodes).toEqual([null, 7]);
  expect(commentLines(offside, new Map([[7, "A Man"], [8, "A Man"]])).lines[0].playerCodes).toEqual([null, null]);
});
