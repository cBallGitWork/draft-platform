import { v } from "convex/values";
import { query } from "../_generated/server";
import { withOwnStats } from "../scoring/ownStats";
import { siteScoringInForce } from "../scoring/siteVersions";
import { managerOf } from "../shared/leagueAccess";
import { newestSeasonWithTotals, playerSeasonTotals } from "../stats/seasonStats";
import { starsRows } from "../stars/starsRefresh";
import { LEAST_MATCHES_RATED } from "../shared/starsShape";
import { areaShape } from "./pitchShape";
import { roleSeasonOf, roleSeasonShape } from "./roleSeasonFigures";

/** His season per 90 for the stats each role in `area` scores, ranked among the players his stars are:
 *  everyone who can play the area with LEAST_MATCHES_RATED counted matches (Craig, 25 Dec 2026;
 *  spec/05 `S05.87`). Refused for anyone who runs no team in the league. It reads every stars row and
 *  the area's players' season totals, so its cost grows with players, never with teams. */
export const inArea = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number(), area: areaShape },
  returns: roleSeasonShape,
  handler: async (ctx, { leagueId, playerCode, area }) => {
    await managerOf(ctx, leagueId);
    const set = await siteScoringInForce(ctx);
    const season = await newestSeasonWithTotals(ctx);
    const totalsOf = async (code: number) => (season === null ? {} : withOwnStats(await playerSeasonTotals(ctx, season, code), set));
    const rows = await starsRows(ctx);
    const ranked = rows.filter((row) => row.matches >= LEAST_MATCHES_RATED && row.ratings.some((rating) => rating.area === area)).map((row) => row.playerCode);
    const roles = (rows.find((row) => row.playerCode === playerCode)?.ratings ?? []).filter((rating) => rating.area === area).map(({ role }) => role);
    const peers = await Promise.all(ranked.map(totalsOf));
    return roleSeasonOf({ totals: await totalsOf(playerCode), ranked: ranked.includes(playerCode) }, peers, roles, set);
  },
});
