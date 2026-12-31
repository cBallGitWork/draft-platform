import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { CLOCK_CHECK_MS, type DraftJob, PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { autoPickFailedLetter, draftEndFailedLetter, pickClockFailedLetter } from "../../../convex/mail/draftLetterWords";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { ANN, BOB, COMMISSIONER, freshLeague, lettersTo, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { silenceConsoleError } from "../../support/convex/test.harness";

// A clock job Convex stops whole (spec/04, The picks, S04.36; #4982): in a playtest auto-pick ran past
// Convex's time limit, its own catch went with it, and the draft sat at 0:00 until its manager
// picked by hand. Whatever kills the job, the draft pauses and the commissioner gets one letter.

/** The clock's job whose next run dies whole, as past one of Convex's limits: its catch never runs. */
const dying = vi.hoisted(() => ({ job: null as DraftJob | null }));
vi.mock("../../../convex/shared/errors", async (actual) => {
  const errors = await actual<typeof import("../../../convex/shared/errors")>();
  const orTell: typeof errors.orTell = async (words, work, tell) => {
    if (dying.job === null || !words.endsWith(LEAGUE_JOB_FAILED[dying.job])) return errors.orTell(words, work, tell);
    dying.job = null;
    throw new Error("Your request timed out performing too many system operations");
  };
  return { ...errors, orTell };
});
const dies = (job: DraftJob) => (dying.job = job);

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
const { start, read, pass, pick, pickAndWait, pause, resume, setSquadSize, as } = draftSteps(() => ({ t, leagueId }));

const paused = () => t.run(async (ctx) => (await ctx.db.query("drafts").unique())?.clock?.paused !== undefined);
const picked = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ pick: number, playerCode }) => [number, playerCode]));
const failureSubjects = new Set([autoPickFailedLetter(1, "").subject, pickClockFailedLetter(1, "").subject, draftEndFailedLetter().subject]);
/** The 10 seconds after a pick pass, its next job due then dies, and its check looks a few
 *  seconds on. The check is a pass of its own: in one, convex-test would run it beside the job. */
const diesThenChecked = async () => {
  await pass(PICK_GAP_MS);
  await pass(CLOCK_CHECK_MS);
};
const failureLetters =async (email: string) => (await lettersTo(t, email)).filter(({ subject }) => failureSubjects.has(subject));

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 2 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [101, 102, 103, 104, 105, 106].map((code) => midfielder(code)));
  });
  silenceConsoleError();
});

test("S04.36: an auto-pick that dies whole pauses the draft, the commissioner gets one letter, and a resume picks", async () => {
  await setSquadSize(3);
  await start();
  dies("autoPick");
  await pass(FIRST_PICK_MS);
  expect(await paused()).toBe(false);
  await pass(CLOCK_CHECK_MS);
  expect(await paused()).toBe(true);
  expect(await picked()).toEqual([]);
  expect(await failureLetters(COMMISSIONER)).toMatchObject([autoPickFailedLetter(1, await teamName(t, teams[0]))]);
  expect([await failureLetters(ANN), await failureLetters(BOB)]).toEqual([[], []]);

  await resume();
  await pass(CLOCK_CHECK_MS);
  expect(await picked()).toEqual([[1, 101]]);
  expect(await failureLetters(COMMISSIONER)).toHaveLength(1);
});

test("S04.36: a clock that dies as it starts pauses the draft, and a resume starts it", async () => {
  await setSquadSize(3);
  await start();
  await pick(ANN, 101);
  dies("pickClock");
  await diesThenChecked();
  expect(await paused()).toBe(true);
  expect(await failureLetters(COMMISSIONER)).toMatchObject([pickClockFailedLetter(2, await teamName(t, teams[1]))]);

  await resume();
  await pass(0);
  expect(await paused()).toBe(false);
  await pick(BOB, 102);
  expect(await picked()).toEqual([[1, 101], [2, 102]]);
});

test("S04.36: a draft whose end dies pauses, and a resume ends it", async () => {
  await setSquadSize(1);
  await start();
  await pickAndWait(ANN, 101);
  await pick(BOB, 102);
  dies("draftEnd");
  await diesThenChecked();
  expect(await paused()).toBe(true);
  expect(await failureLetters(COMMISSIONER)).toMatchObject([draftEndFailedLetter()]);

  await resume();
  await pass(0);
  expect(await read()).toMatchObject({ status: "over" });
});

test("S04.36: a healthy auto-pick, a pick in time, an undo and a pause leave the check doing nothing", async () => {
  await setSquadSize(3);
  await start();
  await pass(FIRST_PICK_MS + CLOCK_CHECK_MS);
  await pickAndWait(BOB, 102);
  await pass(CLOCK_CHECK_MS);
  await pick(BOB, 103);
  await (await as(BOB)).mutation(api.draft.pickWindow.undoMyPick, { leagueId });
  await pass(PICK_GAP_MS + CLOCK_CHECK_MS);
  expect(await paused()).toBe(false);
  await pause();
  await pass(FIRST_PICK_MS + CLOCK_CHECK_MS);
  expect(await picked()).toEqual([[1, 101], [2, 102]]);
  expect(await failureLetters(COMMISSIONER)).toEqual([]);
  await resume();
  await pass(FIRST_PICK_MS + CLOCK_CHECK_MS);
  expect(await picked()).toEqual([[1, 101], [2, 102], [3, 103]]);
  expect(await failureLetters(COMMISSIONER)).toEqual([]);
});
