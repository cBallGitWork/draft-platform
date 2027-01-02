import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { rolesFor } from "../../../convex/lineup/roles";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules, holdGameweeks, NEXT } from "../../support/convex/leagueRules.harness";
import { draftSteps, savedOutsideTheDraft } from "../../support/convex/draft.harness";
import { ANN, BOB, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";

// A pick made after the manager has saved his lineup mid-draft still goes onto the pitch, into an
// open slot he plays, and nobody the manager placed moves; with none open, onto the bench (spec/05
// `S05.49`; #4401).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const player = (code: number, positions: HeldPlayer["positions"], club = ARSENAL): HeldPlayer => ({
  playerId: code,
  name: `Player ${code}`,
  fullName: `Player ${code}`,
  clubId: club.clubId,
  positions,
});
const [RAYA, SALIBA, SAKA, HAALAND, RICE, PICKFORD] = [1, 2, 3, 4, 5, 6];
const ANNS = [player(RAYA, ["GK"]), player(SALIBA, ["CB"]), player(SAKA, ["W"]), player(HAALAND, ["ST"], CHELSEA), player(RICE, ["CM"]), player(PICKFORD, ["GK"], CHELSEA)];
/** Bob's picks, all central midfielders at Chelsea. */
const BOB_PICKS = [11, 12, 13, 14, 15, 16].map((code) => player(code, ["CM"], CHELSEA));

const { as, start, pickAndWait: pick } = draftSteps(() => ({ t, leagueId }));
const annsLineup = () => t.run((ctx) => lineupInGameweek(ctx, leagueId, teams[0], NEXT));

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [...ANNS, ...BOB_PICKS]);
  });
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum: 6 }, minimumByArea: null, maxPerClub: null } }));
  await holdGameweeks(t, { next: NEXT });
  await start();
  // The snake with two teams: Ann, Bob, Bob, Ann, Ann, Bob, Bob, Ann, Ann…
  await pick(ANN, RAYA);
  await pick(BOB, BOB_PICKS[0].playerId);
  await pick(BOB, BOB_PICKS[1].playerId);
  await pick(ANN, SALIBA);
  await pick(ANN, SAKA);
  await pick(BOB, BOB_PICKS[2].playerId);
  await pick(BOB, BOB_PICKS[3].playerId);
});

/** Ann gives Saka another role on Tactics, which saves by itself: her lineup is her own now. */
async function annGivesSakaAnotherRole(): Promise<string> {
  const lineup = await annsLineup();
  const cells = lineup.starters.map(({ area, lane }) => ({ area, lane }));
  const saka = lineup.starters.find(({ playerId }) => playerId === SAKA)!;
  const role = rolesFor(saka, cells, ["W"]).find(({ key }) => key !== saka.role)!.key;
  const starters = lineup.starters.map((starter) => (starter.playerId === SAKA ? { ...starter, role } : starter));
  await savedOutsideTheDraft(t, leagueId, async () => (await as(ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters, bench: lineup.bench } }));
  return role;
}

describe("a pick after the manager has saved mid-draft (S05.49, #4401)", () => {
  test("S05.49 goes into an open slot he plays, and the manager's own change stands", async () => {
    const role = await annGivesSakaAnotherRole();
    const before = (await annsLineup()).starters;
    await pick(ANN, HAALAND);
    await pick(ANN, RICE);

    const lineup = await annsLineup();
    expect(lineup.starters.map(({ playerId }) => playerId).sort()).toEqual([RAYA, SALIBA, SAKA, HAALAND, RICE].sort());
    expect(lineup.bench).toEqual([]);
    expect(lineup.starters).toEqual(expect.arrayContaining(before));
    expect(lineup.starters.find(({ playerId }) => playerId === SAKA)?.role).toBe(role);
    expect(lineup.starters.find(({ playerId }) => playerId === HAALAND)).toMatchObject({ area: "attack" });
  });

  test("S05.49 is benched when no open slot is one he plays", async () => {
    await annGivesSakaAnotherRole();
    const before = (await annsLineup()).starters;
    await pick(ANN, PICKFORD);

    const lineup = await annsLineup();
    expect(lineup.starters).toEqual(before);
    expect(lineup.bench).toEqual([PICKFORD]);
  });
});
