import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { cardLinesIn } from "../positions/playerLines";
import { findRow, positionsNow } from "../positions/playerPositions";
import { clubRecord, position } from "../schema";
import { memberOf } from "../shared/leagueAccess";
import { clubByCode, clubOf, heldPlayerByCode } from "../shared/players";
import { ownerOf } from "../squads/squadPlace";
import { MINUTES_STAT } from "../stats/matchRecords";
import { claimableFromOf } from "../waivers/waiverPlayers";
import { COMPARED_PLAYERS } from "./comparedPlayers";
import { per90Figure, weigher } from "./per90";
import { DEFAULT_PERIOD, period } from "./periods";
import { per90FiguresIn, totalOf } from "./per90Figures";
import type { WithFirstRun } from "./playersList";
import { pointsPositions, shownSeasonPoints } from "./shownSeasonPoints";

// Two players side by side (spec/19, The players list: "Two players side by side, to compare";
// #373; the approved picture's compare, #1028), for anyone in the league: who each is and who owns
// him here, his season points (the players list's, seasonPoints.ts), his minutes, and each stat of
// the first player's area with his total, per 90 and percentile against that area, weighed as the
// selected player's panel weighs him (per90.ts). Every stat is open to everyone (spec/19).

const comparedPlayer = v.object({
  code: v.number(),
  name: v.string(),
  fullName: v.string(),
  club: clubRecord,
  positions: v.array(position),
  /** The team in this league that owns him, or null for nobody's. */
  ownerTeamName: v.union(v.string(), v.null()),
  /** While he is on waivers, from when a run may take him, as the players list has it. */
  onWaivers: v.union(v.object({ claimableFrom: v.number() }), v.null()),
  /** His points under the site's scoring, as on the players list: last season's before the new
   *  season's first match (shownSeasonPoints.ts), or null ("—") while none is priced. */
  seasonPoints: v.union(v.number(), v.null()),
  /** His minutes over the period (period.ts), as his per-90 figures are. */
  minutes: v.number(),
  /** His per-90 figures (per90.ts) for the first player's area's stats and the list's stat, ranked
   *  against that area, so the two line up row by row; none while the first has no position. */
  figures: v.array(per90Figure),
});
type ComparedRow = Infer<typeof comparedPlayer>;
/** A compared player as the screen shows him: on waivers, with the run that can first take him. */
export type ComparedPlayer = WithFirstRun<ComparedRow>;
export type Comparison = ComparedPlayer[];

/** The players with these codes, in that order, side by side, with their minutes and per-90
 *  figures over `period` (the list's, the season when left out) for the first's area and `stat`
 *  (the list's, or null). Anyone not in the league is refused, as is asking
 *  for other than two players, the same one twice, one the football sync doesn't hold, or a stat
 *  neither the catalogue nor the site's set holds. */
export const players = query({
  args: { leagueId: v.id("leagues"), codes: v.array(v.number()), stat: v.union(v.string(), v.null()), period: v.optional(period) },
  returns: v.array(comparedPlayer),
  handler: async (ctx, { leagueId, codes, stat, period = DEFAULT_PERIOD }): Promise<ComparedRow[]> => {
    await memberOf(ctx, leagueId);
    if (codes.length !== COMPARED_PLAYERS || new Set(codes).size !== COMPARED_PLAYERS) {
      throw new Error(`Compare ${COMPARED_PLAYERS} different players, not ${codes.join(", ")}`);
    }
    const positionsOfNow = await positionsNow(ctx, leagueId);
    const { pointsOf: seasonPointsOf } = await shownSeasonPoints(ctx, leagueId, codes);
    const lineOf = await cardLinesIn(ctx, leagueId);
    const ownerOfCode = await ownerOf(ctx, leagueId);
    const { weighed, ranked } = await weigher(ctx, leagueId, stat, period);
    const { area } = await weighed(codes[0]);
    return Promise.all(
      codes.map(async (code) => {
        const player = await heldPlayerByCode(ctx, code, `No player ${code} is held to compare`);
        const positions = await positionsOfNow(code);
        const { totals } = await weighed(code);
        const owner = await ownerOfCode(code);
        const claimableFrom = owner === null ? await claimableFromOf(ctx, leagueId, code) : null;
        return {
          code,
          name: player.name,
          fullName: player.fullName,
          club: clubOf(await clubByCode(ctx, player.clubCode)),
          positions,
          ownerTeamName: owner?.name ?? null,
          onWaivers: claimableFrom === null ? null : { claimableFrom },
          seasonPoints: seasonPointsOf(code, pointsPositions(positions, (await findRow(ctx, code))?.starts ?? []), await lineOf(code)),
          minutes: totalOf(totals, MINUTES_STAT),
          figures: area === null ? [] : per90FiguresIn(area, totals, ranked, stat),
        };
      }),
    );
  },
});
