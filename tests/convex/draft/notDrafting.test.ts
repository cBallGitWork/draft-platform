import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { notDraftingRefusals } from "../../../convex/draft/notDrafting";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS } from "../../../convex/shared/time";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB, CAT, COMMISSIONER } from "../../support/convex/leagues.harness";
import { holdPlayers } from "../../support/convex/lineupSquad.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { noDraft } from "../../support/convex/waivers.harness";

// "We're not drafting" (S04.54; Craig, 30 Dec 2026, on #4122): a league whose squads the
// commissioner filled by hand, with no draft, opens trades, free agents and waivers with it once
// every squad holds the league's fewest players, and never drafts after.

/** The fewest players a squad holds here: Bob holds two, and Cat, with Rice alone, is short. */
const FEWEST = 2;
/** Free agents nobody holds, for the pickup and the claim. */
const FREE_AGENT = 5001;
const ON_WAIVERS = 5002;

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
  await noDraft(w.t, w.leagueId);
  await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { ...rules.squad.size!, minimum: FEWEST } } }));
});

const as = (email = COMMISSIONER) => actingAs(w.t, email);
const press = async (email = COMMISSIONER) => (await as(email)).mutation(api.draft.notDrafting.markNotDrafting, { leagueId: w.leagueId });
const read = async () => (await as()).query(api.draft.notDrafting.ofLeague, { leagueId: w.leagueId });
/** Every squad short of FEWEST, Cat's among them, made up to it by hand. */
const fillTheRest = () =>
  w.t.run(async (ctx) => {
    let code = 6000;
    for (const teamId of w.teams) {
      const held = await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect();
      for (let count = held.length; count < FEWEST; count++) await ctx.db.insert("squadPlayers", { leagueId: w.leagueId, teamId, playerCode: code++ });
    }
  });
const teamName = (teamId: Id<"teams">) => w.t.run(async (ctx) => (await ctx.db.get("teams", teamId))!.name);
const draftRow = () => w.t.run((ctx) => ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique());

describe("We're not drafting (S04.54)", () => {
  test("S04.54: refused with a squad short, naming it, and the button doesn't show", async () => {
    expect(await read()).toEqual({ notDrafting: false, canPress: false });
    await expectRefused(press(), notDraftingRefusals.squadShort(await teamName(w.catsTeam), FEWEST));
    expect(await draftRow()).toBeNull();
    expect(await read()).toEqual({ notDrafting: false, canPress: false });
  });

  test("S04.54: once every squad is filled the button shows, for the commissioner alone", async () => {
    await fillTheRest();
    expect(await read()).toEqual({ notDrafting: false, canPress: true });
    await expectRefused(press(ANN), refusals.notRunner);
  });

  test("S04.54: pressing it opens trades, free agents and waivers", async () => {
    await holdPlayers(w.t, [FREE_AGENT, ON_WAIVERS]);
    await fillTheRest();
    await press();
    expect(await read()).toEqual({ notDrafting: true, canPress: false });

    await w.annTradesForSaka();
    expect(await w.offers()).toEqual([expect.objectContaining({ review: expect.anything() })]);
    // Free agents open from the first waiver run, which now runs (S08.1).
    await w.runWaivers();
    await w.pickUp(CAT, FREE_AGENT);
    expect(await w.squadCodes(w.catsTeam)).toContain(FREE_AGENT);
    await w.onWaivers([ON_WAIVERS]);
    await w.claim(BOB, ON_WAIVERS);
    expect(await w.pending(BOB)).toHaveLength(1);
  });

  test("S04.54: the league can't then start a draft, set its date or press it again", async () => {
    await fillTheRest();
    await (await as()).mutation(api.draft.draftStart.setStart, { leagueId: w.leagueId, startsAt: Date.now() + DAY_MS });
    await press();

    const draft = await draftRow();
    expect(draft?.startsAt, "the date set is cleared").toBeUndefined();
    expect(draft?.startJob, "its start is cancelled").toBeUndefined();
    const commissioner = await as();
    await expectRefused(commissioner.mutation(api.draft.draftStart.start, { leagueId: w.leagueId }), draftStartRefusals.notDrafting);
    await expectRefused(commissioner.mutation(api.draft.draftStart.setStart, { leagueId: w.leagueId, startsAt: Date.now() + DAY_MS }), draftStartRefusals.notDrafting);
    await expectRefused(press(), notDraftingRefusals.already);
  });
});
