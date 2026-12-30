import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { emailChangedNote, emailChangeRefusals } from "../../../convex/signIn/emailChangeWords";
import { EMAIL_CHANGE_PARAM } from "../../../convex/signIn/nextPath";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { TEAM_1, TEAM_2, accountOf, actingAs, addManager, adminCreatesLeague, leagueRow, managersOf } from "../../support/convex/leagues.harness";
import { LISTED, SITE_URL, ask, fakeResend, linkCode, openLink, signInDeployment, spendTodaysEmails, type SentEmail } from "../../support/convex/signIn.harness";
import { elapse, everyJobRuns, everyRow, expectRefused, type TestConvex } from "../../support/convex/test.harness";

// Opening the change-email link (spec/25 S25.6, S25.7; #3372): he moves to the new address, which
// takes the old one's place on the allowed list, and the old address gets a note. Only the newest,
// unused link under an hour old works (Craig, 10 Dec 2026, on #3039).

const OLD = LISTED;
const NEW = "manager.new@example.com";
const OTHER = "manager.other@example.com";

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
});

/** Signs in at `email` with a sign-in link, as the browser does: its tokens, or null when no link came. */
async function signsIn(email: string) {
  const sent = fakeResend();
  await ask(t, email);
  return sent.length === 0 ? null : openLink(t, linkCode(sent[0]!));
}

/** OLD, signed in, asks to move to `email`: the token in the link the new address got. */
async function linkTo(email: string): Promise<string> {
  const sent = fakeResend();
  await (await actingAs(t, OLD)).action(api.signIn.emailChange.ask, { email });
  const line = sent[0]!.text.split("\n").find((text) => text.startsWith(SITE_URL))!;
  return new URL(line).searchParams.get(EMAIL_CHANGE_PARAM)!;
}

const listed = () => t.run(async (ctx) => (await ctx.db.query("allowedEmails").collect()).map(({ email }) => email));

describe("S25.6 S25.7: opening the link moves him to the new address", () => {
  test("S25.6 S25.7 before the link he signs in at the old address; after, only the new one, which is on the allowed list", async () => {
    expect(await signsIn(OLD)).not.toBeNull();
    const old = await actingAs(t, OLD);
    const token = await linkTo(NEW);
    expect(await signsIn(OLD)).not.toBeNull();
    expect(await signsIn(NEW)).toBeNull();

    expect(await old.mutation(api.signIn.emailChange.confirm, { token })).toBe(NEW);
    await everyJobRuns(t);

    expect(await signsIn(OLD)).toBeNull();
    expect(await signsIn(NEW)).not.toBeNull();
    expect(await listed()).toEqual([NEW]);
  });

  test("S25.6 the old address gets a note that the email changed", async () => {
    const old = await actingAs(t, OLD);
    const token = await linkTo(NEW);
    const sent: SentEmail[] = fakeResend();

    await old.mutation(api.signIn.emailChange.confirm, { token });
    await everyJobRuns(t);

    expect(sent.map(({ to, text }) => ({ to, text }))).toEqual([{ to: OLD, text: emailChangedNote(Date.now()).text }]);
  });

  test("S25.6 S02.5 past the day's email limit the note waits for tomorrow", async () => {
    const old = await actingAs(t, OLD);
    const token = await linkTo(NEW);
    await spendTodaysEmails(t);
    const sent: SentEmail[] = fakeResend();

    await old.mutation(api.signIn.emailChange.confirm, { token });
    await elapse(t, 0);
    expect(sent).toEqual([]);
    await elapse(t, DAY_MS);
    expect(sent.map(({ to }) => to)).toEqual([OLD]);
  });
});

describe("S25.6: a link that isn't the newest, unused and under an hour old changes nothing", () => {
  test("S25.6 an earlier link, replaced by a second ask, changes nothing", async () => {
    const old = await actingAs(t, OLD);
    const first = await linkTo(NEW);
    await linkTo(OTHER);
    const before = await everyRow(t);

    await expectRefused(old.mutation(api.signIn.emailChange.confirm, { token: first }), emailChangeRefusals.linkEnded);
    expect(await everyRow(t)).toEqual(before);
  });

  test("S25.6 a used link changes nothing the second time", async () => {
    const old = await actingAs(t, OLD);
    const token = await linkTo(NEW);
    await old.mutation(api.signIn.emailChange.confirm, { token });
    await everyJobRuns(t);
    const before = await everyRow(t);

    await expectRefused(old.mutation(api.signIn.emailChange.confirm, { token }), emailChangeRefusals.linkEnded);
    expect(await everyRow(t)).toEqual(before);
  });

  test("S25.6 S02.2 a link past its hour changes nothing", async () => {
    const old = await actingAs(t, OLD);
    const token = await linkTo(NEW);
    await elapse(t, HOUR_MS + MINUTE_MS);

    await expectRefused(old.mutation(api.signIn.emailChange.confirm, { token }), emailChangeRefusals.linkEnded);
    expect(await listed()).toEqual([OLD]);
  });

  test("S25.6 a link opened by someone else signed in changes nothing", async () => {
    const token = await linkTo(NEW);
    const before = await everyRow(t);

    await expectRefused((await actingAs(t, OTHER)).mutation(api.signIn.emailChange.confirm, { token }), emailChangeRefusals.notYours);
    expect((await everyRow(t)).emailChanges).toEqual(before.emailChanges);
    expect(await listed()).toEqual([OLD]);
  });

  test("S25.6 a new address that got an account after the ask is refused", async () => {
    const old = await actingAs(t, OLD);
    const token = await linkTo(NEW);
    await actingAs(t, NEW);

    await expectRefused(old.mutation(api.signIn.emailChange.confirm, { token }), emailChangeRefusals.taken);
    expect(await listed()).toEqual([OLD]);
  });

  test("S25.6 a new address given another team in his league after the ask is refused: one manager runs one team (spec/15)", async () => {
    const old = await actingAs(t, OLD);
    fakeResend();
    const leagueId = await adminCreatesLeague(t);
    await addManager(t, leagueId, OLD);
    const token = await linkTo(NEW);
    await addManager(t, leagueId, NEW);

    await expectRefused(old.mutation(api.signIn.emailChange.confirm, { token }), emailChangeRefusals.runsATeam);
    await everyJobRuns(t);
    expect(await managersOf(t, leagueId)).toEqual([
      { name: TEAM_1, managerEmail: OLD },
      { name: TEAM_2, managerEmail: NEW },
    ]);
    expect(await accountOf(t, OLD)).toMatchObject({ email: OLD });
  });

  test("S13.18 a co-commissioner who moves to the commissioner's address ends up commissioner only", async () => {
    const old = await actingAs(t, OLD);
    fakeResend();
    const leagueId = await adminCreatesLeague(t);
    // A commissioner at an address that has never signed in, as typed on the Settings screen.
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { commissionerEmail: NEW, coCommissionerEmail: OLD }));
    const token = await linkTo(NEW);

    await old.mutation(api.signIn.emailChange.confirm, { token });
    await everyJobRuns(t);
    const league = await leagueRow(t, leagueId);
    expect(league?.commissionerEmail).toBe(NEW);
    expect(league).not.toHaveProperty("coCommissionerEmail");
  });
});
