import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { draftListRefusals } from "../../../convex/draft/draftLists";
import { pickRefusals } from "../../../convex/draft/draftPicks";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, setLines, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules, NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { ANN, BOB, COMMISSIONER, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A player with no position in the draft (spec/04, The picks, S04.34; Craig, 2 and 10 Dec 2026, on
// #2801): hidden from the draft room's list and the manager's lists, never greyed out; a pick of him
// is refused; auto-pick never sees him; and the legal-finish check doesn't count him, the admin's
// area for an unplaced player (S06.1) included. In a classic league his line is his position.

const [M1, M2, KEEPER] = [101, 102, 103];
/** A new signing no start or label has placed yet. */
const NEW = 401;
const PLAYERS: HeldPlayer[] = [midfielder(M1), midfielder(M2, CHELSEA), { ...midfielder(KEEPER), positions: ["GK"] }, { ...midfielder(NEW), positions: [] }];
const TWO_EACH: LeagueRules["squad"] = { size: { minimum: 1, maximum: 2 }, maxPerClub: null, minimumByArea: null };

/** Ann and Bob's league with these players and squad rules, its draft not started. */
async function noPositionLeague({ classic = false, squad = TWO_EACH, players = PLAYERS }: { classic?: boolean; squad?: LeagueRules["squad"]; players?: HeldPlayer[] } = {}) {
  const made = await freshLeague({ managers: [ANN, BOB], maxTeams: 2, classic });
  const { t, leagueId } = made;
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, players);
  });
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad }));
  return { ...made, ...draftSteps(() => ({ t, leagueId })) };
}

const figureCodes = async (t: TestConvex, leagueId: Id<"leagues">) =>
  (await (await draftSteps(() => ({ t, leagueId })).as(ANN)).query(api.draft.draftPlayers.figures, { leagueId })).players.map(({ code }) => code).sort();

describe("a player with no position (S04.34)", () => {
  test("S04.34: has no draft room figures, so the room's list hides him rather than greying him out", async () => {
    const { t, leagueId } = await noPositionLeague();
    expect(await figureCodes(t, leagueId)).toEqual([M1, M2, KEEPER]);
  });

  test("S04.34: can't be picked by his manager or the commissioner", async () => {
    const { t, leagueId, teams, as, start, pick } = await noPositionLeague();
    await start();
    await expectRefused(pick(ANN, NEW), pickRefusals.noPosition(`Player ${NEW}`));
    await expectRefused((await as(COMMISSIONER)).mutation(api.draft.draftPicks.pickFor, { leagueId, teamId: teams[0], playerCode: NEW }), pickRefusals.noPosition(`Player ${NEW}`));
    expect(await t.run((ctx) => ctx.db.query("draftPicks").collect())).toEqual([]);
  });

  test("S04.34: auto-pick never takes him, even at the top of the queue", async () => {
    const { t, leagueId, teams, start, pass } = await noPositionLeague();
    await t.run((ctx) => ctx.db.insert("draftLists", { leagueId, teamId: teams[0], queue: [NEW, M2], doNotDraft: [] }));
    await start();
    await pass(FIRST_PICK_MS);
    expect(await t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ playerCode }) => playerCode))).toEqual([M2]);
  });

  test("S04.34: the legal finish doesn't count him, the admin's area for him included", async () => {
    // One a club, a keeper needed: Ann's Arsenal midfielder leaves only a Chelsea keeper to finish
    // with, and the only one is the new signing, by the admin's area alone.
    const squad = { ...TWO_EACH, maxPerClub: 1, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } };
    const newKeeper: HeldPlayer = { ...midfielder(NEW, CHELSEA), positions: [] };
    const { t, leagueId, as, start } = await noPositionLeague({ squad, players: [...PLAYERS.slice(0, 3), newKeeper] });
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", NEW)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { unplacedArea: "goalkeeper" });
    });
    await start();
    const greyed = (await (await as(ANN)).query(api.draft.draftPlayers.greyedOut, { leagueId })).map(({ code }) => code);
    expect(greyed).toContain(M1);
  });

  test("S04.34: is hidden from the queue and do-not-draft list, and can't be queued", async () => {
    const { t, leagueId, teams, as } = await noPositionLeague();
    await t.run((ctx) => ctx.db.insert("draftLists", { leagueId, teamId: teams[0], queue: [NEW, M1], doNotDraft: [NEW] }));
    const mine = await (await as(ANN)).query(api.draft.draftLists.mine, { leagueId });
    expect(mine?.queue.map(({ code }) => code)).toEqual([M1]);
    expect(mine?.doNotDraft).toEqual([]);
    await expectRefused((await as(BOB)).mutation(api.draft.draftLists.add, { leagueId, playerCode: NEW, list: "queue" }), draftListRefusals.noPosition(`Player ${NEW}`));
  });

  test("S04.34: in a classic league, one with positions but no line is hidden and can't be picked", async () => {
    const { t, leagueId, start, pick } = await noPositionLeague({ classic: true });
    await t.run(async (ctx) => {
      await setLines(ctx);
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", M2)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { line: undefined });
    });
    expect(await figureCodes(t, leagueId)).toEqual([M1, KEEPER]);
    await start();
    await expectRefused(pick(ANN, M2), pickRefusals.noPosition(`Player ${M2}`));
  });
});
