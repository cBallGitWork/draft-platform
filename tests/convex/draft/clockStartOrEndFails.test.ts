import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { tellUpNext } from "../../../convex/draft/draftLetters";
import { draftOf } from "../../../convex/draft/draftRow";
import { startAfterDraft } from "../../../convex/gameweeks/scoringStart";
import { DRAFT_OVER_SUBJECT, draftStoppedLetter, UP_NEXT_SUBJECT } from "../../../convex/mail/draftLetterWords";
import { LEAGUE_JOB_FAILED, type LeagueJob } from "../../../convex/football/feed/feedSchedule";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { ANN, BOB, COMMISSIONER, freshLeague, lettersTo, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { silenceConsoleError } from "../../support/convex/test.harness";

// A pick's clock failing to start, or the draft failing to end, on an error: as a failed auto-pick
// does (S04.36; autoPickFails.test.ts), it keeps nothing, pauses the draft, tells the commissioner
// and emails the admin why (S15.15). Resuming tries it again.

vi.mock("../../../convex/draft/draftLetters", async (actual) => {
  const letters = await actual<typeof import("../../../convex/draft/draftLetters")>();
  return { ...letters, tellUpNext: vi.fn(letters.tellUpNext) };
});
vi.mock("../../../convex/gameweeks/scoringStart", async (actual) => {
  const starts = await actual<typeof import("../../../convex/gameweeks/scoringStart")>();
  return { ...starts, startAfterDraft: vi.fn(starts.startAfterDraft) };
});
const FAULT = "the league couldn't be read";
const fails = (step: typeof tellUpNext | typeof startAfterDraft) => vi.mocked(step).mockRejectedValueOnce(new Error(FAULT));

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
let sent: SentEmail[];
const { start, read, pass, pick, pickAndWait, pickFor, resume, setSquadSize } = draftSteps(() => ({ t, leagueId }));

const subjectsTo = async (email: string) => (await lettersTo(t, email)).map(({ subject }) => subject);
const pausedLetters = async (email: string) => (await lettersTo(t, email)).filter(({ subject }) => subject.includes("paused"));
const adminEmails = (job: LeagueJob) => sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED[job]));
const firstLineups = () => t.run(async (ctx) => (await ctx.db.query("lineups").collect()).filter(({ firstLineup }) => firstLineup).length);

beforeEach(async () => {
  ({ t, leagueId, teams, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [101, 102, 103].map((code) => midfielder(code)));
  });
  await setSquadSize(1);
  // A season to come, so there is a gameweek for the lineups to be saved from.
  await holdGameweeks(t, { next: 1 });
  await start();
  silenceConsoleError();
});

describe("a pick's clock that can't start", () => {
  beforeEach(async () => {
    await pick(ANN, 101);
    fails(tellUpNext);
    await pass(PICK_GAP_MS);
  });

  test("S04.36: pauses the draft on that pick, and only the commissioner gets a letter, naming the pick and team", async () => {
    expect(await read()).toMatchObject({ status: "live", onTheClock: { pick: 2, teamId: teams[1] }, clock: { pausedAt: Date.now() } });
    expect(await pausedLetters(COMMISSIONER)).toMatchObject([{ body: expect.stringContaining(`pick 2 for ${await teamName(t, teams[1])}`) }]);
    expect([await pausedLetters(ANN), await pausedLetters(BOB)]).toEqual([[], []]);
  });

  test("S15.15: emails the admin why", () => {
    expect(adminEmails("pickClock")).toMatchObject([{ text: expect.stringContaining(FAULT) }]);
  });

  test("S04.36: starts in full once the commissioner resumes, its manager told, and auto-pick picks when it runs out", async () => {
    await pass(FIRST_PICK_MS);
    await resume();
    await pass(0);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2 }, clock: { endsAt: Date.now() + FIRST_PICK_MS } });
    expect(await read()).not.toHaveProperty("clock.pausedAt");
    expect(await subjectsTo(BOB)).toContain(UP_NEXT_SUBJECT);
    await pass(FIRST_PICK_MS);
    expect(await read()).toMatchObject({ status: "ending", picksMade: 2 });
  });

  test("S04.36: the commissioner picks for the team instead, and the draft runs on once he resumes", async () => {
    await pickFor(teams[1], 103);
    await resume();
    await pass(PICK_GAP_MS);
    expect(await read()).toMatchObject({ status: "over", picksMade: 2 });
  });
});

test("S04.36: a failure whose team can't be read still pauses the draft, and the letter names only the pick", async () => {
  await pick(ANN, 101);
  await t.run((ctx) => ctx.db.delete("teams", teams[1]));
  await pass(PICK_GAP_MS);
  const draft = await t.run((ctx) => draftOf(ctx, leagueId));
  expect(draft?.clock).toMatchObject({ pick: 2, paused: { at: Date.now() } });
  expect(await pausedLetters(COMMISSIONER)).toMatchObject([draftStoppedLetter(2)]);
  expect(adminEmails("pickClock")).toHaveLength(1);
});

describe("a draft that can't end", () => {
  beforeEach(async () => {
    await pickAndWait(ANN, 101);
    await pick(BOB, 102);
    fails(startAfterDraft);
    await pass(PICK_GAP_MS);
  });

  test("S04.36: is paused, not over, with none of its ending kept, and only the commissioner gets a letter", async () => {
    expect(await read()).toMatchObject({ status: "ending", picksMade: 2, pausedAt: Date.now() });
    expect(await firstLineups()).toBe(2);
    expect(await subjectsTo(ANN)).not.toContain(DRAFT_OVER_SUBJECT);
    expect(await pausedLetters(COMMISSIONER)).toHaveLength(1);
    expect([await pausedLetters(ANN), await pausedLetters(BOB)]).toEqual([[], []]);
  });

  test("S15.15: emails the admin why", () => {
    expect(adminEmails("draftEnd")).toMatchObject([{ text: expect.stringContaining(FAULT) }]);
  });

  test("S04.36: ends once the commissioner resumes, each line-up saved and the league told once", async () => {
    await resume();
    await pass(0);
    expect(await read()).toMatchObject({ status: "over", picksMade: 2 });
    expect(await firstLineups()).toBe(0);
    expect((await subjectsTo(ANN)).filter((subject) => subject === DRAFT_OVER_SUBJECT)).toHaveLength(1);
  });

  test("S04.36: failing again after a resume pauses it again", async () => {
    fails(startAfterDraft);
    await resume();
    await pass(0);
    expect(await read()).toMatchObject({ status: "ending", pausedAt: Date.now() });
    expect(await pausedLetters(COMMISSIONER)).toHaveLength(2);
  });
});
