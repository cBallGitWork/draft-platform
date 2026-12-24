import { beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { pickFirstLineupAgain } from "../../../convex/lineup/lineups";
import { autoPickFailedLetter } from "../../../convex/mail/draftLetterWords";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { ANN, BOB, COMMISSIONER, freshLeague, lettersTo, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { silenceConsoleError } from "../../support/convex/test.harness";

// Auto-pick failing on an error (spec/04, The picks, S04.36): "Pause and tell the commissioner"
// (Craig, 22 Dec 2026). None of the failed pick is kept, the draft pauses on it, the commissioner
// gets a letter and the admin an email (S15.15), and the commissioner picks for the team or resumes.

vi.mock("../../../convex/lineup/lineups", async (actual) => {
  const lineups = await actual<typeof import("../../../convex/lineup/lineups")>();
  return { ...lineups, pickFirstLineupAgain: vi.fn(lineups.pickFirstLineupAgain) };
});
const FAULT = "the line-up couldn't be picked";
/** The next pick made throws once its player is already on the team. */
const nextPickFails = () => vi.mocked(pickFirstLineupAgain).mockRejectedValueOnce(new Error(FAULT));

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
let sent: SentEmail[];
const { start, read, pass, pick, pickFor, resume, setSquadSize } = draftSteps(() => ({ t, leagueId }));

const picked = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ pick: number, playerCode }) => [number, playerCode]));
const inSquads = () => t.run(async (ctx) => (await ctx.db.query("squadPlayers").collect()).map(({ playerCode }) => playerCode));
const failureLetters = async (email: string) => {
  const { subject } = autoPickFailedLetter(1, "");
  return (await lettersTo(t, email)).filter((letter) => letter.subject === subject);
};

beforeEach(async () => {
  vi.mocked(pickFirstLineupAgain).mockClear();
  ({ t, leagueId, teams, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [101, 102, 103, 104, 105, 106].map((code) => midfielder(code)));
  });
  await setSquadSize(3);
  await start();
  silenceConsoleError();
  nextPickFails();
  await pass(FIRST_PICK_MS);
});

test("S04.36: the draft pauses on the pick, none of it kept, and only the commissioner gets a letter", async () => {
  expect(await read()).toMatchObject({ status: "live", onTheClock: { pick: 1, teamId: teams[0] } });
  expect(await read()).toHaveProperty("clock.pausedAt");
  expect([await picked(), await inSquads()]).toEqual([[], []]);
  expect(await t.run(async (ctx) => (await ctx.db.query("drafts").unique())?.timeouts)).toBeNull();

  expect(await failureLetters(COMMISSIONER)).toMatchObject([autoPickFailedLetter(1, await teamName(t, teams[0]))]);
  expect([await failureLetters(ANN), await failureLetters(BOB)]).toEqual([[], []]);
});

test("S15.15: the admin is emailed why", () => {
  const emails = sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED.autoPick));
  expect(emails).toHaveLength(1);
  expect(emails[0].text).toContain(FAULT);
});

test("S04.36: the commissioner resumes, and auto-pick tries the pick again", async () => {
  await resume();
  await pass(0);
  expect(await picked()).toEqual([[1, 101]]);
  await pass(PICK_GAP_MS);
  await pick(BOB, 102);
  expect(await picked()).toHaveLength(2);
});

test("S04.36: the commissioner picks for the team, and the draft runs on once he resumes", async () => {
  await pickFor(teams[0], 105);
  await resume();
  await pass(PICK_GAP_MS + FIRST_PICK_MS);
  expect(await picked()).toEqual([[1, 105], [2, 101]]);
});

test("S04.36: failing again after a resume pauses it again", async () => {
  await pass(10 * SECOND_MS);
  nextPickFails();
  await resume();
  await pass(0);
  expect(await read()).toHaveProperty("clock.pausedAt");
  expect(await failureLetters(COMMISSIONER)).toHaveLength(2);
});
