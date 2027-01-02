import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, FIRST_PICK_MS, midfielder, SHORT_PICK_MS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";

// The clock a manager's undo of his own pick gives back (#4125), beside pickWindow.test.ts's undo:
// a pause keeps the time left (`S04.42`), a pick time changed in a pause gives the full new time on
// resume (`S04.43`), and a pick the commissioner's undo put back keeps its full clock, auto-pick
// waiting until it runs out (`S04.44`).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const MIDS = [101, 102, 103].map((code) => midfielder(code));
const [A1, A2] = MIDS.map(({ playerId }) => playerId);

const { as, read, start, pick, pause, resume, pass, setSquadSize, setPickSeconds, commissionerUndo } = draftSteps(() => ({ t, leagueId }));
const undoOwnPick = async (email: string) => (await as(email)).mutation(api.draft.pickWindow.undoMyPick, { leagueId });
const picked = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ playerId }) => playerId));
/** The clock `read` shows for Ann's first pick, from `now` for `ms`. */
const annOnTheClock = (now: number, ms: number) => ({ onTheClock: { pick: 1, teamId: teams[0] }, clock: { startsAt: now, endsAt: now + ms } });

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await setSquadSize(2);
});

describe("his undo inside a pause", () => {
  /** Ann picks a quarter into her clock, and the commissioner pauses 2 seconds into her 10. */
  const pickThenPause = async () => {
    await start();
    await pass(FIRST_PICK_MS / 4);
    await pick(ANN, A1);
    await pass(2 * SECOND_MS);
    await pause();
  };

  test("S04.43: a pick time changed in the pause before his undo gives his pick the full new time on resume", async () => {
    await pickThenPause();
    await setPickSeconds(SHORT_PICK_SECONDS);
    await undoOwnPick(ANN);

    await resume();
    expect(await read()).toMatchObject(annOnTheClock(Date.now(), SHORT_PICK_MS));
  });

  test("S04.43: a pick time changed in the pause after his undo gives the full new time too", async () => {
    await pickThenPause();
    await undoOwnPick(ANN);
    await setPickSeconds(SHORT_PICK_SECONDS);

    await resume();
    expect(await read()).toMatchObject(annOnTheClock(Date.now(), SHORT_PICK_MS));
  });

  test("S04.42: with no change of pick time, his undo in the pause still gives back the time he had left", async () => {
    await pickThenPause();
    await undoOwnPick(ANN);

    await resume();
    expect(await read()).toMatchObject(annOnTheClock(Date.now(), (FIRST_PICK_MS * 3) / 4));
  });
});

describe("the commissioner's undo inside a pause", () => {
  test("S04.43: a pick time changed and changed back in the pause, his undo between, resumes on the pick time in force", async () => {
    await start();
    await pick(ANN, A1);
    await pause();
    await setPickSeconds(SHORT_PICK_SECONDS);
    await commissionerUndo();
    await setPickSeconds(FIRST_PICK_MS / SECOND_MS);

    await resume();
    expect(await read()).toMatchObject(annOnTheClock(Date.now(), FIRST_PICK_MS));
  });
});

describe("his undo on the full clock the commissioner's undo gave", () => {
  test("S04.44: on auto-pick, it keeps that clock: nothing is picked for him at once, only once it runs out", async () => {
    await (await as(ANN)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
    await start();
    await pass(0);
    // The draft picks for him at once, and the commissioner takes it back, giving him a full clock.
    expect(await picked()).toHaveLength(1);
    await commissionerUndo();
    await pass(FIRST_PICK_MS / 4);
    await pick(ANN, A1);
    await pass(2 * SECOND_MS);
    await undoOwnPick(ANN);
    const now = Date.now();

    await pass(SECOND_MS);
    expect(await picked()).toEqual([]);
    expect(await read()).toMatchObject(annOnTheClock(now, (FIRST_PICK_MS * 3) / 4));
    await pass((FIRST_PICK_MS * 3) / 4);
    expect(await picked()).toHaveLength(1);
  });

  test("S04.44: off auto-pick, it gives back the time he had left, the draft picking for him only when it runs out", async () => {
    await start();
    await pick(ANN, A1);
    await commissionerUndo();
    await pass(FIRST_PICK_MS / 4);
    await pick(ANN, A2);
    await undoOwnPick(ANN);

    expect(await read()).toMatchObject(annOnTheClock(Date.now(), (FIRST_PICK_MS * 3) / 4));
    await pass((FIRST_PICK_MS * 3) / 4 - 1);
    expect(await picked()).toEqual([]);
    await pass(1);
    expect(await picked()).toHaveLength(1);
  });
});
