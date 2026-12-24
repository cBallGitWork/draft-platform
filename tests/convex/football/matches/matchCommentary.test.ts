import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { COMMENTARY_BEHIND_MINUTES, EMPTY_STREAM, heldOf, STREAM_BEHIND, type CommentaryRead } from "../../../../convex/football/matches/matchCommentary";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { commentaryRead, stagedGw6, stageTime } from "../../../support/convex/liveStats.harness";
import { HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { recordedMatch } from "../../../support/recorded/gw6.payloads";

// Hull v Everton's commentary replayed read by read into the store the live tick writes (#43): each
// read replaces the match's lines, a stalled stream is recorded as delayed, and a screen reads the
// lines back. The tick's own part is in feed/sportmonksLive.commentary.test.ts.

/** The minutes the replay reads at: half-time, just after Everton's equaliser, near the end, and full time. */
const AT = { theBreak: 45, equaliser: 55, late: 80 } as const;
const FULL_TIME = 100;
/** A foul's comment, which the late read holds and full time's no longer does; a
 *  comment's line is keyed below nought. */
const DROPPED = { id: 1, comment: "Foul by Regan Slater (Hull City).", minute: 79, extra_minute: null, is_goal: false, order: 1 };
const GOAL = "48' GOAL Joe Gelhardt";

/** A match read `minute` minutes in, altered first by `change`. */
function readAt(minute: number, change: (match: RawFixture) => void = () => {}): CommentaryRead {
  const match = minute === FULL_TIME ? recordedMatch() : stagedGw6(minute).match;
  change(match);
  return commentaryRead(match);
}
/** The clock run on `minutes` past the stage's, with nothing new sent. */
const clockOn = (minutes: number) => (match: RawFixture) => void (match.periods!.find(({ ticking }) => ticking)!.minutes! += minutes);

async function store(t: TestConvex, at: number, read: CommentaryRead) {
  await t.mutation(internal.football.matches.matchCommentary.store, { fixtureCode: HULL_EVERTON, readAt: at, ...read });
}

/** The match's commentary as the matchup and the match page read it: its lines, and whether it is delayed. */
async function shown(t: TestConvex) {
  const held = await t.run((ctx) => heldOf(ctx, HULL_EVERTON));
  return held === null ? null : { lines: held.lines, delayed: held.delayed !== null };
}

function textOf(lines: { sourceId: number; text: string }[], sourceId: number) {
  return lines.find((line) => line.sourceId === sourceId)?.text;
}

test("replayed read by read, the match's lines are replaced whole, kick-off to full time", async () => {
  const t = freshConvex();

  await store(t, stageTime(AT.equaliser), readAt(AT.equaliser, (match) => {
    match.events!.find(({ player_id, minute }) => player_id === 462635 && minute === 48)!.related_player_id = null;
  }));
  const atGoal = (await shown(t))!;
  expect(atGoal.delayed).toBe(false);
  expect(atGoal.lines.slice(-2).map(({ text }) => text)).toEqual(["KO HUL v EVE", "Line-ups out"]);
  const { sourceId } = atGoal.lines.find(({ text }) => text === GOAL)!;

  await store(t, stageTime(AT.late), readAt(AT.late, (match) => void match.comments!.push(DROPPED)));
  expect(textOf((await shown(t))!.lines, -DROPPED.id)).toBeDefined();

  await store(t, stageTime(FULL_TIME), readAt(FULL_TIME));
  const atFullTime = (await shown(t))!;
  expect(atFullTime).toMatchObject({ delayed: false });
  // Each league scores its own way, so the stored full-time line carries the score alone.
  expect(atFullTime.lines[0]?.text).toBe("FT HUL 2–2 EVE");
  expect(textOf(atFullTime.lines, sourceId)).toBe(`${GOAL}, assist Sorba Thomas`);
  expect(textOf(atFullTime.lines, -DROPPED.id)).toBeUndefined();
  expect(atFullTime.lines).toEqual(readAt(FULL_TIME).lines);
});

test("a stream stalled while the clock runs on is delayed from that read, and keeps up again once it catches up", async () => {
  const t = freshConvex();
  await store(t, stageTime(AT.late), readAt(AT.late));
  const stalledAt = stageTime(AT.late + COMMENTARY_BEHIND_MINUTES + 1);

  const stalled = readAt(AT.late, clockOn(COMMENTARY_BEHIND_MINUTES + 1));
  await store(t, stalledAt, stalled);

  expect(stalled.delayed).toBe(STREAM_BEHIND);
  expect(await shown(t)).toEqual({ lines: readAt(AT.late).lines, delayed: true });
  const row = await t.run((ctx) => ctx.db.query("matchCommentary").unique());
  expect(row?.delayed).toEqual({ reason: stalled.delayed, since: stalledAt });

  await store(t, stageTime(FULL_TIME), readAt(FULL_TIME));
  expect((await shown(t))!.delayed).toBe(false);
});

test("a stream no further behind than the allowance is not delayed", () => {
  expect(readAt(AT.late, clockOn(COMMENTARY_BEHIND_MINUTES)).delayed).toBeNull();
});

test("at half-time the stream is not judged behind, however long the break", () => {
  const atTheBreak = readAt(AT.theBreak, (match) => {
    match.state_id = SM_STATE.halfTime;
    clockOn(2 * COMMENTARY_BEHIND_MINUTES)(match);
  });

  expect(atTheBreak.delayed).toBeNull();
});

test("a read with no lines keeps the held ones and is delayed, logged, and a delay keeps the time it began", async () => {
  const errors = silenceConsoleError();
  const t = freshConvex();
  const readTime = stageTime(AT.equaliser);
  await store(t, readTime, readAt(AT.equaliser));
  const held = (await shown(t))!.lines;

  await store(t, readTime + MINUTE_MS, { lines: [], delayed: null });
  await store(t, readTime + 2 * MINUTE_MS, { lines: [], delayed: null });

  expect(await shown(t)).toEqual({ lines: held, delayed: true });
  const row = await t.run((ctx) => ctx.db.query("matchCommentary").unique());
  expect(row?.delayed).toEqual({ reason: EMPTY_STREAM, since: readTime + MINUTE_MS });
  expect(errors).toHaveBeenCalledWith(`match ${HULL_EVERTON}'s commentary is delayed: ${EMPTY_STREAM}`);
});

test("a read that failed keeps the held lines, delayed with why", async () => {
  const t = freshConvex();
  await store(t, stageTime(AT.equaliser), readAt(AT.equaliser));
  const held = (await shown(t))!.lines;

  await store(t, stageTime(AT.equaliser + 1), { lines: null, delayed: "the stream answered 503" });

  expect(await shown(t)).toEqual({ lines: held, delayed: true });
});

test("before its first read a match has no commentary", async () => {
  const t = freshConvex();

  expect(await shown(t)).toBeNull();
});
