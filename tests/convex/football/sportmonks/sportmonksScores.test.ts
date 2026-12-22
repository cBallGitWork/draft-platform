// Sportmonks' scores in the site's one scores table (S20.39, #3469): the six-hourly read and the
// live tick both write `matchScores` through matchScores.ts's one rule, each row naming its
// competition and which read gave it, and a match's full time is stamped only when seen happening.
// Which of two reads wins: sportmonksSync.test.ts.

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import schema from "../../../../convex/schema";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { fullTimeRead, PL_SHIFT, PREMIER_LEAGUE, premierLeagueOn, SCOTTISH, sync, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { freshConvex, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";

useSportmonks();

let t: TestConvex;
beforeEach(() => {
  t = freshConvex();
});

const FULL_TIME = 5;
const OLD_FIRM_PL = SM.oldFirm + PL_SHIFT;

const scoreHeld = (fixtureCode: number) => t.run((ctx) => ctx.db.query("matchScores").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode)).unique());

/** The live tick, both competitions' Old Firm read, at full time with every man sent where asked: a
 *  match short of one is read on, and by then as it was live. */
async function tick({ fullTime = false } = {}) {
  const [match] = (fullTime ? fullTimeRead() : sportmonksLiveRead()).data;
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [match, { ...match, id: OLD_FIRM_PL }] })));
  await t.action(internal.football.sportmonks.sportmonksLive.tick, {});
}

/** The recorded season with a match's `changes`. */
function seasonWith(fixtureCode: number, changes: { state_id?: number; homeGoals?: number }) {
  const season = sportmonksSeason();
  const match = season.schedule.flatMap((stage) => stage.rounds ?? []).flatMap((round) => round.fixtures ?? []).find(({ id }) => id === fixtureCode)!;
  if (changes.state_id !== undefined) match.state_id = changes.state_id;
  if (changes.homeGoals !== undefined) match.scores!.find(({ score }) => score?.participant === "home")!.score!.goals = changes.homeGoals;
  return season;
}

test("S20.39: the six-hourly read and the live tick write the one scores table, each row its own competition's and naming the read that gave it, and Sportmonks' own is gone", async () => {
  await premierLeagueOn(t);
  await sync(t);
  const written = async () => (await t.run((ctx) => ctx.db.query("matchScores").withIndex("by_fixtureCode").collect())).map(({ fixtureCode, competition, feed }) => [fixtureCode, competition, feed]);
  const scottish = [SM.rangersHearts, SM.oldFirm, SM.heartsCeltic];
  expect(await written()).toEqual([
    ...scottish.map((code) => [code, SCOTTISH, "sportmonks"]),
    ...scottish.map((code) => [code + PL_SHIFT, PREMIER_LEAGUE, "sportmonks"]),
  ]);

  await tick();
  expect(await scoreHeld(SM.oldFirm)).toMatchObject({ competition: SCOTTISH, feed: "sportmonksLive", minutes: 67 });
  expect(await scoreHeld(OLD_FIRM_PL)).toMatchObject({ competition: PREMIER_LEAGUE, feed: "sportmonksLive", minutes: 67 });
  expect(Object.keys(schema.tables)).not.toContain("sportmonksScores");
});

test("S20.39: a match the first load finds long over has no full-time moment, nor once a later read corrects its score", async () => {
  await sync(t);
  expect(await scoreHeld(SM.rangersHearts)).toMatchObject({ state: "fullTime", homeGoals: 3 });
  expect((await scoreHeld(SM.rangersHearts))?.fullTimeAt).toBeUndefined();

  vi.advanceTimersByTime(MINUTE_MS);
  await sync(t, { season: seasonWith(SM.rangersHearts, { homeGoals: 4 }) });
  expect(await scoreHeld(SM.rangersHearts)).toMatchObject({ state: "fullTime", homeGoals: 4 });
  expect((await scoreHeld(SM.rangersHearts))?.fullTimeAt).toBeUndefined();
});

test("S20.39: a match first read at full time soon after it was played takes that read as its moment", async () => {
  await sync(t, { season: seasonWith(SM.oldFirm, { state_id: FULL_TIME }) });
  expect(await scoreHeld(SM.oldFirm)).toMatchObject({ state: "fullTime", fullTimeAt: Date.now() });
});

test("S20.39: a match the live tick sees go to full time takes that moment once, and no later read moves it", async () => {
  await sync(t);
  await tick();
  expect((await scoreHeld(SM.oldFirm))?.fullTimeAt).toBeUndefined();
  vi.advanceTimersByTime(MINUTE_MS);
  const fullTimeAt = Date.now();
  await tick({ fullTime: true });
  expect(await scoreHeld(SM.oldFirm)).toMatchObject({ state: "fullTime", fullTimeAt });

  vi.advanceTimersByTime(MINUTE_MS);
  await sync(t, { season: seasonWith(SM.oldFirm, { state_id: FULL_TIME, homeGoals: 3 }) });
  expect(await scoreHeld(SM.oldFirm)).toMatchObject({ homeGoals: 3, feed: "sportmonks", readAt: Date.now(), fullTimeAt });
});
