import type { MutationCtx } from "../_generated/server";
import { gameweeksWithNoFinal, recordFinal } from "../scoring/gameweekFinals";
import { datedCodes, gameweekFixtures } from "../shared/fixtures";
import { allLocked, statusOf } from "./matchStats";

/** Records, for each gameweek of the season held that is final but holds no moment it went final
 *  (one final before matchStats.ts recorded it, #3362), its last match's lock, or its first kickoff
 *  where no lock moment is held, so no scoring fix after it reaches it (spec/14 S14.39, S14.41).
 *  Returns how many it recorded; run again, it records none. */
export async function recordHeldFinals(ctx: MutationCtx): Promise<number> {
  let recorded = 0;
  for (const { gameweek, firstKickoff } of await gameweeksWithNoFinal(ctx)) {
    const codes = datedCodes(await gameweekFixtures(ctx, gameweek, "its final moment can't be told"));
    if (!(await allLocked(ctx, codes))) continue;
    const locks = await Promise.all(codes.map(async (code) => (await statusOf(ctx, code))?.lockedAt ?? firstKickoff));
    await recordFinal(ctx, gameweek, Math.max(firstKickoff, ...locks));
    recorded += 1;
  }
  return recorded;
}
