import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { deadlineBefore } from "../../support/convex/deadlineRecorder.harness";
import { addManager, adminCreatesLeague, LEAGUE_NAME, OUTSIDER } from "../../support/convex/leagues.harness";
import { begunGameweeks, LATER_14, matchMovesDeployment, moveMatch, MOVE_ROUNDS as SENT, roundStart as startOf, sendMoveRounds } from "../../support/convex/matchMoves.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { pendingJobs, type TestConvex } from "../../support/convex/test.harness";

// The admin's move of a match taken back, by undoing it or moving the match on (#4441,
// gameweeks/moveTakeBack.ts): what passed only because the match was in a gameweek opens again;
// what passed by its own matches, or by the moved match at its own time, stays where it fell (S05.25).

let t: TestConvex;
beforeEach(async () => {
  t = await matchMovesDeployment();
});

const upsertSent = () => sendMoveRounds(t);
const move = (fixtureCode: number, gameweek: number | null) => moveMatch(t, fixtureCode, gameweek);
const begun = (leagueId: Id<"leagues">) => begunGameweeks(t, leagueId);

test("S07.9 a played match moved from 14 to 15 and the move undone opens 15 again: no deadline or start held for it, its letter unlocked, a save lands in 15", async () => {
  const leagueId = await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) + HOUR_MS);
  const teamId = await addManager(t, leagueId, OUTSIDER);
  await move(141, 15);
  await t.run(async (ctx) => {
    const deadline = { gameweek: 15, at: deadlineBefore(startOf(14)), teamId, stood: { empty: 0, doubts: 0, out: 0 } };
    await ctx.db.insert("letters", { to: OUTSIDER, leagueId, at: Date.now(), kind: "deadline", subject: "Gameweek 15", body: "", deadline });
  });
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14, 15], savesTo: 16 });

  await move(141, null);
  expect(await begun(leagueId)).toEqual({ passed: [12, 13, 14], started: [12, 13, 14], locked: [], savesTo: 15 });
});

test("S07.9 a deadline the move made pass before it really came is taken back on undo, and recorded again at its own", async () => {
  const leagueId = await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) - DAY_MS);
  await move(141, 15);
  vi.setSystemTime(startOf(14) + HOUR_MS);
  await upsertSent();
  expect((await begun(leagueId)).passed).toContain(15);

  await move(141, null);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14], savesTo: 15 });
  expect(await pendingJobs(t, internal.gameweeks.deadlineRecorder.recordDueDeadlines)).toEqual([expect.objectContaining({ scheduledTime: deadlineBefore(startOf(15)) })]);
});

const moveLocks = async (fixtureCode: number, gameweek: number | null) =>
  (await asAdmin(t)).query(api.gameweeks.matchMoves.moveLocks, { fixtureCode, gameweek });

test("S07.9 he is told first which leagues a move would lock at once, and none for a move whose deadline is still to come", async () => {
  await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) + HOUR_MS);

  expect(await moveLocks(141, 15)).toEqual({ leagues: [LEAGUE_NAME] });
  expect(await moveLocks(151, 16)).toEqual({ leagues: [] });
  // Moving it back into a gameweek already begun locks nothing new.
  await move(141, 15);
  expect(await moveLocks(141, null)).toEqual({ leagues: [] });
});

test("S05.25 undoing a move keeps a deadline that has passed at its own time: the match taken out of 14 leaves 14 begun", async () => {
  const leagueId = await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) - DAY_MS);
  await move(151, 14);
  vi.setSystemTime(startOf(14) + HOUR_MS);
  await upsertSent();

  await move(151, null);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14], started: [12, 13, 14], savesTo: 15 });
});

/** Gameweek 14's two played matches moved into 15 a minute apart, an hour after the second kicked off. */
async function moveBothPlayedInto15(leagueId: Id<"leagues">) {
  vi.setSystemTime(startOf(14) + 3 * HOUR_MS);
  await move(141, 15);
  vi.setSystemTime(startOf(14) + 3 * HOUR_MS + MINUTE_MS);
  await move(LATER_14, 15);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14, 15], savesTo: 16 });
}

test("S07.9 two played matches moved from 14 to 15 and undone oldest first open 15 again: no deadline or start held for it, a save lands in 15", async () => {
  const leagueId = await adminCreatesLeague(t);
  await moveBothPlayedInto15(leagueId);

  await move(141, null);
  await move(LATER_14, null);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14], started: [12, 13, 14], savesTo: 15 });
});

test("S07.9 two played matches moved from 14 to 15 and undone newest first open 15 again: no deadline or start held for it, a save lands in 15", async () => {
  const leagueId = await adminCreatesLeague(t);
  await moveBothPlayedInto15(leagueId);

  await move(LATER_14, null);
  await move(141, null);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14], started: [12, 13, 14], savesTo: 15 });
});

/** Gameweek 14's later match moved into 15 as its first, 15's deadline passed by it, then the match called off. */
async function movedFirstOf15CalledOff(leagueId: Id<"leagues">) {
  vi.setSystemTime(startOf(14) - DAY_MS);
  await move(LATER_14, 15);
  vi.setSystemTime(startOf(14) + 2 * HOUR_MS - 10 * MINUTE_MS);
  await upsertSent();
  await sendMoveRounds(t, SENT.map((match) => (match.code === LATER_14 ? { ...match, gameweek: null, kickoff: null } : match)));
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14, 15], savesTo: 16 });
}

test("S05.25 a deadline the moved match passed at its own time stays where it fell once that match is called off and moved on", async () => {
  const leagueId = await adminCreatesLeague(t);
  await movedFirstOf15CalledOff(leagueId);

  await move(LATER_14, 14);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14, 15], savesTo: 16 });
});

test("S05.25 a deadline the moved match passed at its own time stays where it fell once that match is called off and his move cleared", async () => {
  const leagueId = await adminCreatesLeague(t);
  await movedFirstOf15CalledOff(leagueId);

  await move(LATER_14, null);
  expect(await begun(leagueId)).toMatchObject({ passed: [12, 13, 14, 15], savesTo: 16 });
});
