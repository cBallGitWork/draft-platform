import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { notDraftingRefusals } from "../../../convex/draft/notDrafting";
import { stillToDraft } from "../../../convex/draft/draftRow";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { NO_DRAFT_SUBJECT } from "../../../convex/mail/draftLetterWords";
import { notDraftingWords } from "../../../convex/mail/tradeLetterWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS } from "../../../convex/shared/time";
import { pickTradeRefusals } from "../../../convex/trades/tradePicks";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { pickOf } from "../../support/convex/trades.harness";
import { actingAs, ANN, BOB, CAT, COMMISSIONER, teamName } from "../../support/convex/leagues.harness";
import { FREE_AGENT, holdPlayers } from "../../support/convex/lineupSquad.harness";
import { HAND_FILLED_FEWEST, handFilledLeague, type HandFilledLeague } from "../../support/convex/notDrafting.harness";
import { elapse, expectRefused } from "../../support/convex/test.harness";
import { draftRulesOf } from "../../../convex/rules/firstRules";
import { waiverRowsIn } from "../../../convex/waivers/waiverPlayers";

// The not-drafting button (S04.54; Craig, 30 Dec 2026, on #4122): a league whose squads the
// commissioner filled by hand, with no draft, opens trades, free agents and waivers with it once
// every squad holds the league's fewest players, and never drafts after.

/** A second free agent, put on waivers for the claim. */
const ON_WAIVERS = 5002;

let w: HandFilledLeague;
beforeEach(async () => {
  w = await handFilledLeague();
});

const by = (email = COMMISSIONER) => actingAs(w.t, email);
const press = async (email = COMMISSIONER) => (await by(email)).mutation(api.draft.notDrafting.markNotDrafting, { leagueId: w.leagueId });
const read = async () => (await by()).query(api.draft.notDrafting.ofLeague, { leagueId: w.leagueId });
/** The codes of the players on the league's waivers. */
const waiverCodes = () => w.t.run(async (ctx) => (await waiverRowsIn(ctx, w.leagueId)).map(({ playerCode }) => playerCode));

describe("the not-drafting button (S04.54)", () => {
  test("S04.54: refused with a squad short, naming it, and the button doesn't show", async () => {
    expect(await read()).toEqual({ notDrafting: false, canPress: false });
    await expectRefused(press(), notDraftingRefusals.squadShort(await teamName(w.t, w.catsTeam), HAND_FILLED_FEWEST));
    expect(await w.draftRow()).toBeNull();
  });

  test("S04.54: once every squad is filled the button shows, for the commissioner alone", async () => {
    await w.fillTheRest();
    expect(await read()).toEqual({ notDrafting: false, canPress: true });
    await expectRefused(press(ANN), refusals.notRunner);
  });

  test("S04.54: pressing it opens trades, free agents and waivers, and tells the league", async () => {
    await holdPlayers(w.t, [FREE_AGENT, ON_WAIVERS]);
    await w.fillTheRest();
    await press();
    expect(await read()).toEqual({ notDrafting: true, canPress: false });
    expect((await w.lettersTo(ANN)).map(({ subject }) => subject)).toContain(NO_DRAFT_SUBJECT);

    await w.annTradesForSaka();
    expect(await w.offers()).toEqual([expect.objectContaining({ review: expect.anything() })]);
    // Players in no squad go on waivers (S04.66), and free agents open from the first waiver run, which now runs (S08.1).
    await elapse(w.t, 0);
    await w.runWaivers();
    await w.pickUp(CAT, FREE_AGENT);
    expect(await w.squadCodes(w.catsTeam)).toContain(FREE_AGENT);
    await w.onWaivers([ON_WAIVERS]);
    await w.claim(BOB, ON_WAIVERS);
    expect(await w.pending(BOB)).toHaveLength(1);
  });

  test("S04.54: the league can't then start a draft, set its date or press it again", async () => {
    await w.fillTheRest();
    const commissioner = await by();
    await commissioner.mutation(api.draft.draftStart.setStart, { leagueId: w.leagueId, startsAt: Date.now() + DAY_MS });
    await press();

    const draft = await w.draftRow();
    expect(draft?.startsAt, "the date set is cleared").toBeUndefined();
    expect(draft?.startJob, "its start is cancelled").toBeUndefined();
    await expectRefused(commissioner.mutation(api.draft.draftStart.start, { leagueId: w.leagueId }), draftStartRefusals.notDrafting);
    await expectRefused(commissioner.mutation(api.draft.draftStart.setStart, { leagueId: w.leagueId, startsAt: Date.now() + DAY_MS }), draftStartRefusals.notDrafting);
    await expectRefused(press(), notDraftingRefusals.already);
  });

  test("S04.61: with no squad size limit, a squad is filled once it holds a player", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: null } }));
    await w.t.run(async (ctx) => {
      for (const { _id } of await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", w.catsTeam)).collect()) await ctx.db.delete("squadPlayers", _id);
    });
    expect(await read()).toEqual({ notDrafting: false, canPress: false });
    await expectRefused(press(), notDraftingRefusals.squadShort(await teamName(w.t, w.catsTeam), 1));

    await w.t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId: w.leagueId, teamId: w.catsTeam, playerCode: 6000 }));
    expect(await read()).toEqual({ notDrafting: false, canPress: true });
  });

  test("S04.63: pressing it calls off every open pick offer, tells both managers why, and refuses new ones", async () => {
    await w.fillTheRest();
    const offerPicks = async () =>
      (await by(ANN)).mutation(api.trades.tradeOffers.offer, { leagueId: w.leagueId, toTeamId: w.bobsTeam, gives: [], gets: [], picks: { gives: pickOf(w.annsTeam, 1), gets: pickOf(w.bobsTeam, 1) }, note: null });
    await offerPicks();
    await press();

    expect(await w.offers()).toEqual([]);
    const closed = await w.t.run((ctx) => ctx.db.query("closedTradeOffers").collect());
    expect(closed.map(({ why }) => why)).toEqual(["notDrafting"]);
    for (const email of [ANN, BOB]) expect((await w.lettersTo(email)).map(({ body }) => body)).toContainEqual(expect.stringContaining(notDraftingWords));
    await expectRefused(offerPicks(), pickTradeRefusals.notDrafting);
  });

  test("S04.66: with undrafted players going to waivers, players in no squad go on waivers once pressed", async () => {
    await holdPlayers(w.t, [FREE_AGENT]);
    await w.fillTheRest();
    await press();
    expect((await w.draftRow())?.undraftedDue, "nobody signs or bids on one until they're on waivers (S08.38)").toBeDefined();

    await elapse(w.t, 0);
    expect(await waiverCodes()).toContain(FREE_AGENT);
    expect((await w.draftRow())?.undraftedDue).toBeUndefined();
  });

  test("S04.66: with undrafted players going to free agents, players in no squad are free agents at once", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, draft: { ...draftRulesOf(rules), undrafted: "freeAgents" } }));
    await holdPlayers(w.t, [FREE_AGENT]);
    await w.fillTheRest();
    const pressedAt = Date.now();
    await press();
    await elapse(w.t, 0);

    const draft = await w.draftRow();
    expect(draft?.freeAgentsFrom).toBeGreaterThanOrEqual(pressedAt);
    expect(draft?.undraftedDue).toBeUndefined();
    expect(await waiverCodes()).not.toContain(FREE_AGENT);
  });

  test("S04.67: the draft order stays open after it, and isn't said to be over", async () => {
    await w.fillTheRest();
    await press();
    const commissioner = await by();
    const order = await commissioner.query(api.draft.draftOrder.teamOrder, { leagueId: w.leagueId });
    expect(order).toMatchObject({ started: false, over: false });

    const reversed = order.teams.map(({ teamId }) => teamId).reverse();
    await commissioner.mutation(api.draft.draftOrder.setTeamOrder, { leagueId: w.leagueId, teamIds: reversed });
    expect((await commissioner.query(api.draft.draftOrder.teamOrder, { leagueId: w.leagueId })).teams.map(({ teamId }) => teamId)).toEqual(reversed);
    await commissioner.mutation(api.draft.draftOrder.drawTeamOrder, { leagueId: w.leagueId });
  });

  test("S04.68: the draft room is off the menu after it, and says the league isn't drafting", async () => {
    await w.fillTheRest();
    const manager = await by(ANN);
    const inMenu = () => manager.query(api.draft.draftBoard.inMenu, { leagueId: w.leagueId });
    const room = () => manager.query(api.draft.draftStart.ofLeague, { leagueId: w.leagueId });
    expect(await inMenu()).toBe(true);
    expect(await room()).not.toHaveProperty("notDrafting");
    await press();
    expect(await inMenu()).toBe(false);
    expect(await room()).toMatchObject({ status: "waiting", notDrafting: true });
  });

  test("S04.53: once pressed the league isn't still to draft, even with every squad emptied", async () => {
    await w.fillTheRest();
    await press();
    const emptied = await w.t.run(async (ctx) => {
      for (const { _id } of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", _id);
      return stillToDraft(ctx, w.leagueId);
    });
    expect(emptied).toBe(false);
  });
});
