import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { UP_NEXT_EMAIL_OVER_MS } from "../../../convex/draft/draftLetters";
import { UP_NEXT_SUBJECT as UP_NEXT } from "../../../convex/mail/draftLetterWords";
import type { SwitchableEmail } from "../../../convex/signIn/emailSwitches";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { emailsTo, invite, lastEmailTo } from "../../support/convex/joining.harness";
import { ANN, BOB, COMMISSIONER, accountOf, actingAs, freshLeague, lettersAsRead, type TestConvex } from "../../support/convex/leagues.harness";
import { ask, type SentEmail } from "../../support/convex/signIn.harness";

// The two emails a manager can switch off on the Account page, "on the clock" and waiver results,
// both on to start; every other email is always sent (spec/25 S25.4).

let t: TestConvex;
let leagueId: Id<"leagues">;
let sent: SentEmail[];
beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
});

const switchEmail = async (email: string, kind: SwitchableEmail, on: boolean) =>
  (await actingAs(t, email)).mutation(api.signIn.emailSwitches.switchEmail, { kind, on });
const switchBothOff = async (email: string) => {
  await switchEmail(email, "onTheClock", false);
  await switchEmail(email, "waiverResults", false);
};

describe("S25.4: a switch each for on the clock and waiver results", () => {
  test("both are on to start, and each switches off and on again on its own", async () => {
    expect((await accountOf(t, ANN)).emailsOff).toEqual([]);
    await switchBothOff(ANN);
    expect((await accountOf(t, ANN)).emailsOff).toEqual(["onTheClock", "waiverResults"]);
    await switchEmail(ANN, "onTheClock", true);
    await switchEmail(ANN, "onTheClock", true);
    expect((await accountOf(t, ANN)).emailsOff).toEqual(["waiverResults"]);
    expect((await accountOf(t, BOB)).emailsOff).toEqual([]);
  });

  test("with on the clock off, his up-next email isn't sent, though the letter still is", async () => {
    const mids = [101, 102, 103, 104].map((code) => midfielder(code));
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayers(ctx, mids);
    });
    const { start, pass, setPickSeconds, setSquadSize } = draftSteps(() => ({ t, leagueId }));
    await setSquadSize(2);
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1);
    await switchEmail(ANN, "onTheClock", false);
    await start();
    await pass(0);

    expect(sent.filter(({ subject }) => subject === UP_NEXT)).toEqual([]);
    expect((await lettersAsRead(t)).filter(({ subject }) => subject === UP_NEXT)).toMatchObject([{ to: ANN }]);
  });

  test("with both off, sign-in links and invites still go", async () => {
    await switchBothOff(COMMISSIONER);
    const before = emailsTo(sent, COMMISSIONER).length;
    await ask(t, COMMISSIONER);
    expect(emailsTo(sent, COMMISSIONER)).toHaveLength(before + 1);

    const cat = "cat@example.com";
    await switchBothOff(cat);
    await invite(t, leagueId, cat);
    expect(emailsTo(sent, cat)).toHaveLength(1);
    expect(lastEmailTo(sent, cat).text).toContain("invited you");
  });
});
