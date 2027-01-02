import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { UP_NEXT_EMAIL_OVER_MS } from "../../../convex/draft/draftLetters";
import { UP_NEXT_SUBJECT as UP_NEXT, upNextEmailsStoppedLetter, upNextEmailSubject } from "../../../convex/mail/draftLetterWords";
import { startOfNextDay } from "../../../convex/outbound/emailLimit";
import { momentIn } from "../../../convex/shared/moments";
import { DAY_MS, SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { ANN, BOB, COMMISSIONER, LEAGUE_NAME, freshLeague, lettersAsRead, type TestConvex } from "../../support/convex/leagues.harness";
import { spendTodaysEmails, type SentEmail } from "../../support/convex/signIn.harness";
import { silenceConsoleWarn } from "../../support/convex/test.harness";

// When a slow draft's "you're up next" emails run out for the day (spec/11 S11.3; #4734): the first
// turn in a UTC day that goes without its email files the whole league one letter, and the draft
// room's notice shows until midnight UTC. Only the day's limit sets it off.

let t: TestConvex;
let leagueId: Id<"leagues">;
let sent: SentEmail[];

const MIDS = [101, 102, 103, 104].map((code) => midfielder(code));
const [A1] = MIDS.map(({ playerId }) => playerId);
/** The league letter's subject, which tells no time. */
const STOPPED = upNextEmailsStoppedLetter(0, String).subject;
const OVER_10_MINUTES = UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1;

const { as, start, pick, pass, read, setPickSeconds, setSquadSize } = draftSteps(() => ({ t, leagueId }));
const letters = () => lettersAsRead(t);
const stoppedLetters = async () => (await letters()).filter(({ subject }) => subject === STOPPED);
const upNextEmails = () => sent.filter(({ subject }) => subject.startsWith(upNextEmailSubject(LEAGUE_NAME)));

beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await setSquadSize(2);
  silenceConsoleWarn();
});

describe("the up-next emails stopped for the day", () => {
  test("S11.3: two turns in a row with none left send no email, file each manager's up-next letter, and file the league one letter, telling midnight UTC", async () => {
    await setPickSeconds(OVER_10_MINUTES);
    await as(COMMISSIONER);
    await spendTodaysEmails(t);
    await start();
    await pass(0);
    const upNextTo = async () => (await letters()).filter(({ subject }) => subject === UP_NEXT).map(({ to }) => to);
    expect(await upNextTo()).toEqual([ANN]);
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);

    const backAt = startOfNextDay(Date.now());
    expect(upNextEmails()).toEqual([]);
    // Ann's went from Mail with her pick (S04.77).
    expect(await upNextTo()).toEqual([BOB]);
    expect(await stoppedLetters()).toEqual(
      [COMMISSIONER, ANN, BOB].map((to) => ({
        to,
        ...upNextEmailsStoppedLetter(backAt, (at) => momentIn(at, undefined)),
        read: false,
      })),
    );
    expect(await read()).toMatchObject({ status: "live", emailsBackAt: backAt });
  });

  test("S11.3: the next day's first turn with none left files the league another", async () => {
    await setPickSeconds((2 * DAY_MS) / SECOND_MS);
    await as(COMMISSIONER);
    await spendTodaysEmails(t);
    await start();
    await pass(DAY_MS);
    await spendTodaysEmails(t);
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);

    expect(upNextEmails()).toEqual([]);
    expect((await stoppedLetters()).map(({ to }) => to)).toEqual([COMMISSIONER, ANN, BOB, COMMISSIONER, ANN, BOB]);
    expect(await read()).toMatchObject({ emailsBackAt: startOfNextDay(Date.now()) });
  });

  test("S11.3: a clock of 10 minutes or less files none", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS);
    await as(COMMISSIONER);
    await spendTodaysEmails(t);
    await start();
    await pass(0);

    expect(await stoppedLetters()).toEqual([]);
    expect(await read()).not.toHaveProperty("emailsBackAt");
  });

  test("S11.3: a manager who switched the email off doesn't set it off", async () => {
    await setPickSeconds(OVER_10_MINUTES);
    await (await as(ANN)).mutation(api.signIn.emailSwitches.switchEmail, { kind: "onTheClock", on: false });
    await spendTodaysEmails(t);
    await start();
    await pass(0);

    expect(await stoppedLetters()).toEqual([]);
  });
});
