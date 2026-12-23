import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { InstructionPair } from "../../../convex/lineup/instructions";
import type { Lineup } from "../../../convex/lineup/lineup";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { tacticsOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { actingAs, addManagers, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { FOUR_FOUR_TWO, holdSquad, NEXT, SQUAD_CLUB } from "../../support/convex/lineupSquad.harness";

// A lineup's two team instructions, saved with it (spec/05, Team instructions; #990): only ones its
// formation offers, and until its manager picks, the formation's defaults.

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) }));
  const [annsTeam] = await addManagers(t, leagueId, [ANN]);
  await t.run((ctx) => ctx.db.insert("clubs", SQUAD_CLUB));
  await holdSquad(t, leagueId, annsTeam);
});

const ann = async () => {
  const person = await actingAs(t, ANN);
  return {
    save: (lineup: Lineup, instructions?: InstructionPair) =>
      person.mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...lineup.starters], bench: [...lineup.bench], instructions } }),
    picked: async () => {
      const tactics = await tacticsOf(person, leagueId);
      if (tactics.kind !== "open") throw new Error(`No gameweek open: ${tactics.kind}`);
      return tactics.picked;
    },
  };
};

test("a 4-4-2 saved with none picked holds its defaults, Play out from the back and Keep it tight early", async () => {
  const manager = await ann();
  await manager.save(FOUR_FOUR_TWO);
  expect(await manager.picked()).toEqual({ attacking: "playOutFromTheBack", defensive: "keepItTightEarly" });
});

test("a pair the formation offers is saved and read back", async () => {
  const manager = await ann();
  await manager.save(FOUR_FOUR_TWO, { attacking: "getItWide", defensive: "pressHigh" });
  expect(await manager.picked()).toEqual({ attacking: "getItWide", defensive: "pressHigh" });
});

test("one the formation blocks is refused, saying what it needs", async () => {
  const manager = await ann();
  await expectRefused(manager.save(FOUR_FOUR_TWO, { attacking: "playOutFromTheBack", defensive: "parkTheBus" }), "Park the bus needs 5 at the back, which this line-up's formation doesn't have.");
});

test("one the league doesn't hold, or on the wrong side, is refused", async () => {
  const manager = await ann();
  await expectRefused(manager.save(FOUR_FOUR_TWO, { attacking: "pressHigh", defensive: "clearIt" }), "That isn't one of this league's attacking instructions."); // one-home-ok: pins the exact words a manager reads
});

test("a starter leaving the squad leaves the pair the lineup was set on in force, as the scorer counts it", async () => {
  const manager = await ann();
  const pair = { attacking: "getItWide", defensive: "pressHigh" };
  await manager.save(FOUR_FOUR_TWO, pair);
  // Press high needs two up front: his empty slot still counts as one.
  const striker = FOUR_FOUR_TWO.starters.find(({ area }) => area === "attack")!.playerCode;
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("squadPlayers").collect()).find(({ playerCode }) => playerCode === striker)!;
    await ctx.db.delete("squadPlayers", row._id);
  });
  expect(await manager.picked()).toEqual(pair);
});
