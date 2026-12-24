import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { STAT_CATALOGUE } from "../scoring/statCatalogueList";
import { fixtureByCode } from "../football/matches/fixtures";
import { inPremierLeague } from "../shared/competitions";
import { adminOf, refuse } from "../shared/leagueAccess";
import { rescoreLiveHolding } from "../shared/liveRescore";
import { refuseTestGameweeks } from "../shared/testGameweeks";
import { handSetFigureOf } from "../stats/handSetStats";
import { asRecord } from "../stats/matchRecords";
import { matchRecordOf, statusOf } from "../stats/matchRecordReads";
import { writeRecords, writeRows } from "../stats/matchRecordWrites";
import { matchStatEditRefusals } from "./matchStatEditWords";

// The admin setting a man's match stat by hand (spec/07 S07.13, S07.17, S07.19; #3877, part of #2194):
// his figure is kept apart from the feed's (schema/matchStats.ts's matchStatEdits) and laid over
// every read (stats/handSetStats.ts), so it counts in every league until he clears it. Only the admin
// can, never a commissioner, and nobody once the match has locked: a man's points then change by the
// override (spec/14 S14.2).

const statArgs = { fixtureCode: v.number(), playerCode: v.number(), stat: v.string() };

/** The admin sets his `stat` in the match to `value`, standing over every later read (`S07.17`). */
export const setStat = mutation({
  args: { ...statArgs, value: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, playerCode, stat, value }) => {
    const by = await adminOf(ctx);
    if (!STAT_CATALOGUE.some((entry) => entry.stat === stat)) refuse(matchStatEditRefusals.notAStat);
    if (!Number.isInteger(value) || value < 0) refuse(matchStatEditRefusals.notAFigure);
    const row = await editableRecord(ctx, fixtureCode, playerCode);
    const figure = await handSetFigureOf(ctx, fixtureCode, playerCode, stat);
    const at = Date.now();
    if (figure === null) await ctx.db.insert("matchStatEdits", { fixtureCode, playerCode, stat, value, feed: row.stats[stat], by, at });
    else await ctx.db.patch("matchStatEdits", figure._id, { value, by, at });
    await writeHisStats(ctx, row, { ...row.stats, [stat]: value });
    return null;
  },
});

/** The admin clears his figure: the feed's, or full time's worked-out one, counts again (`S07.17`). */
export const clearStat = mutation({
  args: statArgs,
  returns: v.null(),
  handler: async (ctx, { fixtureCode, playerCode, stat }) => {
    await adminOf(ctx);
    const row = await editableRecord(ctx, fixtureCode, playerCode);
    const figure = (await handSetFigureOf(ctx, fixtureCode, playerCode, stat)) ?? refuse(matchStatEditRefusals.notSet);
    await ctx.db.delete("matchStatEdits", figure._id);
    const stats = { ...row.stats };
    if (figure.feed === undefined) delete stats[stat];
    else stats[stat] = figure.feed;
    await writeHisStats(ctx, row, stats);
    return null;
  },
});

/** His record in the match, refused where he has none, the match has locked (`S07.19`) or is in a
 *  gameweek test mode has finished (spec/20 S20.47). */
async function editableRecord(ctx: MutationCtx, fixtureCode: number, playerCode: number): Promise<Doc<"playerMatchStats">> {
  // Only a Premier League gameweek is ever one of test mode's.
  await refuseTestGameweeks(ctx, [(await fixtureByCode(ctx, fixtureCode))?.gameweek]);
  if ((await statusOf(ctx, fixtureCode))?.state === "locked") refuse(matchStatEditRefusals.locked);
  return (await matchRecordOf(ctx, fixtureCode, playerCode)) ?? refuse(matchStatEditRefusals.noRecord);
}

/** His record written with `stats`, his season rows moved where the match is past full time, and the
 *  live scores of each league holding him asked for again: no other team's points move. */
async function writeHisStats(ctx: MutationCtx, row: Doc<"playerMatchStats">, stats: Record<string, number>): Promise<void> {
  const write = { competition: row.competition, records: [{ ...asRecord(row), stats }], held: new Map([[row.playerCode, row]]), state: row.state, byHand: true };
  // Still being played, no season row counts its records yet (livePrints.ts).
  if ((await statusOf(ctx, row.fixtureCode)) === null) await writeRows(ctx, write);
  else await writeRecords(ctx, write);
  if (inPremierLeague(row)) await rescoreLiveHolding(ctx, row.playerCode);
}
