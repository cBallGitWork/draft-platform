import { beforeEach, expect, test, vi } from "vitest";
import { SM_STATE } from "../../../convex/football/sportmonks/sportmonksRaw";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { heldRecords, REPLAY_MINUTES, stagedGw6, stageTime, tickAt } from "../../support/convex/liveStats.harness";
import { HULL_EVERTON, withHullEverton } from "../../support/convex/matchStats.harness";
import { recordedGw6, type Gw6Payloads } from "../../support/recorded/gw6.payloads";
import { silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

// The live tick keeps each match's score and clock fresh (#49), from the same read as its stats.

beforeEach(() => vi.useFakeTimers());

async function heldScore(t: TestConvex) {
  const row = await t.run((ctx) => ctx.db.query("matchScores").unique());
  if (row === null) return null;
  const { _id, _creationTime, ...score } = row;
  return score;
}

/** Hull v Everton at the break, its clock stopped. */
function atHalfTime(): Gw6Payloads {
  const payloads = stagedGw6(45);
  payloads.match.state_id = SM_STATE.halfTime;
  payloads.match.periods![0].ticking = false;
  return payloads;
}

test("each tick writes the match's state, score and clock, to full time", async () => {
  const t = await withHullEverton();
  const seen = async (minute: number, payloads: Gw6Payloads) => {
    await tickAt(t, stageTime(minute), payloads);
    expect(await heldScore(t)).toMatchObject({ fixtureCode: HULL_EVERTON, competition: PREMIER_LEAGUE, feed: "sportmonksLive", readAt: stageTime(minute) });
    const { state, homeGoals, awayGoals, minutes } = (await heldScore(t))!;
    return { state, score: [homeGoals, awayGoals], minutes };
  };

  expect(await seen(20, stagedGw6(20))).toEqual({ state: "live", score: [0, 0], minutes: 20 });
  expect(await seen(50, atHalfTime())).toMatchObject({ state: "halfTime", score: [0, 0] });
  expect(await seen(60, stagedGw6(60))).toEqual({ state: "live", score: [1, 1], minutes: 60 });
  expect((await heldScore(t))!.fullTimeAt).toBeUndefined();
  expect(await seen(REPLAY_MINUTES + 1, recordedGw6())).toMatchObject({ state: "fullTime", score: [2, 2] });
  // Kept from the first read at full time (#1470).
  expect((await heldScore(t))!.fullTimeAt).toBe(stageTime(REPLAY_MINUTES + 1));
});

test("a live match sent with no score fails on the tick's row, its held score and stats standing", async () => {
  silenceConsoleError();
  const t = await withHullEverton();
  await tickAt(t, stageTime(60), stagedGw6(60));
  const [score, records] = [await heldScore(t), await heldRecords(t)];
  const payloads = stagedGw6(61);
  payloads.match.scores = [];

  const { latest } = await tickAt(t, stageTime(61), payloads);

  const error = `Sportmonks sent no home score for match ${HULL_EVERTON} at live`;
  expect(latest!.outcome).toEqual({ ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: false, error }] });
  expect(await heldScore(t)).toEqual(score);
  expect(await heldRecords(t)).toEqual(records);
});
