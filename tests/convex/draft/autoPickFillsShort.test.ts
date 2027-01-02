import { describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { fieldsEleven } from "../../../convex/draft/fieldsEleven";
import { areasOf } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import type { Position } from "../../../convex/positions/positionTables";
import { draftSteps } from "../../support/convex/draft.harness";
import { insertClubs, insertPlayers, insertSeasonPoints, type Club, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules, HELD_FIRST_RULES } from "../../support/convex/leagueRules.harness";
import { freshLeague, managersNamed } from "../../support/convex/leagues.harness";
import { ROWS_TO_THE_CAP } from "../../support/convex/test.harness";

// After his queue, auto-pick takes a player who fills a place his squad is still short of, for an
// area's minimum or an eleven, before anyone else, and never a third keeper outside his queue while
// anyone else can be picked (spec/04, Auto-pick; Craig, 31 Dec 2026: "Yes, save and build"; S04.75).
// Nine teams of 16, none with a manager, so every pick is auto-picked, from a pool whose best are
// wingers and keepers: the order alone would give squads of them.

const TEAMS = 9;
const ROUNDS = 16;
const CLUBS: Club[] = Array.from({ length: 6 }, (_, index) => ({ clubId: 600 + index, name: `Club ${index}`, shortName: `K${index}` }));
/** How many of each position a pool holds, best first: the points each starts from. */
type Pool = [Position, number, number][];
const POOL: Pool = [
  ["W", 40, 300],
  ["GK", 30, 280],
  ["ST", 25, 200],
  ["FB", 25, 150],
  ["CB", 30, 120],
  ["CM", 30, 100],
  ["CDM", 10, 90],
];
/** Wingers and full-backs first, strikers and centre-backs last, as the second playtest's pools
 *  (S04.78): the formations and minimums alone let wingers and full-backs stand in for them. */
const STRIKERS_LAST: Pool = [
  ["W", 40, 300],
  ["GK", 30, 280],
  ["FB", 50, 250],
  ["CM", 30, 200],
  ["CDM", 10, 190],
  ["CB", 30, 60],
  ["ST", 25, 50],
];
type PoolPlayer = HeldPlayer & { points: number };
const playersOf = (pool: Pool): PoolPlayer[] =>
  pool.flatMap(([position, count, best], kind) =>
    Array.from({ length: count }, (_, index) => {
      const code = 20_000 + 100 * kind + index;
      return { playerId: code, name: `${position} ${index}`, fullName: `${position} ${index}`, clubId: CLUBS[index % CLUBS.length].clubId, positions: [position], points: best - index };
    }),
  );
const FORMATIONS = FIRST_PRESETS.map(({ cells }) => cells);
const MINIMUMS = HELD_FIRST_RULES.squad.minimumByArea!;

/** A league of nine teams with no manager, drafting 16 rounds from `players`, its draft not started. */
async function autoPickedLeague(players: readonly PoolPlayer[]) {
  const { t, leagueId, teams } = await freshLeague({ managers: managersNamed(TEAMS), maxTeams: TEAMS });
  await t.run(async (ctx) => {
    await insertClubs(ctx, CLUBS);
    await insertPlayers(ctx, players.map(({ points: _points, ...player }) => player));
    for (const { playerId, positions, points } of players) await insertSeasonPoints(ctx, 2025, playerId, { [positions[0]]: points });
    for (const team of teams) await ctx.db.patch("teams", team, { managerEmail: undefined });
  });
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { minimum: 11, maximum: ROUNDS }, maxPerClub: null } }));
  return { t, leagueId, teams, ...draftSteps(() => ({ t, leagueId })) };
}

/** Each team's finished squad, by the positions its players hold. */
async function squadsOf({ t, teams }: { t: Awaited<ReturnType<typeof autoPickedLeague>>["t"]; teams: Id<"teams">[] }, players: readonly PoolPlayer[]) {
  const rows = await t.run((ctx) => ctx.db.query("squadPlayers").collect());
  const byCode = new Map(players.map((player) => [player.playerId, player]));
  return teams.map((team) =>
    rows.filter(({ teamId }) => teamId === team).map(({ playerId }) => {
      const { clubId, positions } = byCode.get(playerId)!;
      return { clubId, positions, areas: areasOf(positions) };
    }),
  );
}

/** The draft run to its end, every pick auto-picked: each squad, by the positions its players hold. */
async function draftedSquads(ranked: boolean, pool: Pool = POOL) {
  const players = playersOf(pool);
  const league = await autoPickedLeague(players);
  if (ranked) {
    // The admin's ranking is the points order: a ranking holds the same trap.
    const codes = [...players].sort((one, other) => other.points - one.points).map(({ playerId }) => playerId);
    await league.t.run((ctx) => ctx.db.insert("draftRanking", { players: codes.map((code, index) => ({ playerId: code, rank: index + 1 })), uploadedAt: Date.now() }));
  }
  await league.start();
  for (let pick = 0; pick <= TEAMS * ROUNDS; pick++) await league.pass(PICK_GAP_MS);
  return squadsOf(league, players);
}

describe("nine teams of 16, all on auto-pick (S04.75)", () => {
  for (const ranked of [false, true])
    test(`S04.75: from ${ranked ? "the admin's ranking" : "last season's points"}, every squad can field eleven and none has a third keeper`, ROWS_TO_THE_CAP, async () => {
      const squads = await draftedSquads(ranked);
      for (const squad of squads) {
        expect(squad).toHaveLength(ROUNDS);
        expect(squad.filter(({ positions }) => positions.includes("GK"))).toHaveLength(2);
        const [last, ...rest] = squad;
        expect(fieldsEleven(rest, 0, MINIMUMS, [], FORMATIONS)(last)).toBe(true);
      }
    });

  // For auto-pick, a squad with no striker or no centre-back is short of one too (Craig, 1 Jan 2027:
  // "Yep keep building"). The pool holds a striker and a centre-back for every team.
  test("S04.78: with strikers and centre-backs ranked last, every squad ends with a striker and a centre-back", ROWS_TO_THE_CAP, async () => {
    for (const squad of await draftedSquads(false, STRIKERS_LAST))
      for (const position of ["ST", "CB"] as const) expect(squad.some(({ positions }) => positions.includes(position))).toBe(true);
  });
});
