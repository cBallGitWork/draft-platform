import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { emailChangeRefusals } from "../../../convex/signIn/emailChangeWords";
import { EMAIL_CHANGE_PARAM } from "../../../convex/signIn/nextPath";
import { ASKS_PER_HOUR } from "../../../convex/signIn/signInLinks";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { actingAs, addManagers, adminCreatesLeague, managersOf, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { LISTED, SITE_URL, fakeResend, sentToday, signInDeployment, spendTodaysEmails, type SentEmail } from "../../support/convex/signIn.harness";
import { elapse, everyRow, expectRefused, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

// Asking to change your email from the Account page (spec/25 S25.5, S25.6; Craig's answers of
// 10 Dec 2026 on #3039).

const OLD = LISTED;
const NEW = "manager.new@example.com";
const OTHER = "manager.other@example.com";

let t: TestConvex;
let sent: SentEmail[];
beforeEach(async () => {
  t = await signInDeployment();
  sent = fakeResend();
  await actingAs(t, OLD);
});

const asks = async (email: string) => (await actingAs(t, OLD)).action(api.signIn.emailChange.ask, { email });
const tokenIn = (email: SentEmail) => new URL(email.text.split("\n").find((line) => line.startsWith(SITE_URL))!).searchParams.get(EMAIL_CHANGE_PARAM);
const asksKept = () => t.run((ctx) => ctx.db.query("emailChanges").collect());
const userEmails = () => t.run(async (ctx) => (await ctx.db.query("users").collect()).map((user) => user.email));

describe("S25.6: a link goes to the new address, and nothing changes yet", () => {
  test("S25.5 S25.6 the ask sends one link to the new address and changes nothing on his account", async () => {
    await asks("  Manager.New@Example.com ");
    expect(sent.map((email) => email.to)).toEqual([NEW]);
    const [kept] = await asksKept();
    expect(kept).toMatchObject({ from: OLD, to: NEW, expiresAt: Date.now() + HOUR_MS });
    expect(tokenIn(sent[0]!)).toBe(kept!.token);
    expect(await userEmails()).toEqual([OLD]);
    expect(await sentToday(t)).toBe(1);
  });

  test("S25.6 an address that already has an account is refused when typed, and no link is sent", async () => {
    await actingAs(t, OTHER);
    const before = await everyRow(t);
    await expectRefused(asks(OTHER), "That address already has an account here."); // one-home-ok: pins Craig's exact line
    expect(sent).toEqual([]);
    expect(await everyRow(t)).toEqual(before);
  });

  test("S25.5 his own address and one that isn't an address are refused", async () => {
    await expectRefused(asks(OLD.toUpperCase()), emailChangeRefusals.yours);
    await expectRefused(asks("nope"), refusals.notEmail("nope"));
    expect(sent).toEqual([]);
  });

  test("S25.6 a second ask cancels the first link: only the newest works", async () => {
    await asks(NEW);
    await asks(OTHER);
    const kept = await asksKept();
    expect(kept.map(({ to, token }) => ({ to, live: token !== undefined }))).toEqual([
      { to: NEW, live: false },
      { to: OTHER, live: true },
    ]);
    expect(tokenIn(sent[1]!)).toBe(kept[1]!.token);
  });

  test(`S25.6 S02.5 a fourth ask in the hour is refused; past the hour he can ask again`, async () => {
    for (let ask = 0; ask < ASKS_PER_HOUR; ask += 1) await asks(NEW);
    await expectRefused(asks(NEW), emailChangeRefusals.tooMany);
    expect(sent).toHaveLength(ASKS_PER_HOUR);
    await elapse(t, HOUR_MS + MINUTE_MS);
    expect(await asksKept()).toEqual([]);
    await asks(NEW);
    expect(sent).toHaveLength(ASKS_PER_HOUR + 1);
  });

  test("S25.6 S02.5 none goes past the day's email limit", async () => {
    await spendTodaysEmails(t);
    await expectRefused(asks(NEW), emailChangeRefusals.paused);
    expect(sent).toEqual([]);
  });

  test("S25.6 a link that didn't send says so", async () => {
    silenceConsoleError();
    sent = fakeResend(500);
    await expectRefused(asks(NEW), emailChangeRefusals.notSent);
  });

  test("S25.6 an address running another team in his league is refused when typed: one manager runs one team (spec/15)", async () => {
    const leagueId = await adminCreatesLeague(t);
    await addManagers(t, leagueId, [OLD, NEW]);
    sent = fakeResend();
    const before = await everyRow(t);
    await expectRefused(asks(NEW), emailChangeRefusals.runsATeam);
    expect(sent).toEqual([]);
    expect(await everyRow(t)).toEqual(before);
    expect(await managersOf(t, leagueId)).toEqual([
      { name: TEAM_1, managerEmail: OLD },
      { name: TEAM_2, managerEmail: NEW },
    ]);
  });
});
