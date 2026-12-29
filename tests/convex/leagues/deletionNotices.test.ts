import { beforeEach, describe, expect, test, vi } from "vitest";
import { getFunctionName } from "convex/server";
import { api, internal } from "../../../convex/_generated/api";
import { adminByline } from "../../../convex/mail/letterWords";
import type { Id } from "../../../convex/_generated/dataModel";
import { deletes, leagueWithPeople, moreEventsThanOneRun, undoes } from "../../support/convex/leagueDeletion.harness";
import { UNEMAILED_KEPT_MS, notEmailedLog, waitingLog } from "../../../convex/leagues/deletionNotices";
import { PRUNE_ORDER } from "../../../convex/admin/runLogs";
import { BATCH_SIZE } from "../../../convex/shared/syncRuns";
import { ADMIN, COMMISSIONER, CO_COMMISSIONER, LEAGUE_NAME, type TestConvex, ANN, BOB, actingAs } from "../../support/convex/leagues.harness";
import { OTHER_MAIL_PER_DAY, startOfNextDay } from "../../../convex/outbound/emailLimit";
import { moveEmail } from "../../../convex/signIn/emailMove";
import { finishWhatIsDueNow } from "../../support/convex/joining.harness";
import { fakeResend, sentToday, setSentToday, signInDeployment, type SentEmail } from "../../support/convex/signIn.harness";
import { elapse, pendingJobs, silenceConsoleError, everyJobRuns } from "../../support/convex/test.harness";

// The email saying a league has been deleted, sent only once it is gone for good (#320, spec/13,
// Deleting): "just delay the deletion email until its actually gone".

let t: TestConvex;
let leagueId: Id<"leagues">;
let sent: SentEmail[];
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
  leagueId = await leagueWithPeople(t);
  sent = fakeResend();
});

/** The day runs out, the league is deleted for good, and the emails saying so are sent. */
const goneForGood = () => everyJobRuns(t);

/** The commissioner deletes the league and the clock reaches the moment before it goes: the day's
 *  emails counted from here are the day it goes, not the day it was deleted. */
async function toTheMomentBeforeItGoes() {
  const deletesAt = await deletes(t, COMMISSIONER, leagueId);
  await elapse(t, deletesAt - 1 - Date.now());
}

/** Each row kept for someone who wasn't told, without when it was kept. */
const unemailedRows = async () =>
  (await t.run((ctx) => ctx.db.query("unemailedDeletions").collect())).map(({ leagueName, by, email, reason, sendError }) => ({
    leagueName,
    by,
    email,
    reason,
    sendError,
  }));

describe("while a deletion can be undone", () => {
  test("deleting a league emails nobody, up to the moment before it goes", async () => {
    await toTheMomentBeforeItGoes();
    expect(sent).toEqual([]);
  });

  test("undoing it emails nobody, then or after the day", async () => {
    await deletes(t, COMMISSIONER, leagueId);
    await undoes(t, COMMISSIONER, leagueId);
    await goneForGood();
    expect(sent).toEqual([]);
    expect(await unemailedRows()).toEqual([]);
  });
});

describe("once it is gone for good, it emails", () => {
  test("everyone who had a part in it but whoever deleted it, once each, saying it has been deleted", async () => {
    await deletes(t, COMMISSIONER, leagueId);
    await goneForGood();

    expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER, ANN, BOB]);
    expect(sent[0].subject).toBe(`${LEAGUE_NAME} has been deleted`);
    expect(sent[0].text).toContain(`deleted ${LEAGUE_NAME}. It is gone for good`);
  });

  test("S16.11: naming a commissioner who deleted it by display name, never by email", async () => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
    await deletes(t, COMMISSIONER, leagueId);
    await goneForGood();
    expect(sent[0].text).toContain(`Gaffer deleted ${LEAGUE_NAME}.`);
    expect(sent.some((email) => email.text.includes("@"))).toBe(false);
  });

  test("the commissioner too, when the admin deleted it", async () => {
    await deletes(t, ADMIN, leagueId);
    await goneForGood();
    expect(sent.map((email) => email.to)).toEqual([COMMISSIONER, CO_COMMISSIONER, ANN, BOB]);
  });

  test("S16.11: naming the admin who deleted it as the admin, never by email", async () => {
    await deletes(t, ADMIN, leagueId);
    await goneForGood();
    expect(sent[0].text).toContain(`${adminByline} deleted ${LEAGUE_NAME}.`);
    expect(sent.some((email) => email.text.includes("@"))).toBe(false);
  });

  test("the same people once each, when the league takes more than one run to delete", async () => {
    await moreEventsThanOneRun(t, leagueId);
    await deletes(t, COMMISSIONER, leagueId);
    await goneForGood();
    expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER, ANN, BOB]);
  });

  test("each counting against the day's emails: the day it goes", async () => {
    await toTheMomentBeforeItGoes();
    const before = await sentToday(t);
    await goneForGood();
    expect(await sentToday(t)).toBe(before + 3);
  });
});

describe("past the day's emails (spec/13, #837)", () => {
  /** The league goes for good with `left` of the day's emails for other mail than sign-in links
   *  still to send, and what is due then runs: nothing waiting for the next day does. */
  async function goesWithEmailsLeft(left: number) {
    await toTheMomentBeforeItGoes();
    await setSentToday(t, OTHER_MAIL_PER_DAY - left);
    await elapse(t, 1);
    await finishWhatIsDueNow(t);
  }

  /** The runs still to come, with when each is due. */
  const runsToCome = async () =>
    (await pendingJobs(t)).map(({ name, args, scheduledTime }) => ({ name, emails: (args[0] as { emails: { to: string }[] }).emails.map(({ to }) => to), scheduledTime }));

  test("with the day's used up, none is sent; they wait for the next UTC day and go then by themselves", async () => {
    await goesWithEmailsLeft(0);
    const goneAt = Date.now();

    expect(sent).toEqual([]);
    expect(await sentToday(t)).toBe(OTHER_MAIL_PER_DAY);
    expect(await runsToCome()).toEqual([
      { name: getFunctionName(internal.leagues.deletionNotices.send), emails: [CO_COMMISSIONER, ANN, BOB], scheduledTime: startOfNextDay(goneAt) },
    ]);

    await everyJobRuns(t);
    expect(Date.now()).toBe(startOfNextDay(goneAt));
    expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER, ANN, BOB]);
    expect(await sentToday(t)).toBe(3);
    expect(await unemailedRows()).toEqual([]);
  });

  test("with one left, it goes today and the rest wait for tomorrow, logged", async () => {
    const logged = vi.spyOn(console, "log");
    await goesWithEmailsLeft(1);

    expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER]);
    expect((await runsToCome()).map(({ emails }) => emails)).toEqual([[ANN, BOB]]);
    expect(logged).toHaveBeenCalledWith(waitingLog(2));

    await everyJobRuns(t);
    expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER, ANN, BOB]);
  });

  describe("one waiting for tomorrow goes where the account is when it is sent (#4148)", () => {
    /** Ann and Bob have accounts, and the league goes for good with none of the day's emails left. */
    async function goesWithTheDayUsedUp() {
      await actingAs(t, ANN);
      await actingAs(t, BOB);
      await goesWithEmailsLeft(0);
    }

    test("S25.11: Ann deletes her account before it goes: she is emailed nothing, the rest still are", async () => {
      await goesWithTheDayUsedUp();
      await (await actingAs(t, ANN)).mutation(api.signIn.deleteAccount.deleteAccount, {});
      await everyJobRuns(t);
      expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER, BOB]);
    });

    test("S25.6: Ann moves to a new address before it goes: hers goes there, never to the old one", async () => {
      await goesWithTheDayUsedUp();
      await t.run((ctx) => moveEmail(ctx, ANN, ANNS_NEW_ADDRESS));
      await everyJobRuns(t);
      expect(sent.map((email) => email.to)).toEqual([CO_COMMISSIONER, ANNS_NEW_ADDRESS, BOB]);
    });
  });
});

const ANNS_NEW_ADDRESS = "ann.new@example.com";

describe("someone the email service refuses", () => {
  test("when the email service refuses it, is kept as not sent with what it said, and the failure logged", async () => {
    await deletes(t, COMMISSIONER, leagueId);
    fakeResend(500);
    const logged = silenceConsoleError();
    await goneForGood();

    const refused = "Resend refused the email (500): refused";
    expect((await unemailedRows()).map(({ email, reason, sendError }) => ({ email, reason, sendError }))).toEqual([
      { email: CO_COMMISSIONER, reason: "notSent", sendError: refused },
      { email: ANN, reason: "notSent", sendError: refused },
      { email: BOB, reason: "notSent", sendError: refused },
    ]);
    expect(logged).toHaveBeenCalledTimes(3);
    expect(logged).toHaveBeenCalledWith(notEmailedLog(ANN), new Error("Resend refused the email (500): refused"));
  });

  test("is kept for UNEMAILED_KEPT_MS, then the daily clean-up deletes it, a batch at a time (#897)", async () => {
    const keep = (age: number) =>
      t.run((ctx) => ctx.db.insert("unemailedDeletions", { leagueName: LEAGUE_NAME, by: COMMISSIONER, email: ANN, reason: "notSent", at: Date.now() - age }));
    for (let index = 0; index <= BATCH_SIZE; index++) await keep(UNEMAILED_KEPT_MS + 1 + index);
    await keep(UNEMAILED_KEPT_MS);

    await t.mutation(internal.admin.runLogs.prune, { feed: PRUNE_ORDER.at(-1) });
    await everyJobRuns(t);

    const left = await t.run((ctx) => ctx.db.query("unemailedDeletions").collect());
    expect(left.map(({ at }) => at)).toEqual([Date.now() - UNEMAILED_KEPT_MS]);
  });
});
