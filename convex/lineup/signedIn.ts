import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { gameModeOf } from "../rules/gameMode";
import type { PlayerCode } from "../shared/players";
import { droppedStarter } from "../stars/bestRole";
import { starsLookupIn } from "../stars/playerStars";
import type { RoleStars } from "../stars/starsShape";
import { stillKept, type LineupMode, type PlayerPositions } from "./lineup";
import { lineupPlayersIn } from "./lineupPlayers";
import { rowInForce, writeRowFor } from "./lineupRows";
import { pickFirstLineupAgain } from "./lineups";
import { playsCell } from "./pitch";

// A man signed for a starter goes straight into his slot (spec/05 `S05.76`): a free agent pickup
// (../waivers/freeAgents.ts) or a bid won (../waivers/waiverRun.ts) that names a starter to drop.
// Every other way into a squad leaves him at the end of the bench (lineup.ts `reconciled`).

/** A signing and the man dropped for him. */
export type Swap = { signed: PlayerCode; dropped: PlayerCode };

type Eleven = Pick<Doc<"lineups">, "starters" | "bench">;

/** The lineup with each man signed for a starter in that starter's slot, on the role he'd get
 *  dropped into it on, the swaps taken in the order they were made. He goes in only if he can play
 *  the slot, or in classic mode is locked to the same line. Null if nobody goes in. Pure. */
export function withSigningsIn(
  lineup: Eleven,
  swaps: readonly Swap[],
  positions: PlayerPositions,
  mode: LineupMode,
  ratingsOf: (playerCode: PlayerCode) => readonly RoleStars[],
): Eleven | null {
  let { starters, bench } = lineup;
  let anyIn = false;
  for (const { signed, dropped } of swaps) {
    const slot = starters.find(({ playerCode }) => playerCode === dropped);
    // One signed back since the lineup was saved may still be named in it: his old slot is his.
    if (slot === undefined || starters.some(({ playerCode }) => playerCode === signed)) continue;
    const his = positions.get(signed) ?? [];
    const line = mode.classic ? (mode.lines.get(signed) ?? null) : null;
    const fits = mode.classic ? line !== null && line === mode.lines.get(dropped) : playsCell(his, slot);
    if (!fits) continue;
    const inHisSlot = droppedStarter(signed, slot, starters, ratingsOf(signed), his);
    starters = starters.map((starter) => (starter === slot ? inHisSlot : starter));
    bench = bench.filter((playerCode) => playerCode !== signed);
    anyIn = true;
  }
  return anyIn ? { starters, bench } : null;
}

/** After a team's signings, in the order they were made: its first lineup is picked again if it
 *  still holds one, and in a saved lineup each man signed for a starter takes his slot, from the
 *  next gameweek not yet begun. The rest of the lineup stays as its manager set it. */
export async function lineupAfterSigning(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, swaps: readonly Swap[]): Promise<void> {
  await pickFirstLineupAgain(ctx, leagueId, teamId);
  if (swaps.length === 0) return;
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  if (next.kind !== "open") return;
  const { season, gameweek: fromGameweek } = next;
  const row = await rowInForce(ctx, leagueId, teamId, fromGameweek);
  if (row === null || row.firstLineup === true) return;
  const rules = season.inGameweek(fromGameweek);
  const signed = swaps.map((swap) => swap.signed);
  const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, [...new Set(swaps.flatMap((swap) => [swap.signed, swap.dropped]))]);
  const lineup = withSigningsIn(row, swaps, positions, mode, await starsLookupIn(ctx, signed, gameModeOf(rules)));
  if (lineup === null) return;
  const kept = stillKept(row, lineup.starters);
  await writeRowFor(ctx, leagueId, teamId, fromGameweek, row, () => ({
    ...lineup,
    classic: row.classic,
    instructions: row.instructions,
    keptOutOfPosition: kept.length > 0 ? kept : undefined,
    firstLineup: undefined,
  }));
}
