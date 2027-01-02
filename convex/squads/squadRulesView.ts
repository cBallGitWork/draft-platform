import { v, type Infer } from "convex/values";
import { AREAS, areasOf, type Area } from "../lineup/pitch";
import { areaShape } from "../lineup/pitchShape";
import type { Position } from "../positions/positionTables";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { clubRecord } from "../schema";
import { minimumsFilled } from "./areaMinimums";

// The Squad tab's Rules view (#1006; spec/12, My team's tabs: "your squad against the league's
// limits"): one row per limit, each naming the players it counts (Craig, 6 Nov 2026). A club row
// shows only when the league sets a club maximum, and an area row only when it sets that area's
// minimum. A player who plays two areas fills whichever minimum helps the squad (spec/03, Squad
// make-up; areaMinimums.ts), and is named there once. Pure: no I/O. The tab's counts are
// squadLimits.ts's.

export const squadLimit = v.union(
  v.object({
    kind: v.literal("size"),
    /** Every player held, by id: the players the football sync no longer holds count too, in
     *  `count`, but have no name to show. */
    players: v.array(v.number()),
    count: v.number(),
    minimum: v.number(),
    maximum: v.number(),
  }),
  v.object({ kind: v.literal("area"), area: areaShape, players: v.array(v.number()), minimum: v.number() }),
  v.object({ kind: v.literal("club"), club: clubRecord, players: v.array(v.number()), maximum: v.number() }),
);
export type SquadLimit = Infer<typeof squadLimit>;
type Club = Infer<typeof clubRecord>;

/** A held player as the limits read him: `minimumAreas`, when given, are the areas whose minimums
 *  he can fill in place of those his positions play (the admin's area for a player no feed has
 *  placed, spec/06 `S06.1`). */
export type LimitPlayer = { playerId: number; positions: readonly Position[]; club: Club; minimumAreas?: readonly Area[] };

const minimumAreasOf = ({ positions, minimumAreas }: LimitPlayer): readonly Area[] => minimumAreas ?? areasOf(positions);

/** The squad's rows against the league's squad rules, in the view's order: its size, then each
 *  area back to front, then each club, most players first. None with no rules. */
export function squadLimits(players: readonly LimitPlayer[], unheld: number, squad: LeagueRules["squad"] | null): SquadLimit[] {
  if (squad === null) return [];
  const { size, minimumByArea, maxPerClub } = squad;
  const codes = players.map(({ playerId }) => playerId);
  return [
    ...(size === null ? [] : [{ kind: "size" as const, players: codes, count: players.length + unheld, ...size }]),
    ...(minimumByArea === null ? [] : areaLimits(players, minimumByArea)),
    ...(maxPerClub === null ? [] : clubLimits(players, maxPerClub)),
  ];
}

/** One row for each area with a minimum: who fills it, and each player who fills none named under
 *  the first area with a row he plays, his main position's first. */
function areaLimits(players: readonly LimitPlayer[], minimums: Readonly<Record<Area, number>>): SquadLimit[] {
  const filled = minimumsFilled(players.map(minimumAreasOf), minimums);
  const named = players.map((player, index) => filled[index] ?? [...areasOf(player.positions.slice(0, 1)), ...minimumAreasOf(player)].find((area) => minimums[area] > 0) ?? null);
  return AREAS.filter((area) => minimums[area] > 0).map((area) => ({
    kind: "area" as const,
    area,
    players: players.filter((_, index) => named[index] === area).map(({ playerId }) => playerId),
    minimum: minimums[area],
  }));
}

/** One row for each club the squad holds a player from, most players first, then by club short name. */
function clubLimits(players: readonly LimitPlayer[], maximum: number): SquadLimit[] {
  const byClub = new Map<number, { club: Club; players: number[] }>();
  for (const { playerId, club } of players) {
    const held = byClub.get(club.clubId) ?? { club, players: [] };
    byClub.set(club.clubId, { club, players: [...held.players, playerId] });
  }
  return [...byClub.values()]
    .sort((one, other) => other.players.length - one.players.length || one.club.shortName.localeCompare(other.club.shortName))
    .map(({ club, players: codes }) => ({ kind: "club" as const, club, players: codes, maximum }));
}
