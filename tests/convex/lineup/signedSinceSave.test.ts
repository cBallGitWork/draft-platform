import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { insertPlayers, setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { FOUR_FOUR_TWO, nameOf, sent, SQUAD_CLUB } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, ANNS_SECOND_DROP, NEXT, PALMER, RICE, SAKA, waiverLeague } from "../../support/convex/waivers.harness";

// #4430: a man signed since Ann last saved her lineup isn't on its saved bench, though Tactics shows
// him at its end (spec/05, "A player who joins the squad goes to the end of the bench"). He is a sub
// all the same: drop a starter he can stand in for, or sign one for him who can't, and he comes in
// at once (S05.79, S05.76), in a normal league and a classic one.

/** A free agent who keeps goal, whom Ann signs. */
const NEW_KEEPER = 996;
const keeperSlot = FOUR_FOUR_TWO.starters.find(({ area }) => area === "goalkeeper")!;
const centreMid = FOUR_FOUR_TWO.starters.find(({ area, lane }) => area === "midfield" && lane.endsWith("entre"))!;
const [firstSub, secondSub] = FOUR_FOUR_TWO.bench;

/** Ann's lineup saved, a free agent keeper held, and her keeper read in the next gameweek. */
async function annSavesWithAKeeperFree(classic: boolean) {
  const w = await waiverLeague(false, classic);
  await w.t.run(async (ctx) => {
    await insertPlayers(ctx, [{ code: NEW_KEEPER, name: nameOf(NEW_KEEPER), fullName: nameOf(NEW_KEEPER), clubCode: SQUAD_CLUB.code, positions: ["GK"] }]);
    if (classic) await setLines(ctx);
  });
  await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
  const inGoal = async () => {
    const { starters, vacated } = await w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, NEXT));
    return { inGoal: starters.find(({ area }) => area === "goalkeeper")?.playerCode, vacated };
  };
  return { w, inGoal };
}

describe.each([false, true])("classic %s", (classic) => {
  test("S05.79 a keeper signed for a sub since the save goes in goal at once when the starting keeper is dropped", async () => {
    const { w, inGoal } = await annSavesWithAKeeperFree(classic);
    await w.runWaivers();
    await w.pickUp(ANN, NEW_KEEPER, ANNS_FIRST_DROP);
    await w.drop(ANN, keeperSlot.playerCode);

    expect(await inGoal()).toEqual({ inGoal: NEW_KEEPER, vacated: [] });
  });

  test("S05.76 two bids won in one run: a keeper for a sub, then a midfielder for the keeper, and the new keeper is in goal", async () => {
    const { w, inGoal } = await annSavesWithAKeeperFree(classic);
    // Without area minimums, so the second bid can't fail on Ann's squad limits.
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    await w.onWaivers([NEW_KEEPER, SAKA]);
    await w.claim(ANN, NEW_KEEPER, ANNS_FIRST_DROP);
    await w.claim(ANN, SAKA, keeperSlot.playerCode);
    await w.runWaivers();

    expect(await w.squadCodes(w.annsTeam)).toEqual(expect.arrayContaining([NEW_KEEPER, SAKA]));
    expect(await inGoal()).toEqual({ inGoal: NEW_KEEPER, vacated: [] });
  });

  test.each([
    [[PALMER], [firstSub, secondSub]],
    [[PALMER, RICE], [firstSub]],
  ])("S05.76 men won in one run who don't start end the bench in the order they were won, though the first's slot went to a sub: %j", async (laterWins, benchKept) => {
    // #4721: the keeper's slot can't take SAKA, so the keeper Ann signed since the save comes in.
    const { w, inGoal } = await annSavesWithAKeeperFree(classic);
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    await w.runWaivers();
    await w.pickUp(ANN, NEW_KEEPER, ANNS_FIRST_DROP);
    await w.onWaivers([SAKA, ...laterWins]);
    await w.claim(ANN, SAKA, keeperSlot.playerCode);
    for (const [index, won] of laterWins.entries()) await w.claim(ANN, won, [ANNS_SECOND_DROP, secondSub][index]);
    await w.runWaivers();

    const { bench } = await w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, NEXT));
    expect(await inGoal()).toEqual({ inGoal: NEW_KEEPER, vacated: [] });
    expect(bench).toEqual([...benchKept, SAKA, ...laterWins]);
  });

  test.each([false, true])(
    "S05.76 two bids won in one run, each for a starter: a midfielder for the keeper and a keeper for a centre mid, keeper's bid first %s, fill all eleven",
    async (keepersFirst) => {
      const { w, inGoal } = await annSavesWithAKeeperFree(classic);
      await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
      await w.onWaivers([NEW_KEEPER, SAKA]);
      const bids = [() => w.claim(ANN, NEW_KEEPER, centreMid.playerCode), () => w.claim(ANN, SAKA, keeperSlot.playerCode)];
      for (const bid of keepersFirst ? bids : bids.toReversed()) await bid();
      await w.runWaivers();

      const { starters } = await w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, NEXT));
      expect(await inGoal()).toEqual({ inGoal: NEW_KEEPER, vacated: [] });
      expect(starters).toHaveLength(11);
      expect(starters.map(({ playerCode }) => playerCode)).toContain(firstSub);
    },
  );
});

test.each([false, true])(
  "S05.76 two bids won in one run in a normal league: a centre mid for the striker, then a man who plays up front and centre mid for a centre mid, and he goes into his own slot, striker's bid first %s",
  async (strikersFirst) => {
    // #4760: SAKA, at the end of the bench while the striker's slot was filled, was put up front.
    const { w } = await annSavesWithAKeeperFree(false);
    const striker = FOUR_FOUR_TWO.starters.find(({ area }) => area === "attack")!;
    await w.t.run(async (ctx) => {
      const row = await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", SAKA)).unique();
      await ctx.db.patch("playerPositions", row!._id, { set: ["ST", "CM"] });
    });
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    await w.onWaivers([RICE, SAKA]);
    const bids = [() => w.claim(ANN, RICE, striker.playerCode), () => w.claim(ANN, SAKA, centreMid.playerCode)];
    for (const bid of strikersFirst ? bids : bids.toReversed()) await bid();
    await w.runWaivers();

    const { starters, bench } = await w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, NEXT));
    expect(starters.find(({ playerCode }) => playerCode === SAKA)).toMatchObject({ area: centreMid.area, lane: centreMid.lane });
    expect(bench).toContain(RICE);
  },
);
