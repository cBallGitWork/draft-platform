import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { ANN, BOB, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { changeEveryRules, HELD_FIRST_RULES } from "../../support/convex/leagueRules.harness";

// The draft room's board on the caller's own auto-pick (spec/04, Auto-pick; #1100), beside
// draftBoard.test.ts's picks and menu.

let t: TestConvex;
let leagueId: Id<"leagues">;

const SAKA: HeldPlayer = { code: 101, name: "Saka", fullName: "Bukayo Saka", clubCode: ARSENAL.code, positions: ["W"] };
const PALMER: HeldPlayer = { code: 201, name: "Palmer", fullName: "Cole Palmer", clubCode: CHELSEA.code, positions: ["CAM"] };

const { as, pickAndWait: pick, start, pass, setSquadSize } = draftSteps(() => ({ t, leagueId }));
const board = async (email: string) => (await as(email)).query(api.draft.draftBoard.ofLeague, { leagueId });

beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    // Auto-pick's first choices, ahead of the midfielders Bob picks.
    await insertPlayers(ctx, [SAKA, PALMER]);
  });
});

describe("whether his next pick is still his on auto-pick (S04.29)", () => {
  test("S04.29 his next pick still gets its full clock once a missed pick puts him on it, then is made at once", async () => {
    await t.run((ctx) => insertPlayers(ctx, [401, 402, 403, 404, 405].map((code) => midfielder(code))));
    await setSquadSize(4);
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, draft: { ...HELD_FIRST_RULES.draft!, timeoutsBeforeAutoPick: 1 } }));
    await start();
    await pass(FIRST_PICK_MS);
    expect((await board(ANN)).yourAutoPick).toEqual({ on: true, timeouts: 1, limit: 1, fullClock: true });

    await pass(PICK_GAP_MS);
    await pick(BOB, 401);
    await pick(BOB, 402);
    await pass(FIRST_PICK_MS);
    expect((await board(ANN)).yourAutoPick).toEqual({ on: true, timeouts: 2, limit: 1 });
  });
});
