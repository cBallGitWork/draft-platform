import { beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { afterChoosing } from "../../../convex/draft/draftTimeouts";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { botEmail } from "../../../convex/shared/testManagers";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { ANN, freshLeague } from "../../support/convex/leagues.harness";
import type { TestConvex } from "../../support/convex/test.harness";

// A bot's pick in a test league's draft (spec/20 S20.49; #3087): the next clock starts at once, so
// 135 picks take seconds. Everyone else's pick keeps its 10 seconds (draftPicks.ts `placePick`).

const BOT = botEmail("alex", "tag1");
const OTHER_BOT = botEmail("sam", "tag1");
const PLAYERS = [101, 102, 103, 104, 105, 106];

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
const { start, pick, pass, setSquadSize } = draftSteps(() => ({ t, leagueId }));

const picks = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ teamId, at }) => ({ team: teams.indexOf(teamId), at })));
const draft = () => t.run(async (ctx) => (await ctx.db.query("drafts").unique())!);

/** A league of `managers` in draft order over two rounds, those at `chosen` on auto-pick by choice. */
async function leagueOf(managers: string[], chosen: number[]) {
  ({ t, leagueId, teams } = await freshLeague({ managers, maxTeams: managers.length }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, PLAYERS.map((code) => midfielder(code)));
    await ctx.db.insert("drafts", { leagueId, timeouts: chosen.reduce<ReturnType<typeof afterChoosing> | undefined>((held, index) => afterChoosing(held, teams[index]!), undefined) });
  });
  await setSquadSize(2);
}

beforeEach(() => vi.stubEnv(E2E_FUNCTIONS_SETTING, "on"));

test("S20.49: after a bot's pick the next clock starts at once, and no timeout counts", async () => {
  await leagueOf([BOT, OTHER_BOT, ANN], [0, 1]);
  await start();
  const startedAt = Date.now();
  await pass(0);

  expect(await picks()).toEqual([
    { team: 0, at: startedAt },
    { team: 1, at: startedAt },
  ]);
  const { clock, timeouts } = await draft();
  expect(clock).toMatchObject({ pick: 3, startsAt: startedAt, endsAt: startedAt + FIRST_PICK_MS });
  expect(timeouts?.map(({ count }) => count)).toEqual([0, 0]);
});

test("S20.49: the admin's own pick keeps its 10 seconds, his time to undo it", async () => {
  await leagueOf([ANN, BOT], [1]);
  await start();
  await pick(ANN, PLAYERS[0]!);
  const pickedAt = Date.now();

  expect((await draft()).clock).toMatchObject({ pick: 2, startsAt: pickedAt + PICK_GAP_MS });
  await pass(PICK_GAP_MS - 1);
  expect(await picks()).toHaveLength(1);
  await pass(1);
  // The bot has picks 2 and 3, then the draft is back with the admin.
  expect((await draft()).clock).toMatchObject({ pick: 4, startsAt: pickedAt + PICK_GAP_MS });
});

test("S20.49: a pick the admin makes himself as a bot keeps its 10 seconds too, to undo it", async () => {
  await leagueOf([BOT, ANN], []);
  await start();
  await pick(BOT, PLAYERS[0]!);

  expect((await draft()).clock).toMatchObject({ pick: 2, startsAt: Date.now() + PICK_GAP_MS });
});

test("S20.49: a real manager's auto-pick keeps the 10 seconds, test mode on or not", async () => {
  await leagueOf([ANN, BOT], [0]);
  await start();
  const startedAt = Date.now();
  await pass(0);

  expect((await draft()).clock).toMatchObject({ pick: 2, startsAt: startedAt + PICK_GAP_MS });
});

test("S20.49: without the test-only setting, a bot's address keeps the 10 seconds too", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  await leagueOf([BOT, ANN], [0]);
  await start();
  const startedAt = Date.now();
  await pass(0);

  expect((await draft()).clock).toMatchObject({ pick: 2, startsAt: startedAt + PICK_GAP_MS });
});
