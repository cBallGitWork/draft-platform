import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { commissionerRefusals } from "../../../convex/draft/draftCommissioner";
import { pickTimeRefusals } from "../../../convex/draft/draftPickTime";
import { pickRefusals } from "../../../convex/draft/draftPicks";
import { refusals } from "../../../convex/shared/leagueAccess";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, midfielder, SHORT_PICK_MS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { changeEveryRules, changeRules, HELD_FIRST_RULES, latestRules, rulesWith } from "../../support/convex/leagueRules.harness";
import { addManager, COMMISSIONER, eventsIn, teamName, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The commissioner running the draft (spec/04, The commissioner; #1095): he undoes the last pick,
// again and again, the pick put back on a full clock; he picks for any team on the clock; while
// paused he changes the pick time; and before the start he says "I'll pick for this one" for a
// team with no manager.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const MIDS = [101, 102, 103, 104, 105, 106].map((code) => midfielder(code));
const [P1, P2, P3] = MIDS.map(({ code }) => code);

const { as, read, start, pause, resume, pick, pass, setSquadSize, commissionerUndo: undo, pickFor: pickForTeam } = draftSteps(() => ({ t, leagueId }));
/** The commissioner picks for the team on the clock as the draft room shows it. */
const pickFor = async (playerCode: number, email = COMMISSIONER) => pickForTeam(await onTheClock(), playerCode, undefined, email);
const onTheClock = async () => {
  const draft = await read();
  if (draft?.status !== "live") throw new Error("No team is on the clock");
  return draft.onTheClock.teamId;
};
const setPickTime = async (pickSeconds: number, email = COMMISSIONER) =>
  (await as(email)).mutation(api.draft.draftCommissioner.setPickTime, { leagueId, pickSeconds });
const mark = async (teamId: Id<"teams">, marked = true, email = COMMISSIONER) =>
  (await as(email)).mutation(api.draft.draftCommissioner.markForCommissioner, { leagueId, teamId, marked });
const picked = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ pick, teamId, playerCode }) => ({ pick, teamId, playerCode })));
const squad = (teamId: Id<"teams">) =>
  t.run(async (ctx) => (await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect()).map(({ playerCode }) => playerCode));
const timeouts = () => t.run(async (ctx) => (await ctx.db.query("drafts").unique())?.timeouts ?? null);
const isMarked = (teamId: Id<"teams">) => t.run(async (ctx) => (await ctx.db.get("teams", teamId))?.commissionerPicks === true);
/** The squad holds 11, enough for the rules a League settings save checks. */
const elevenRounds = () => setSquadSize(11, 11);
const subjects = () => t.run(async (ctx) => (await ctx.db.query("letters").collect()).map(({ subject }) => subject));
const leaveTeam = (teamId: Id<"teams">) => t.run((ctx) => ctx.db.patch("teams", teamId, { managerEmail: undefined }));

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await changeEveryRules(t, leagueId, (rules) => ({
    ...rules,
    squad: { size: { minimum: 1, maximum: 3 }, minimumByArea: null, maxPerClub: null },
    draft: { ...HELD_FIRST_RULES.draft!, pickSeconds: SHORT_PICK_SECONDS, timeoutsBeforeAutoPick: 1 },
  }));
});

// Two teams snake: Ann has picks 1, 4 and 5; Bob 2, 3 and 6.
describe("the commissioner's undo", () => {
  test("takes the player off the squad and puts the pick back on a full clock, at once", async () => {
    await start();
    await pick(ANN, P1);
    await pass(3 * SECOND_MS);
    await undo();
    const undoneAt = Date.now();

    expect(await picked()).toEqual([]);
    expect(await squad(teams[0])).toEqual([]);
    expect(await read()).toMatchObject({ picksMade: 0, onTheClock: { pick: 1, teamId: teams[0] }, clock: { startsAt: undoneAt, endsAt: undoneAt + SHORT_PICK_MS } });
    await pick(ANN, P1);
    expect(await squad(teams[0])).toEqual([P1]);
  });

  test("goes further back each time it is pressed", async () => {
    await start();
    await pick(ANN, P1);
    await pass(PICK_GAP_MS);
    await pick(BOB, P2);
    await undo();
    await undo();

    expect(await picked()).toEqual([]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 1, teamId: teams[0] } });
    // Each filed as an undone pick, never a release (S12.5; #4518).
    const events = await eventsIn(t, leagueId);
    expect(events.filter(({ kind }) => kind === "pickUndone")).toMatchObject([
      { playerCode: P2, by: COMMISSIONER },
      { playerCode: P1, by: COMMISSIONER },
    ]);
    expect(events.filter(({ kind }) => kind === "playerReleased")).toEqual([]);
  });

  test("gives the pick put back the pick time now, the new one if he changed it", async () => {
    await elevenRounds();
    await start();
    await pick(ANN, P1);
    await pause();
    await setPickTime(60);
    await undo();
    await resume();
    const resumedAt = Date.now();

    expect(await read()).toMatchObject({ onTheClock: { pick: 1 }, clock: { startsAt: resumedAt, endsAt: resumedAt + 60 * SECOND_MS } });
  });

  test("works while paused, the draft staying paused until he resumes", async () => {
    await start();
    await pick(ANN, P1);
    await pause();
    await undo();
    await pass(SHORT_PICK_MS * 10);

    expect(await picked()).toEqual([]);
    expect(await read()).toHaveProperty("clock.pausedAt");
    await resume();
    await pass(SHORT_PICK_MS);
    expect(await picked()).toHaveLength(1);
  });

  test("for a team the draft picks for at once waits the full clock", async () => {
    await leaveTeam(teams[1]);
    await start();
    await pick(ANN, P1);
    await pass(PICK_GAP_MS);
    expect(await picked()).toHaveLength(2);

    await undo();
    await pass(SHORT_PICK_MS - 1);
    expect(await picked()).toHaveLength(1);
    await pickFor(P3);
    expect(await squad(teams[1])).toEqual([P3]);
  });

  test("of a timed-out pick takes the timeout off, and auto-pick if it put him there", async () => {
    await start();
    await pass(SHORT_PICK_MS);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 1, autoPick: "fullClock" }]);

    await undo();
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 0 }]);
  });

  test("of a pick made at once leaves the count alone, and the full clock it puts back counts when it runs out", async () => {
    await start();
    await pass(SHORT_PICK_MS);
    await pick(BOB, P2);
    await pass(PICK_GAP_MS);
    await pick(BOB, P3);
    await pass(PICK_GAP_MS + SHORT_PICK_MS);
    await pass(PICK_GAP_MS);
    expect(await picked()).toHaveLength(5);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 2, autoPick: "atOnce" }]);

    await undo();
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 2, autoPick: "atOnce" }]);
    await pass(SHORT_PICK_MS - 1);
    expect(await picked()).toHaveLength(4);
    await pass(1);
    expect(await picked()).toHaveLength(5);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 3, autoPick: "atOnce" }]);
  });

  test("tells the whole league", async () => {
    await start();
    await pick(ANN, P1);
    await undo();

    expect(await subjects()).toContain("Pick 1 was undone");
  });

  test("is refused to anyone who doesn't run the league, with no pick made and once the draft is over", async () => {
    await expectRefused(undo(), commissionerRefusals.notStarted);
    await start();
    await expectRefused(undo(), commissionerRefusals.noPick);
    await pick(ANN, P1);
    await expectRefused(undo(1, ANN), refusals.notRunner);
    for (let made = 1; made < 6; made++) await pass(PICK_GAP_MS + SHORT_PICK_MS);
    expect(await picked()).toHaveLength(6);
    await pass(PICK_GAP_MS);
    await expectRefused(undo(), commissionerRefusals.over);
  });

  test("is refused, changing nothing, once another pick has been made since the one he saw", async () => {
    await leaveTeam(teams[1]);
    await start();
    await pick(ANN, P1);
    // Pick 1's 10 seconds end, and the draft picks for the team with no manager as he undoes pick 1.
    await pass(PICK_GAP_MS);
    const made = await picked();
    expect(made).toHaveLength(2);
    await expectRefused(undo(1), commissionerRefusals.notLastPick);

    expect(await picked()).toEqual(made);
    expect(await subjects()).not.toContain("Pick 2 was undone");
  });

  test("is refused, changing nothing, once the pick he saw is already undone", async () => {
    await start();
    await pick(ANN, P1);
    await pass(PICK_GAP_MS);
    await pick(BOB, P2);
    await undo(2);
    await expectRefused(undo(2), commissionerRefusals.notLastPick);
    expect(await picked()).toEqual([{ pick: 1, teamId: teams[0], playerCode: P1 }]);
  });
});

describe("the commissioner's pick for a team", () => {
  test("makes the pick for a team with a manager, filed as his and no timeout", async () => {
    await start();
    await pickFor(P1);

    expect(await squad(teams[0])).toEqual([P1]);
    expect(await timeouts()).toBeNull();
    expect(await eventsIn(t, leagueId)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "playerDrafted", playerCode: P1, by: COMMISSIONER })]));
    expect(await subjects()).toContain(`Player ${P1} was picked for ${(await read())?.order?.[0]?.name}`);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2, teamId: teams[1] } });
  });

  test("while paused keeps the draft paused, the next clock waiting for the resume", async () => {
    await start();
    await pause();
    await pickFor(P1);
    await pass(SHORT_PICK_MS * 10);

    expect(await picked()).toHaveLength(1);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2 } });
    expect(await read()).toHaveProperty("clock.pausedAt");
    await resume();
    const resumedAt = Date.now();
    expect(await read()).toMatchObject({ clock: { startsAt: resumedAt + PICK_GAP_MS } });
  });

  test("is refused to anyone who doesn't run the league", async () => {
    await start();
    await expectRefused(pickFor(P1, ANN), refusals.notRunner);
  });

  test("is refused, changing nothing, once the team he picks for has picked: it never lands on the next team (#1477)", async () => {
    await start();
    await pass(PICK_GAP_MS + SHORT_PICK_MS);
    const made = await picked();
    expect(made).toHaveLength(1);
    await expectRefused(pickForTeam(teams[0], P1, 1), pickRefusals.alreadyPicked((await read())!.order![0].name));
    expect(await picked()).toEqual(made);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2, teamId: teams[1] } });
  });

  test("S04.20: is refused, changing nothing, once that turn has passed, though the same team is on the clock again", async () => {
    // Bob has picks 2 and 3, and runs out of time on pick 2 as the commissioner picks for him.
    await start();
    await pick(ANN, P1);
    await pass(PICK_GAP_MS + SHORT_PICK_MS);
    const made = await picked();
    expect(made).toHaveLength(2);
    expect(await read()).toMatchObject({ onTheClock: { pick: 3, teamId: teams[1] } });
    await expectRefused(pickForTeam(teams[1], P3, 2), pickRefusals.notThisPick);

    expect(await picked()).toEqual(made);
    expect(await read()).toMatchObject({ onTheClock: { pick: 3, teamId: teams[1] } });
  });
});

describe("the pick time", () => {
  test("changes only while the draft is paused, reaching it on resume and League settings too", async () => {
    await elevenRounds();
    await start();
    await expectRefused(setPickTime(60), pickTimeRefusals.notPaused);
    await pause();
    await setPickTime(60);
    await resume();
    const resumedAt = Date.now();

    expect(await read()).toMatchObject({ clock: { startsAt: resumedAt, endsAt: resumedAt + 60 * SECOND_MS } });
    expect((await latestRules(t, leagueId)).rules.draft?.pickSeconds).toBe(60);
  });

  test("can't be changed from League settings while the draft runs unpaused", async () => {
    await start();
    const draft = { ...HELD_FIRST_RULES.draft!, pickSeconds: 60 };
    await expectRefused(changeRules(t, leagueId, rulesWith({ draft })), pickTimeRefusals.running);
  });

  test("is refused once the draft is over", async () => {
    await start();
    for (const [email, code] of [[ANN, P1], [BOB, P2], [BOB, P3], [ANN, MIDS[3].code], [ANN, MIDS[4].code], [BOB, MIDS[5].code]] as const) {
      await pick(email, code);
      await pass(PICK_GAP_MS);
    }
    expect(await read()).toMatchObject({ status: "over" });
    await expectRefused(setPickTime(60), commissionerRefusals.over);
  });

  test("is refused outside the league's limits, and to anyone who doesn't run the league", async () => {
    await elevenRounds();
    await start();
    await pause();
    await expectRefused(setPickTime(5), "The pick clock must be from 15 seconds to 24 hours, in whole seconds, not 5 seconds.");
    await expectRefused(setPickTime(60, ANN), refusals.notRunner);
  });
});

describe("I'll pick for this one", () => {
  test("runs the clock for a team with no manager, and when it runs out the draft picks with no timeout", async () => {
    await leaveTeam(teams[1]);
    await mark(teams[1]);
    await start();
    await pick(ANN, P1);
    await pass(PICK_GAP_MS);
    expect(await picked()).toHaveLength(1);

    await pickFor(P2);
    expect(await squad(teams[1])).toEqual([P2]);
    await pass(PICK_GAP_MS + SHORT_PICK_MS);
    expect(await picked()).toHaveLength(3);
    expect(await timeouts()).toBeNull();
  });

  test("S01.1: comes off at the start in a league with no commissioner, so the team is picked for at once (#4346)", async () => {
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { commissionerEmail: undefined, setUpBy: COMMISSIONER }));
    await leaveTeam(teams[1]);
    await mark(teams[1]);
    await start();
    expect(await isMarked(teams[1])).toBe(false);

    await pick(ANN, P1);
    await pass(PICK_GAP_MS);
    expect((await picked()).map(({ teamId }) => teamId)).toEqual([teams[0], teams[1]]);
    expect(await timeouts()).toBeNull();
  });

  test("can be taken back before the start, and comes off when a manager joins", async () => {
    await leaveTeam(teams[1]);
    await mark(teams[1]);
    await mark(teams[1], false);
    expect(await isMarked(teams[1])).toBe(false);

    await mark(teams[1]);
    expect(await isMarked(teams[1])).toBe(true);
    await addManager(t, leagueId, CAT, teams[1]);
    expect(await isMarked(teams[1])).toBe(false);
  });

  test("is refused for a team with a manager, once the draft has started, and to anyone who doesn't run the league", async () => {
    await expectRefused(mark(teams[0]), commissionerRefusals.hasManager(await teamName(t, teams[0])));
    await leaveTeam(teams[1]);
    await expectRefused(mark(teams[1], true, ANN), refusals.notRunner);
    await start();
    await expectRefused(mark(teams[1]), commissionerRefusals.draftStarted);
  });
});
