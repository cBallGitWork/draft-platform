import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { currentPlayersAt } from "../../../convex/football/clubs/players";
import { HOUR_MS } from "../../../convex/shared/time";
import { draftStarted, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { ANN, BOB, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns, silenceConsoleError } from "../../support/convex/test.harness";

// Putting the undrafted on waivers after the draft (undrafted.test.ts) failing on an error: the
// admin is emailed why, with how to run it again (S15.15), and a second run doubles nothing.

vi.mock("../../../convex/football/clubs/players", async (actual) => {
  const players = await actual<typeof import("../../../convex/football/clubs/players")>();
  return { ...players, currentPlayersAt: vi.fn(players.currentPlayersAt) };
});
const FAULT = "the players couldn't be read";
const [A1, A2] = [101, 102];

let t: TestConvex;
let leagueId: Id<"leagues">;
let sent: SentEmail[];
let draftOver: number;

/** The job the draft's end schedules, and any it schedules. */
async function putOnWaivers() {
  await t.mutation(internal.draft.undrafted.putUndraftedOnWaivers, { leagueId, claimableFrom: draftOver });
  await everyJobRuns(t);
}
const onWaivers = () => t.run(async (ctx) => (await ctx.db.query("waiverPlayers").collect()).map(({ playerCode, claimableFrom }) => ({ playerCode, claimableFrom })));
const adminEmails = () => sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED.undraftedWaivers));

beforeEach(async () => {
  let teams: Id<"teams">[];
  ({ t, leagueId, teams, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [A1, A2].map((code) => midfielder(code)));
  });
  await draftStarted(t, leagueId, teams);
  draftOver = Date.now();
});

test("S15.15: emails the admin why, and what to run", async () => {
  silenceConsoleError();
  vi.mocked(currentPlayersAt).mockRejectedValueOnce(new Error(FAULT));
  await putOnWaivers();
  expect(await onWaivers()).toEqual([]);
  expect(adminEmails()).toMatchObject([{ text: expect.stringContaining(FAULT) }]);
  expect(adminEmails()[0].text).toContain(JSON.stringify({ leagueId, claimableFrom: draftOver }));

  await putOnWaivers();
  expect(await onWaivers()).toEqual([A1, A2].map((playerCode) => ({ playerCode, claimableFrom: draftOver })));
});

test("a second run adds nobody twice, and keeps a later time a dropped player has", async () => {
  await putOnWaivers();
  const later = draftOver + HOUR_MS;
  await t.run(async (ctx) => {
    const [first] = await ctx.db.query("waiverPlayers").collect();
    await ctx.db.patch("waiverPlayers", first._id, { claimableFrom: later });
  });
  await putOnWaivers();
  expect(await onWaivers()).toEqual([{ playerCode: A1, claimableFrom: later }, { playerCode: A2, claimableFrom: draftOver }]);
  expect(adminEmails()).toEqual([]);
});
