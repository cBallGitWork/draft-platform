import type { Infer } from "convex/values";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { sportmonksLineupMan } from "../../schema";
import { PREMIER_LEAGUE } from "../../shared/competitions";
import { SPORTMONKS_STAT_IDS } from "./sportmonksStats";

// Each man's first minute of a competition, noted from the live reads: what puts an unlinked man on
// the admin's list (fplLinksSync.ts; Craig, 12 Nov 2026: "Once he plays").

/** A man's first minute of a competition, null until a live read shows him playing it. */
export function firstMinuteOf(ctx: QueryCtx, playerCode: number, competition = PREMIER_LEAGUE) {
  return ctx.db
    .query("sportmonksFirstMinutes")
    .withIndex("by_playerCode_and_competition", (q) => q.eq("playerCode", playerCode).eq("competition", competition))
    .unique();
}

type LineupMan = Infer<typeof sportmonksLineupMan>;

const hasPlayed = (man: LineupMan) => man.stats.some(({ typeId, value }) => typeId === SPORTMONKS_STAT_IDS.minutes && value > 0);

/** Each man a live read shows playing his first minute of a match's competition, noted at `at`:
 *  only those the held read of the match didn't already show playing are looked up. */
export async function noteFirstMinutes(ctx: MutationCtx, fixtureCode: number, men: readonly LineupMan[], heldMen: readonly LineupMan[], at: number) {
  const before = new Set(heldMen.filter(hasPlayed).map(({ playerId }) => playerId));
  const starting = men.filter((man) => hasPlayed(man) && !before.has(man.playerId));
  if (starting.length === 0) return;
  const match = await ctx.db
    .query("sportmonksFixtures")
    .withIndex("by_code", (q) => q.eq("code", fixtureCode))
    .first();
  const competition = match?.competition;
  if (competition === undefined) return;
  for (const { playerId } of starting) {
    if ((await firstMinuteOf(ctx, playerId, competition)) === null) await ctx.db.insert("sportmonksFirstMinutes", { playerCode: playerId, competition, at });
  }
}
