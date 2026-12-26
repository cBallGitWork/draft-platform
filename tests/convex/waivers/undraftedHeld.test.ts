import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { UndraftedGoTo } from "../../../convex/draft/draftRules";
import { undraftedHeldWords } from "../../../convex/waivers/undraftedWords";
import { waiverRowsIn } from "../../../convex/waivers/waiverPlayers";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { ANN, BOB, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ALL, keepEveryScoutingPlayer, playersListed } from "../../support/convex/playersList.harness";
import { expectRefused, silenceConsoleError } from "../../support/convex/test.harness";
import { pickUpPlayer, waiverStateOf } from "../../support/convex/waivers.harness";

// The players nobody drafted while the job that puts them on waivers is still owed (S08.38): from
// the draft's end until it has run, failed or not, nobody signs or bids on one, and the player
// card, Scouting and his club's page say what the server does. The job itself: undrafted.test.ts.

vi.mock("../../../convex/waivers/waiverPlayers", async (actual) => {
  const waiverPlayers = await actual<typeof import("../../../convex/waivers/waiverPlayers")>();
  return { ...waiverPlayers, waiverRowsIn: vi.fn(waiverPlayers.waiverRowsIn) };
});

const [A1, A2, LEFT] = [101, 102, 103];

let t: TestConvex;
let leagueId: Id<"leagues">;
const { as, start, pick, pickAndWait } = draftSteps(() => ({ t, leagueId }));

beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [A1, A2, LEFT].map((code) => midfielder(code)));
  });
});

/** A one-round draft up to Bob's last pick, the undrafted going to `goTo`: whoever is left is LEFT. */
async function toTheLastPick(goTo: UndraftedGoTo) {
  await changeEveryRules(t, leagueId, (rules) => ({
    ...rules,
    squad: { size: { minimum: 1, maximum: 2 }, minimumByArea: null, maxPerClub: null },
    draft: { ...rules.draft!, undrafted: goTo },
  }));
  await start();
  // One round, with room left in each squad for a signing.
  await t.run(async (ctx) => {
    const draft = (await ctx.db.query("drafts").first())!;
    await ctx.db.patch("drafts", draft._id, { started: { ...draft.started!, rounds: 1 } });
  });
  await pickAndWait(ANN, A1);
}

const sign = () => pickUpPlayer(t, leagueId, ANN, LEFT);
const bid = async () => (await as(ANN)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerId: LEFT, dropPlayerId: null });
const cardAction = async () => (await as(ANN)).query(api.waivers.waivers.cardActionOn, { leagueId, playerId: LEFT });
const listed = async (availability: "freeAgents" | "onWaivers") =>
  (await playersListed(await as(ANN), leagueId, { filters: { ...ALL, availability } })).players.map(({ playerId }) => playerId);
const onClubPage = async () => {
  await keepEveryScoutingPlayer(t);
  return (await (await as(ANN)).query(api.scouting.clubSquad.ofClub, { leagueId, clubId: ARSENAL.clubId }))!.players.find(({ playerId }) => playerId === LEFT);
};

/** Nobody signs or bids on LEFT, and every screen shows him released, with neither offered. */
async function expectHeld(draftOver: number) {
  await expectRefused(sign(), undraftedHeldWords(midfielder(LEFT).name));
  await expectRefused(bid(), undraftedHeldWords(midfielder(LEFT).name));
  expect(await cardAction()).toEqual({ kind: "held" });
  expect(await waiverStateOf(t, leagueId, LEFT, ANN)).toEqual({ kind: "onWaivers", claimableFrom: draftOver });
  expect(await listed("freeAgents")).toEqual([]);
  expect(await listed("onWaivers")).toEqual([LEFT]);
  expect(await onClubPage()).toMatchObject({ ownerTeamName: null, onWaivers: true });
}

test("S08.38: held while the job has failed, until it is run again, when he can be bid on", async () => {
  silenceConsoleError();
  await toTheLastPick("waivers");
  vi.mocked(waiverRowsIn).mockRejectedValueOnce(new Error("the waivers couldn't be read"));
  await pickAndWait(BOB, A2);
  const draftOver = Date.now();
  expect(await t.run((ctx) => ctx.db.query("waiverPlayers").collect())).toEqual([]);
  await expectHeld(draftOver);

  await t.mutation(internal.draft.undrafted.putUndraftedOnWaivers, { leagueId, claimableFrom: draftOver });
  expect(await cardAction()).toMatchObject({ kind: "claim", claimableFrom: draftOver });
  await bid();
});

test("S08.38: held in the moment between the draft's end and the job", async () => {
  await toTheLastPick("waivers");
  await pick(BOB, A2);
  const { endsAt } = (await t.run((ctx) => ctx.db.query("drafts").first()))!.clock!;
  // The clock is set, never advanced, so the job the end schedules hasn't run.
  vi.setSystemTime(endsAt);
  await t.mutation(internal.draft.pickWindow.makeDraftEnd, { leagueId });
  await expectHeld(endsAt);
});

test("S08.38: a league sending them straight to free agents is never held", async () => {
  await toTheLastPick("freeAgents");
  await pickAndWait(BOB, A2);
  expect(await cardAction()).toMatchObject({ kind: "pickUp" });
  expect(await listed("freeAgents")).toEqual([LEFT]);
  await sign();
  expect(await waiverStateOf(t, leagueId, LEFT, ANN)).toMatchObject({ kind: "owned" });
});
