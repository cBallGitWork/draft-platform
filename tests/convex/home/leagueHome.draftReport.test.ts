import { expect, test } from "vitest";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { DEADLINE, homeAt, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";

// League home's line to the draft report (spec/04 S04.84; #5028): from the draft's end until the
// first deadline after it, here gameweek 6's.

/** The scores league with its draft ended at `endedAt`, or never ended through the clock. */
async function endedAt(league: ScoresLeague, at?: number) {
  await league.t.run(async (ctx) => {
    const draft = await ctx.db
      .query("drafts")
      .withIndex("by_leagueId", (q) => q.eq("leagueId", league.leagueId))
      .unique();
    if (draft === null) await ctx.db.insert("drafts", { leagueId: league.leagueId, endedAt: at });
    else await ctx.db.patch("drafts", draft._id, { endedAt: at });
  });
}

test("S04.84 Home shows the line after the draft and not after the first deadline that follows", async () => {
  const league = await scoresLeague();
  await endedAt(league, DEADLINE - HOUR_MS);
  expect((await homeAt(league, DEADLINE - HOUR_MS + MINUTE_MS))?.draftReport).toBe(true);
  expect((await homeAt(league, DEADLINE + MINUTE_MS))?.draftReport).toBe(false);
});

test("S04.84 Home shows no line for a draft that hasn't ended", async () => {
  const league = await scoresLeague();
  await endedAt(league);
  expect((await homeAt(league, DEADLINE - HOUR_MS))?.draftReport).toBe(false);
});
