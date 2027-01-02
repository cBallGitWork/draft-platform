import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { draftSteps, midfielder, SHORT_PICK_MS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { changeEveryRules, HELD_FIRST_RULES } from "../../support/convex/leagueRules.harness";
import { type TestConvex, ANN, BOB, COMMISSIONER, freshLeague } from "../../support/convex/leagues.harness";
import { clockRunsTo } from "../../support/convex/test.harness";

// The timeout count (spec/04, Auto-pick; #1136): each clock that runs out on a team with a manager
// is one of its timeouts, across the whole draft; at the league's number it goes on auto-pick, its
// first pick there waiting the full clock and each after made at once; with "never" the clock runs
// for every pick.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const PLAYERS = [101, 102, 103, 104].map((code) => midfielder(code)).concat([201, 202, 203, 204].map((code) => midfielder(code, CHELSEA)));
const ROUNDS = 4;

/** The league's squad holds `ROUNDS` players, and its manager gets `timeouts` before auto-pick. */
const setRules = (timeouts: number | null) =>
  changeEveryRules(t, leagueId, (rules) => ({
    ...rules,
    squad: { size: { minimum: 1, maximum: ROUNDS }, minimumByArea: null, maxPerClub: null },
    draft: { ...HELD_FIRST_RULES.draft!, pickSeconds: SHORT_PICK_SECONDS, timeoutsBeforeAutoPick: timeouts },
  }));

const { as, pick, start, pass, commissionerUndo: undo } = draftSteps(() => ({ t, leagueId }));
const picked = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ pick, teamId, at }) => ({ pick, teamId, at })));
const timeouts = () => t.run(async (ctx) => (await ctx.db.query("drafts").unique())?.timeouts);
/** Bob picks the first player nobody holds, as his clock starts if it hasn't yet (#1458). */
async function bobPicks() {
  const startsAt = (await t.run((ctx) => ctx.db.query("drafts").unique()))?.clock?.startsAt ?? 0;
  if (startsAt > Date.now()) await clockRunsTo(t, startsAt);
  const taken = new Set(await t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ playerId }) => playerId)));
  const code = PLAYERS.find(({ playerId }) => !taken.has(playerId))!.playerId;
  await pick(BOB, code);
}
/** The next clock starts after the gap and runs out. */
const timeOut = () => pass(PICK_GAP_MS + SHORT_PICK_MS);

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, PLAYERS);
  });
});

// Two teams snake: Ann has picks 1, 4, 5 and 8; Bob 2, 3, 6 and 7.
describe("each timeout", () => {
  test("counts for the team whose clock ran out, not for a manager who picks himself", async () => {
    await setRules(2);
    await start();
    await pass(SHORT_PICK_MS);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 1 }]);

    await bobPicks();
    await bobPicks();
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 1 }]);
  });

  test("counts across the whole draft, not only in a row", async () => {
    await setRules(3);
    await start();
    await pass(SHORT_PICK_MS);
    await bobPicks();
    await bobPicks();
    await timeOut();

    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 2 }]);
  });

  test("isn't counted for a team with no manager", async () => {
    await setRules(1);
    await t.run((ctx) => ctx.db.patch("teams", teams[0], { managerEmail: undefined }));
    await start();
    await pass(0);

    expect(await picked()).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query("drafts").unique())).not.toHaveProperty("timeouts");
  });
});

describe("the league's limit", () => {
  test("puts the team on auto-pick: its first pick there waits the full clock, each after is made at once", async () => {
    await setRules(2);
    await start();
    await pass(SHORT_PICK_MS);
    await bobPicks();
    await bobPicks();
    await timeOut();
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 2, autoPick: "fullClock" }]);

    await pass(PICK_GAP_MS + SHORT_PICK_MS - 1);
    expect(await picked()).toHaveLength(4);
    await pass(1);
    expect(await picked()).toHaveLength(5);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 3, autoPick: "atOnce" }]);

    await bobPicks();
    await bobPicks();
    const at = Date.now();
    await pass(PICK_GAP_MS);
    expect((await picked()).at(-1)).toEqual({ pick: 8, teamId: teams[0], at: at + PICK_GAP_MS });
    // A pick made at once is no timeout: his clock never ran out (#1460).
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 3, autoPick: "atOnce" }]);
  });

  test("of 1 puts the team on auto-pick at its first timeout", async () => {
    await setRules(1);
    await start();
    await pass(SHORT_PICK_MS);

    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 1, autoPick: "fullClock" }]);
  });
});

describe("never", () => {
  test("keeps the clock for every pick, however many run out", async () => {
    await setRules(null);
    await start();
    await pass(SHORT_PICK_MS);
    await bobPicks();
    await bobPicks();
    await timeOut();
    await pass(PICK_GAP_MS + SHORT_PICK_MS - 1);
    expect(await picked()).toHaveLength(4);

    await pass(1);
    expect(await picked()).toHaveLength(5);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 3 }]);
  });
});

// The commissioner's undo of a timed-out pick puts the manager's auto-pick back where that timeout
// found it, a choice of his own since then left alone (Craig, 11 Nov 2026, on #1463).
describe("the commissioner's undo", () => {
  test("of the timeout that moved him to picks made at once gives him back his full-clock pick", async () => {
    await setRules(2);
    await start();
    await pass(SHORT_PICK_MS);
    await bobPicks();
    await bobPicks();
    await timeOut();
    await pass(PICK_GAP_MS + SHORT_PICK_MS);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 3, autoPick: "atOnce" }]);

    await undo();
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 2, autoPick: "fullClock" }]);
    await pass(SHORT_PICK_MS - 1);
    expect(await picked()).toHaveLength(4);
    await pass(1);
    expect(await picked()).toHaveLength(5);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 3, autoPick: "atOnce" }]);
  });

  test("keeps the auto-pick he has since turned on himself, and the put-back pick is no timeout", async () => {
    await setRules(1);
    await start();
    await pass(SHORT_PICK_MS);
    await (await as(ANN)).mutation(api.draft.autoPickSwitch.takeControlBack, { leagueId });
    await (await as(ANN)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });

    await undo();
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 0, autoPick: "chosen" }]);
    await pass(SHORT_PICK_MS);
    expect(await picked()).toHaveLength(1);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 0, autoPick: "chosen" }]);
  });
});

describe("the commissioner putting him on auto-pick", () => {
  test("S04.45: keeps his count as it was, his full clock to come", async () => {
    await setRules(3);
    await start();
    await pass(SHORT_PICK_MS);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 1 }]);

    await (await as(COMMISSIONER)).mutation(api.draft.draftCommissioner.putOnAutoPick, { leagueId, teamId: teams[0] });
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 1, autoPick: "fullClock" }]);
  });
});
