// The live tick stores a rebound's assist only while play ran on to the goal, and the scorer's third go
// as the first chance's (#4423, spec/24 `S24.4`, `S24.8`): the Old Firm's live read, its commentary
// before Kyogo's 12th-minute goal (event 502) rewritten. The rules themselves:
// sportmonksAssistsRestarts.test.ts.

import { describe, expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/feed/sportmonksStats";
import { stubSportmonks, sync, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { freshConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";

useSportmonks();

/** The live read ticked with the lines `before` Kyogo's goal, in the 11th minute, McCowan starting
 *  with his minutes sent: the goal's ruling and McCowan's assists as stored. */
async function tickWith(...before: string[]) {
  const t = freshConvex();
  await sync(t);
  const read = sportmonksLiveRead();
  const [raw] = read.data;
  const starter = raw.lineups!.find((man) => man.player_id === SM.schmeichel)!.type_id;
  Object.assign(raw.lineups!.find((man) => man.player_id === SM.mcCowan)!, { type_id: starter, details: [{ type_id: SPORTMONKS_STAT_IDS.minutes, data: { value: 12 } }] });
  // The recording's McCowan shot (order 10) is replaced by `before`, posted just ahead of the goal line.
  const comments = raw.comments!.filter((comment) => comment.order !== 10);
  const goal = comments.find((comment) => comment.order === 11)!;
  comments.push(...before.map((comment, at) => ({ ...goal, id: 8000 + at, comment, minute: 11, is_goal: false, is_important: false, order: 8 + at })));
  goal.order = 8 + before.length;
  raw.comments = comments;
  stubSportmonks(vi.fn(async () => Response.json(read)));
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  const [match] = await t.run((ctx) => ctx.db.query("sportmonksMatches").collect());
  const mcCowan = await t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).find(({ playerCode }) => playerCode === SM.mcCowan)?.stats.assists ?? 0);
  return { ruled: match.ruledAssists!.find(({ eventId }) => eventId === 502), mcCowan };
}

const MCCOWAN_SAVED = "Attempt saved. Luke McCowan (Celtic) right footed shot from outside the box is saved in the centre of the goal.";

describe("a live read's rebound (#4423)", () => {
  test("S24.4: McCowan's saved shot, then Kyogo's goal, stores McCowan's assist", async () => {
    expect(await tickWith(MCCOWAN_SAVED)).toEqual({ ruled: { eventId: 502, assisterId: SM.mcCowan, rule: ASSIST_RULE.rebound, settled: false }, mcCowan: 1 });
  });

  test("S24.4: an offside between McCowan's saved shot and Kyogo's goal stores no assist", async () => {
    expect(await tickWith(MCCOWAN_SAVED, "Offside, Celtic. Luke McCowan tries a through ball, but Kyogo Furuhashi is caught offside.")).toEqual({
      ruled: { eventId: 502, assisterId: null, rule: ASSIST_RULE.none, settled: false },
      mcCowan: 0,
    });
  });

  test("S24.8: McCowan's cross for Kyogo's saved header, his rebound saved too, then his goal stores McCowan's assist", async () => {
    const header = "Attempt saved. Kyogo Furuhashi (Celtic) header from the centre of the box is saved. Assisted by Luke McCowan with a cross.";
    const rebound = "Attempt saved. Kyogo Furuhashi (Celtic) right footed shot from very close range is saved.";
    expect(await tickWith(header, rebound)).toEqual({ ruled: { eventId: 502, assisterId: SM.mcCowan, rule: ASSIST_RULE.firstChance, settled: false }, mcCowan: 1 });
  });
});
