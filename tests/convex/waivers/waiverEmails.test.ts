import { beforeEach, describe, expect, test, vi } from "vitest";
import { getFunctionName } from "convex/server";
import { api, internal } from "../../../convex/_generated/api";
import { anEmailLeftToday, OTHER_MAIL_PER_DAY, startOfNextDay } from "../../../convex/outbound/emailLimit";
import { HOUR_MS } from "../../../convex/shared/time";
import { moveEmail } from "../../../convex/signIn/emailMove";
import { waitingLog } from "../../../convex/waivers/waiverEmails";
import { ANN, actingAs, BOB, CAT, LEAGUE_NAME } from "../../support/convex/leagues.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { fakeResend, sentToday, setSentToday, SITE_URL, spendTodaysEmails } from "../../support/convex/signIn.harness";
import { elapse, everyJobRuns, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// The waiver results email (S11.1): one for each manager who had a bid at a run, saying what he won
// and lost, unless he has switched it off (S25.4). Bob is top of the order, so he takes Saka first.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
  await w.onWaivers([SAKA, PALMER]);
});

/** Makes the run, sending what it asks for: the emails that went, each its lines above the link. */
async function runAndSend(status = 200) {
  const sent = fakeResend(status);
  await w.runWaivers();
  // The run's own job, then each email's.
  await elapse(w.t, 0);
  await elapse(w.t, 0);
  return sent.map(({ to, subject, text }) => ({ to, subject, text }));
}

const aheadFor = (code: number) => `You missed out on ${nameOf(code)}. Another team was ahead of you in the bid order.`; // one-home-ok: pins the exact words a manager reads

test("S11.1: each manager who had a bid gets one email, saying what he won and lost; nobody else gets any", async () => {
  await w.claim(BOB, SAKA);
  await w.claim(ANN, SAKA);
  await w.claim(ANN, PALMER, ANNS_FIRST_DROP);
  const sent = await runAndSend();

  expect(sent).toHaveLength(2);
  expect(sent).toContainEqual({ to: BOB, subject: expect.stringContaining(`Your bids in ${LEAGUE_NAME}, `), text: `You signed ${nameOf(SAKA)}.\n\n${SITE_URL}` });
  expect(sent).toContainEqual({
    to: ANN,
    subject: expect.stringContaining(`Your bids in ${LEAGUE_NAME}, `),
    text: `${aheadFor(SAKA)}\nYou signed ${nameOf(PALMER)} and dropped ${nameOf(ANNS_FIRST_DROP)}.\n\n${SITE_URL}`,
  });
  expect(sent.map(({ to }) => to)).not.toContain(CAT);
});

test("S11.1: the same run asked for twice sends one email", async () => {
  await w.claim(BOB, SAKA);
  expect(await runAndSend()).toHaveLength(1);
  const sent = fakeResend();
  await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at: Date.now() });
  await elapse(w.t, 0);
  await elapse(w.t, 0);
  expect(sent).toEqual([]);
});

test("S11.1: a run with no bids, or only one still waiting for its player, sends none", async () => {
  await w.onWaivers([RICE], Date.now() + HOUR_MS);
  await w.claim(CAT, RICE);
  expect(await runAndSend()).toEqual([]);
});

test("S25.4: a manager who switched waiver results off gets none, and the rest still do", async () => {
  await w.claim(BOB, SAKA);
  await w.claim(CAT, PALMER);
  await (await actingAs(w.t, BOB)).mutation(api.signIn.emailSwitches.switchEmail, { kind: "waiverResults", on: false });
  expect((await runAndSend()).map(({ to }) => to)).toEqual([CAT]);
});

test("S11.2: with the day's emails gone none is sent today, and that is logged; the run and its letters stand", async () => {
  await w.claim(BOB, SAKA);
  await spendTodaysEmails(w.t);
  const logged = vi.spyOn(console, "log");
  expect(await runAndSend()).toEqual([]);

  expect(logged).toHaveBeenCalledWith(waitingLog(LEAGUE_NAME, 1));
  expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  expect((await w.lettersTo(BOB)).some(({ subject }) => subject.includes(nameOf(SAKA)))).toBe(true);
});

describe("S11.2: past the day's limit partway through a league's run", () => {
  /** Bob and Cat each have a bid, and the run finds one of the day's emails left for other mail. */
  async function runWithOneLeft() {
    await w.claim(BOB, SAKA);
    await w.claim(CAT, PALMER);
    await setSentToday(w.t, OTHER_MAIL_PER_DAY - 1);
    const ranAt = Date.now();
    return { ranAt, sent: await runAndSend() };
  }

  test("S11.2: one goes today and the other waits for the next UTC day, then goes by itself", async () => {
    const { ranAt, sent } = await runWithOneLeft();
    expect(sent).toHaveLength(1);
    const [first] = sent.map(({ to }) => to);
    const other = first === BOB ? CAT : BOB;
    expect(await sentToday(w.t)).toBe(OTHER_MAIL_PER_DAY);
    expect((await pendingJobs(w.t)).map(({ name, args, scheduledTime }) => ({ name, managers: (args[0] as { managers: { to: string }[] }).managers.map(({ to }) => to), scheduledTime }))).toEqual([
      { name: getFunctionName(internal.waivers.waiverEmails.emailResults), managers: [other], scheduledTime: startOfNextDay(ranAt) },
    ]);

    const tomorrow = fakeResend();
    await everyJobRuns(w.t);
    expect(Date.now()).toBe(startOfNextDay(ranAt));
    expect(tomorrow.map(({ to }) => to)).toEqual([other]);
    expect(tomorrow[0]?.text).toContain(other === BOB ? `You signed ${nameOf(SAKA)}.` : `You signed ${nameOf(PALMER)}.`);
  });

  test("S11.2: none is sent twice: the next day sends only those waiting", async () => {
    const { sent } = await runWithOneLeft();
    const later = fakeResend();
    await everyJobRuns(w.t);
    expect([...sent, ...later].map(({ to }) => to).sort()).toEqual([BOB, CAT].sort());
  });

  test("S11.2: sign-in links keep their share: the one waiting leaves today's kept emails for them", async () => {
    await runWithOneLeft();
    expect(await sentToday(w.t)).toBe(OTHER_MAIL_PER_DAY);
    expect(await w.t.run((ctx) => anEmailLeftToday(ctx, "signInLink"))).toBe(true);
  });
});

describe("S11.2: one waiting for tomorrow goes where his account is when it is sent (#4148)", () => {
  /** Bob and Cat each have a bid, and the run finds the day's emails gone, so both wait. */
  async function runWithTheDayUsedUp() {
    await w.claim(BOB, SAKA);
    await w.claim(CAT, PALMER);
    await spendTodaysEmails(w.t);
    expect(await runAndSend()).toEqual([]);
  }

  test("S25.11: Bob deletes his account before it goes: he is emailed nothing, Cat still is", async () => {
    await runWithTheDayUsedUp();
    await (await actingAs(w.t, BOB)).mutation(api.signIn.deleteAccount.deleteAccount, {});
    const tomorrow = fakeResend();
    await everyJobRuns(w.t);
    expect(tomorrow.map(({ to }) => to)).toEqual([CAT]);
  });

  test("S25.6: Bob moves to a new address before it goes: his goes there, never to the old one", async () => {
    await runWithTheDayUsedUp();
    await w.t.run((ctx) => moveEmail(ctx, BOB, BOBS_NEW_ADDRESS));
    const tomorrow = fakeResend();
    await everyJobRuns(w.t);
    expect(tomorrow.map(({ to }) => to).sort()).toEqual([BOBS_NEW_ADDRESS, CAT].sort());
    expect(tomorrow.find(({ to }) => to === BOBS_NEW_ADDRESS)?.text).toContain(`You signed ${nameOf(SAKA)}.`);
  });
});

const BOBS_NEW_ADDRESS = "bob.new@example.com";

test("S11.1: one the email provider refuses is logged and not sent again; the run stands", async () => {
  await w.claim(BOB, SAKA);
  const logged = silenceConsoleError();
  await runAndSend(500);

  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`The email telling ${BOB} how their bids went in ${LEAGUE_NAME} wasn't sent`), expect.any(Error));
  expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
});
