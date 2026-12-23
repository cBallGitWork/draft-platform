import type { MutationCtx } from "../../../convex/_generated/server";
import type { PlayerMatchRecord } from "../../../convex/stats/matchRecords";
import { FORMATION_PLACES } from "../../../convex/positions/positionTables";
import { completeRecord } from "./footballRows.harness";
import { MADE_UP_CODES } from "./test.harness";

// Past seasons' starts as the balance lab reads them (balanceLab.ts): where a starter lined up, and
// his record of a past match, for the lab's tests and the roles' backtest's.

export type StartPlace = NonNullable<PlayerMatchRecord["formationPlace"]>;

/** An XI's places in a formation the table draws, keeper first, line by line. */
export const placesIn = (formation: string): StartPlace[] => [
  { formation, line: 0, place: 0 },
  ...FORMATION_PLACES[formation].flatMap((line, index) => line.map((_, place) => ({ formation, line: index + 1, place }))),
];

export const KEEPER = placesIn("4-4-2")[0];
export const STRIKER = placesIn("4-4-2").at(-1)!;
/** A formation the table doesn't draw, so a start in it has no position. */
export const UNDRAWN: StartPlace = { formation: "4-6-0", line: 2, place: 0 };

/** The past season these starts are in, and its matches' kickoffs, `match` counted from 1. */
export const PAST_SEASON = 2024;
export const pastKickoff = (match: number) => Date.UTC(PAST_SEASON, 8, match);
/** Clear of any match a test holds this season. */
const pastCode = (match: number) => MADE_UP_CODES + match;

/** One past match, dropped as the season's load holds it, with each man's record of it. */
export async function holdPastMatch(
  ctx: MutationCtx,
  match: number,
  men: readonly { player: number; club: number; at?: StartPlace; stats: Record<string, number>; started?: boolean; arrived?: boolean }[],
): Promise<void> {
  await ctx.db.insert("fixtures", { code: pastCode(match), gameweek: match, homeClubCode: men[0].club, awayClubCode: men[0].club, kickoff: pastKickoff(match), droppedAt: 1 });
  for (const { player, club, at, stats, started, arrived } of men) {
    const record = completeRecord(player, pastCode(match), stats, { season: PAST_SEASON, started, arrived });
    await ctx.db.insert("playerMatchStats", { ...record, state: "locked", clubCode: club, ...(at && { formationPlace: at }) });
  }
}
