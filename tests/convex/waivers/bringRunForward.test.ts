import { beforeEach, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { HOUR_MS } from "../../../convex/shared/time";
import { draftedLeague, twoSeasons, type DraftedLeague } from "../../support/convex/testGameweeks.harness";
import type { TestConvex } from "../../support/convex/test.harness";

// A league's next waiver run brought forward, as test mode's "Play a gameweek" asks (spec/20 S20.45).

let t: TestConvex;
let leagueId: DraftedLeague["leagueId"];
beforeEach(async () => {
  t = await twoSeasons();
  ({ leagueId } = await draftedLeague(t));
});

const madeSince = (at: number) => t.query(internal.waivers.bringRunForward.madeSince, { leagueId, at });
const ran = (times: { ranAt: number; madeAt?: number }) => t.run((ctx) => ctx.db.insert("waiverOrders", { leagueId, winners: [], gameweek: 1, ...times }));

test("S20.45: a run skipped doesn't count as one that settled the bids", async () => {
  const at = Date.now();
  await ran({ ranAt: at, madeAt: at - HOUR_MS });
  expect(await madeSince(at)).toBe(false);
  expect(await madeSince(at - HOUR_MS)).toBe(true);
});

test("S20.45: a league never run has settled none, and before its first deadline has none to make", async () => {
  expect(await madeSince(0)).toBe(false);
  expect(await t.mutation(internal.waivers.bringRunForward.readyForRun, { leagueId })).toBeNull();
});
