import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import { actingAs, COMMISSIONER, eventsIn, ANN, BOB, TEAM_1 } from "../../support/convex/leagues.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, noDraft, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// The commissioner's release (spec/15 Assigning players, S15.19): the player goes on waivers for
// 24 hours, the same as a manager's drop, never straight to free agency; before the draft is over,
// while waivers aren't open (spec/08), he is a free agent.

const RELEASED = ANNS_FIRST_DROP;
const name = nameOf(RELEASED);

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
});

const release = async () => (await actingAs(w.t, COMMISSIONER)).mutation(api.squads.squads.release, { leagueId: w.leagueId, playerCode: RELEASED });
const shortlist = async (email: string) => (await actingAs(w.t, email)).mutation(api.scouting.shortlist.add, { leagueId: w.leagueId, playerCode: RELEASED });
const lastEvent = async () => (await eventsIn(w.t, w.leagueId)).at(-1);

describe("S15.19: released by the commissioner once the draft is over", () => {
  test("he goes on waivers for 24 hours, and the event says so", async () => {
    const at = Date.now();
    await release();

    expect(await w.stateOf(RELEASED)).toEqual({ kind: "onWaivers", claimableFrom: at + WAIVER_MS });
    expect(await lastEvent()).toMatchObject({ kind: "playerReleased", playerCode: RELEASED, teamId: w.annsTeam, toWaivers: true, by: COMMISSIONER });
  });

  test("the league's letter and the shortlist's say bids on him settle in 24 hours, never that he is a free agent", async () => {
    await shortlist(BOB);
    await release();

    const body = `${displayNameOf(COMMISSIONER)} took ${name} off ${TEAM_1}. He's released, and bids on him settle in at least 24 hours.`; // one-home-ok: pins the whole letter a manager reads
    const letters = await w.lettersTo(BOB);
    expect(letters).toContainEqual({ subject: `${name} was removed from ${TEAM_1}`, body });
    expect(letters).toContainEqual({ subject: `${name}, on your shortlist, was removed from ${TEAM_1}`, body }); // one-home-ok: pins the whole letter a manager reads
  });

  test("S15.3: one who has left the Premier League goes on waivers too, and the letter says he has left", async () => {
    await playerLeaves(w.t, RELEASED);
    await release();

    expect(await lastEvent()).toMatchObject({ kind: "playerReleased", toWaivers: true, gone: true });
    expect(await w.lettersTo(ANN)).toContainEqual({
      subject: `${name} was removed from ${TEAM_1}`,
      body: `${displayNameOf(COMMISSIONER)} took ${name} off ${TEAM_1}. He has left the Premier League.`, // one-home-ok: pins the whole letter a manager reads
    });
  });
});

test("S15.19: released before the draft, while waivers aren't open, he is a free agent", async () => {
  await noDraft(w.t, w.leagueId);
  await shortlist(BOB);
  await release();

  expect(await w.stateOf(RELEASED)).toEqual({ kind: "freeAgent" });
  expect(await lastEvent()).toMatchObject({ kind: "playerReleased", toWaivers: false });
  expect(await w.lettersTo(BOB)).toContainEqual({
    subject: `${name}, on your shortlist, is a free agent`, // one-home-ok: pins the whole letter a manager reads
    body: `${displayNameOf(COMMISSIONER)} took ${name} off ${TEAM_1}. He's a free agent.`, // one-home-ok: pins the whole letter a manager reads
  });
});
