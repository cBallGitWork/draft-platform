import { v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { areaShape } from "../lineup/pitchShape";
import { positionsNow } from "../positions/playerPositions";
import { latestSiteScoring } from "../scoring/siteVersions";
import { memberOf } from "../shared/leagueAccess";
import { periodTotals } from "./period";
import { DEFAULT_PERIOD, period, type Period } from "./periods";
import { isRanked, mainArea, panelTotals, per90PanelOf, type Weighed } from "./per90Figures";
import { checkShownStat, withOwnTotals } from "./playersList";

// The selected player's per-90 figures on Scouting (#1028; the approved picture): each stat his
// area's panel lists (per90Figures.ts), and the list's stat, per 90 over the period, with his
// percentile among the players whose main position is in his area and who have played
// RANKED_MINUTES or more over the period (Craig, 9 Nov 2026, on #1028, answer 2). The period is
// the list's (period.ts): the season, or the last 4 or 6 finished gameweeks. Compare (compare.ts)
// weighs its two players the same way. The players he is ranked among are the same whoever is
// selected, so `everyone` reads them once and the browser works out each panel (liveScouting.ts).

export const per90Figure = v.object({
  stat: v.string(),
  /** His total over the period. */
  total: v.number(),
  /** His figure per 90 minutes, or null with no minutes played. */
  perNinety: v.union(v.number(), v.null()),
  /** Where it stands among the area's ranked players, 0 to 100, or null while he isn't ranked. */
  percentile: v.union(v.number(), v.null()),
});

const per90Panel = v.object({
  /** His main position's area, which his figures are ranked within; null with no position yet. */
  area: v.union(areaShape, v.null()),
  /** Whether he has played enough minutes to be ranked. */
  ranked: v.boolean(),
  figures: v.array(per90Figure),
});
export type Per90Panel = Infer<typeof per90Panel>;

const weighedPlayer = v.object({
  code: v.number(),
  /** His main position's area; null for one too few minutes to be ranked, whom `areaOf` answers for,
   *  as for one with no position yet. */
  area: v.union(areaShape, v.null()),
  /** His totals over the period of the stats his panel shows (`panelTotals`), and his minutes. */
  totals: v.record(v.string(), v.number()),
});

/** Every player with totals over `period`, weighed for a per-90 panel, `stat` (as `figures` takes
 *  it) among his totals: asked once however many players are selected. Anyone not in the league is
 *  refused, as is a stat neither the catalogue nor the site's set holds. */
export const everyone = query({
  args: { leagueId: v.id("leagues"), stat: v.union(v.string(), v.null()), period },
  returns: v.array(weighedPlayer),
  handler: async (ctx, { leagueId, stat, period }): Promise<Infer<typeof weighedPlayer>[]> => {
    await memberOf(ctx, leagueId);
    const { ranked, unranked } = await weigher(ctx, leagueId, stat, period);
    return [...ranked, ...unranked].map(({ code, area, totals }) => ({ code, area, totals: panelTotals(area, totals, stat) }));
  },
});

/** The area of the player's main position now, or null with none: for a player `everyone` gives no
 *  area. Anyone not in the league is refused. */
export const areaOf = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number() },
  returns: v.union(areaShape, v.null()),
  handler: async (ctx, { leagueId, playerCode }) => {
    await memberOf(ctx, leagueId);
    return mainArea(await (await positionsNow(ctx, leagueId))(playerCode));
  },
});

/** The player's per-90 figures and percentiles over `period` (the season when left out), `stat`
 *  (the list's, a catalogue key, an own stat's of the site's latest set, or null) joining his
 *  area's as the last when it isn't one. Anyone not in the league is refused, as is a stat neither
 *  holds. The site asks `everyone` and `areaOf` instead; this stays for a page still open from
 *  before them, and can go in a later change. */
export const figures = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number(), stat: v.union(v.string(), v.null()), period: v.optional(period) },
  returns: per90Panel,
  handler: async (ctx, { leagueId, playerCode, stat, period = DEFAULT_PERIOD }): Promise<Per90Panel> => {
    await memberOf(ctx, leagueId);
    const { weighed, ranked } = await weigher(ctx, leagueId, stat, period);
    return per90PanelOf(await weighed(playerCode), ranked, stat);
  },
});

/** How the per-90 figures weigh players over the period `over`: `weighed` gives a player's main
 *  area and totals (the site's own stats worked out when `stat` is one), `ranked` is every player
 *  with enough minutes to be ranked, weighed, and `unranked` every other with totals, his area left
 *  null. A stat neither the catalogue nor the site's set holds is refused. */
export async function weigher(ctx: QueryCtx, leagueId: Id<"leagues">, stat: string | null, over: Period) {
  const set = await latestSiteScoring(ctx);
  if (stat !== null) checkShownStat(stat, set.ownStats ?? []);
  const positionsOf = await positionsNow(ctx, leagueId);
  const { totals } = await periodTotals(ctx, over);
  const totalsNow = (code: number) => withOwnTotals(totals.get(code), stat, set) ?? {};
  const weighed = async (code: number): Promise<Weighed> => ({ area: mainArea(await positionsOf(code)), totals: totalsNow(code) });
  // Only a ranked player's positions are read: no one else is a peer.
  const held = [...totals];
  const ranked = await Promise.all(held.filter(([, his]) => isRanked(his)).map(async ([code]) => ({ code, ...(await weighed(code)) })));
  const unranked = held.filter(([, his]) => !isRanked(his)).map(([code]) => ({ code, area: null, totals: totalsNow(code) }));
  return { weighed, ranked, unranked };
}
