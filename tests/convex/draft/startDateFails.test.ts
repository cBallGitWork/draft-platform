import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { tellUpNext } from "../../../convex/draft/draftLetters";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { draftNotStartedLetter } from "../../../convex/mail/draftLetterWords";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { draftSteps } from "../../support/convex/draft.harness";
import { ANN, BOB, COMMISSIONER, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { silenceConsoleError, silenceConsoleWarn } from "../../support/convex/test.harness";

// The draft failing to start, on an error, at the date its commissioner set: as when it can't start
// (S04.13), it keeps nothing, clears the date and tells the commissioner, who can press start; and
// the admin is emailed why (S15.15).

vi.mock("../../../convex/draft/draftLetters", async (actual) => {
  const letters = await actual<typeof import("../../../convex/draft/draftLetters")>();
  return { ...letters, tellUpNext: vi.fn(letters.tellUpNext) };
});
const FAULT = "the league couldn't be read";
const { subject: NOT_STARTED } = draftNotStartedLetter(0, "", String);

let t: TestConvex;
let leagueId: Id<"leagues">;
let sent: SentEmail[];
const { as, start, read, pass } = draftSteps(() => ({ t, leagueId }));

const setStart = async (startsAt: number) => (await as(COMMISSIONER)).mutation(api.draft.draftStart.setStart, { leagueId, startsAt });
const notStartedLetters = async (email: string) => (await lettersTo(t, email)).filter(({ subject }) => subject === NOT_STARTED);
const adminEmails = () => sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED.draftStart));

beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  silenceConsoleError();
  silenceConsoleWarn();
  await setStart(Date.now() + HOUR_MS);
});

/** The date comes, and the start fails on its last step, so everything written before it has to go. */
async function dateComesAndFails() {
  vi.mocked(tellUpNext).mockRejectedValueOnce(new Error(FAULT));
  await pass(HOUR_MS);
}

test("S04.13: the draft waits with its date cleared, and only the commissioner gets a letter, saying why", async () => {
  await dateComesAndFails();
  expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
  expect(await notStartedLetters(COMMISSIONER)).toMatchObject([{ body: expect.stringContaining(draftStartRefusals.failed) }]);
  expect([await notStartedLetters(ANN), await notStartedLetters(BOB)]).toEqual([[], []]);
});

test("S15.15: emails the admin why", async () => {
  await dateComesAndFails();
  expect(adminEmails()).toMatchObject([{ text: expect.stringContaining(FAULT) }]);
});

test("the commissioner can press start after", async () => {
  await dateComesAndFails();
  await start();
  expect(await read()).toMatchObject({ status: "live", onTheClock: { pick: 1 } });
});

test("a new date set before the failure is told stands", async () => {
  const later = Date.now() + DAY_MS;
  await setStart(later);
  await t.mutation(internal.draft.draftStart.startOnDateFailed, { leagueId, error: FAULT });
  expect(await read()).toMatchObject({ status: "waiting", startsAt: later });
  expect(await notStartedLetters(COMMISSIONER)).toEqual([]);
});
