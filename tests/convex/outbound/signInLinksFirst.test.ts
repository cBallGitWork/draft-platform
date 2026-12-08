import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { EMAILS_PER_DAY, OTHER_MAIL_PER_DAY } from "../../../convex/outbound/emailLimit";
import { asCommissioner, emailsTo, finishWhatIsDueNow, invitesPage } from "../../support/convex/joining.harness";
import { ANN, COMMISSIONER, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ask, sentToday, setSentToday, type SentEmail } from "../../support/convex/signIn.harness";

// Sign-in links come first when the day's emails run short (spec/02, #2881): other mail stops short
// of the day's limit, leaving the rest for sign-in links.

let t: TestConvex;
let sent: SentEmail[];
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague());
});

describe("with only the emails kept for sign-in links left", () => {
  beforeEach(() => setSentToday(t, OTHER_MAIL_PER_DAY));

  test("S02.5: a sign-in link still goes today", async () => {
    const before = emailsTo(sent, COMMISSIONER).length;
    expect(await ask(t, COMMISSIONER)).toBe("checkYourEmail");
    expect(emailsTo(sent, COMMISSIONER)).toHaveLength(before + 1);
  });

  test("S02.5: an emailed invite waits for tomorrow, leaving them to sign-in links", async () => {
    const inviteId = await (await asCommissioner(t)).mutation(api.joining.invites.send, { leagueId, email: ANN });
    await finishWhatIsDueNow(t);

    const invite = (await invitesPage(t, leagueId))?.invites.find((row) => row.inviteId === inviteId);
    expect(invite?.delivery).toBe("waiting");
    expect(emailsTo(sent, ANN)).toEqual([]);
    expect(await sentToday(t)).toBe(OTHER_MAIL_PER_DAY);
  });
});

test("S02.5: once all the day's emails are gone, sign-in links are paused too", async () => {
  await setSentToday(t, EMAILS_PER_DAY);
  expect(await ask(t, COMMISSIONER)).toBe("paused");
});
