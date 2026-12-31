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
const CLUBS: Club[] = Array.from({ length: 6 }, (_, index) => ({ code: 600 + index, name: `Club ${index}`, shortName: `K${index}` }));
/** How many of each position the pool holds, best first: the points each starts from. */
const POOL: [Position, number, number][] = [
  ["W", 40, 300],
  ["GK", 30, 280],
  ["ST", 25, 200],
  ["FB", 25, 150],
  ["CB", 30, 120],
  ["CM", 30, 100],
  ["CDM", 10, 90],
];
const PLAYERS: (HeldPlayer & { points: number })[] = POOL.flatMap(([position, count, best], kind) =>
  Array.from({ length: count }, (_, index) => {
    const code = 20_000 + 100 * kind + index;
    return { code, name: `${position} ${index}`, fullName: `${position} ${index}`, clubCode: CLUBS[index % CLUBS.length].code, positions: [position], points: best - index };
  }),
);
const FORMATIONS = FIRST_PRESETS.map(({ cells }) => cells);
const MINIMUMS = HELD_FIRST_RULES.squad.minimumByArea!;

/** A league of nine teams with no manager, drafting 16 rounds from the pool, its draft not started. */
async function autoPickedLeague() {
  const { t, leagueId, teams } = await freshLeague({ managers: managersNamed(TEAMS), maxTeams: TEAMS });
  await t.run(async (ctx) => {
    await insertClubs(ctx, CLUBS);
    await insertPlayers(ctx, PLAYERS.map(({ points: _points, ...player }) => player));
    for (const { code, positions, points } of PLAYERS) await insertSeasonPoints(ctx, 2025, code, { [positions[0]]: points });
    for (const team of teams) await ctx.db.patch("teams", team, { managerEmail: undefined });
  });
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { minimum: 11, maximum: ROUNDS }, maxPerClub: null } }));
  return { t, leagueId, teams, ...draftSteps(() => ({ t, leagueId })) };
}

/** Each team's finished squad, by the positions its players hold. */
async function squadsOf({ t, teams }: { t: Awaited<ReturnType<typeof autoPickedLeague>>["t"]; teams: Id<"teams">[] }) {
  const rows = await t.run((ctx) => ctx.db.query("squadPlayers").collect());
  const byCode = new Map(PLAYERS.map((player) => [player.code, player]));
  return teams.map((team) =>
    rows.filter(({ teamId }) => teamId === team).map(({ playerCode }) => {
      const { clubCode, positions } = byCode.get(playerCode)!;
      return { clubCode, positions, areas: areasOf(positions) };
    }),
  );
}

/** The draft run to its end, every pick auto-picked: each squad, by the positions its players hold. */
async function draftedSquads(ranked: boolean) {
  const league = await autoPickedLeague();
  if (ranked) {
    // The admin's ranking is the points order: a ranking holds the same trap.
    const codes = [...PLAYERS].sort((one, other) => other.points - one.points).map(({ code }) => code);
    await league.t.run((ctx) => ctx.db.insert("draftRanking", { players: codes.map((code, index) => ({ code, rank: index + 1 })), uploadedAt: Date.now() }));
  }
  await league.start();
  for (let pick = 0; pick <= TEAMS * ROUNDS; pick++) await league.pass(PICK_GAP_MS);
  return squadsOf(league);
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
});
