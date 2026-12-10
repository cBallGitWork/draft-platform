import { beforeEach, describe, expect, test } from "vitest";
import { claimFailedLetter } from "../../../convex/mail/waiverLetterWords";
import { pickUpRefusals } from "../../../convex/waivers/freeAgents";
import { claimRefusals } from "../../../convex/waivers/waiverClaims";
import { actingAs, ANN, BOB } from "../../support/convex/leagues.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { ALL, keepEveryScoutingPlayer, playersListed } from "../../support/convex/playersList.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// A player with no position on waivers and in free agency (spec/08, S08.36; Craig, 2 and 10 Dec
// 2026, on #2801): hidden from the free agents and those on waivers, never greyed out; a claim or
// pickup of him is refused; a claim put in before he lost his position fails at the run, its
// manager told why; and a squad holding him can still drop him.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
});

/** The player's positions taken away, as a new signing no start or label has placed has none. */
const losesPosition = (code: number) =>
  w.t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", code)).unique())!;
    await ctx.db.patch("playerPositions", row._id, { set: [] });
  });

const namesListed = async (availability: (typeof ALL)["availability"]) => {
  await keepEveryScoutingPlayer(w.t);
  const { players } = await playersListed(await actingAs(w.t, BOB), w.leagueId, { filters: { ...ALL, availability } });
  return players.map(({ code }) => code);
};

describe("a player with no position (S08.36)", () => {
  test("S08.36: is hidden from the free agents and those on waivers, but still listed under all", async () => {
    await w.onWaivers([PALMER, RICE]);
    await losesPosition(SAKA);
    await losesPosition(PALMER);
    expect(await namesListed("freeAgents")).not.toContain(SAKA);
    expect(await namesListed("onWaivers")).toEqual([RICE]);
    expect(await namesListed("all")).toEqual(expect.arrayContaining([SAKA, PALMER, RICE]));
  });

  test("S08.36: can't be claimed", async () => {
    await w.onWaivers([SAKA]);
    await losesPosition(SAKA);
    await expectRefused(w.claim(BOB, SAKA), claimRefusals.noPosition(nameOf(SAKA)));
    expect(await w.pending(BOB)).toEqual([]);
  });

  test("S08.36: can't be picked up from the free agents", async () => {
    await w.runWaivers();
    await losesPosition(SAKA);
    await expectRefused(w.pickUp(BOB, SAKA), pickUpRefusals.noPosition(nameOf(SAKA)));
    expect(await w.squadCodes(w.bobsTeam)).not.toContain(SAKA);
  });

  test("S08.36: a claim put in before he lost his position fails at the run, its manager told why", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(BOB, SAKA);
    await losesPosition(SAKA);
    await w.runWaivers();
    expect(await w.squadCodes(w.bobsTeam)).not.toContain(SAKA);
    expect(await w.lettersTo(BOB)).toContainEqual(claimFailedLetter({ playerName: nameOf(SAKA), dropName: null, why: "noPosition" }));
  });

  test("S08.36: a squad holding him can still drop him", async () => {
    await losesPosition(ANNS_FIRST_DROP);
    await w.drop(ANN, ANNS_FIRST_DROP);
    expect(await w.squadCodes(w.annsTeam)).not.toContain(ANNS_FIRST_DROP);
  });
});
