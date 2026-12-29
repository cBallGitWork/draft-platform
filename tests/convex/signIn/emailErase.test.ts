import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import schema from "../../../convex/schema";
import { ONLY_HIS, erasedRow } from "../../../convex/signIn/emailErase";
import { joiningRefusals } from "../../../convex/joining/joining";
import { caretakerName } from "../../../convex/mail/letterWords";
import { ERASED_EMAIL, personMark } from "../../../convex/shared/siteMark";
import { DAY_MS } from "../../../convex/shared/time";
import { asCommissioner, askToJoin, invite, invitesPage, makeLink } from "../../support/convex/joining.harness";
import { ANN, BOB, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { everyJobRuns, expectRefused } from "../../support/convex/test.harness";

// Erasing a deleted account's email (spec/25 S25.11): every saved row that held it holds
// `ERASED_EMAIL`, a row that was only his is deleted, and letters that named him read "Caretaker".

describe("a row with his email erased", () => {
  test("S25.11 every place in a row holding him holds the one erased marker, and the rest stay", () => {
    const offer = { by: ANN, review: { acceptedBy: BOB, reviewer: { by: BOB, against: [ANN, BOB] } } };
    expect(erasedRow("tradeOffers", offer, ANN)).toEqual({
      by: ERASED_EMAIL,
      review: { acceptedBy: BOB, reviewer: { by: BOB, against: [ERASED_EMAIL, BOB] } },
    });
  });

  test("S25.11 a vote that asked him, for a trade or to be commissioner, holds the marker in his place", () => {
    const offer = { by: BOB, review: { reviewer: { kind: "vote", against: [], asked: [ANN, BOB] } } };
    expect(erasedRow("tradeOffers", offer, ANN)).toEqual({ by: BOB, review: { reviewer: { kind: "vote", against: [], asked: [ERASED_EMAIL, BOB] } } });
    const ask = { email: BOB, vote: { for: [BOB], against: [], asked: [ANN] } };
    expect(erasedRow("commissionerAsks", ask, ANN)).toEqual({ email: BOB, vote: { for: [BOB], against: [], asked: [ERASED_EMAIL] } });
  });

  test("S25.11 a letter to someone else that named him names the marker, and his own copy is deleted", () => {
    const letter = { to: BOB, from: ANN, people: [ANN], subject: `${personMark(ANN)} offered a trade`, body: `{person:${ANN}} wants a word` };
    expect(erasedRow("letters", letter, ANN)).toEqual({
      to: BOB,
      from: ERASED_EMAIL,
      people: [ERASED_EMAIL],
      subject: `${personMark(ERASED_EMAIL)} offered a trade`,
      body: `{person:${ERASED_EMAIL}} wants a word`,
    });
    expect(erasedRow("letters", { ...letter, to: ANN }, ANN)).toBe("delete");
  });

  test("S25.11 his name, zone, switches, last league and dismissed banners are deleted, someone else's stay", () => {
    for (const [table, field] of Object.entries(ONLY_HIS)) {
      const row = { subject: "", body: "" };
      expect(erasedRow(table as keyof typeof ONLY_HIS, { ...row, [field]: ANN }, ANN)).toBe("delete");
      expect(erasedRow(table as keyof typeof ONLY_HIS, { ...row, [field]: BOB }, ANN)).toEqual({ ...row, [field]: BOB });
    }
  });

  test("S25.11 an ended invite or a decided join request is erased too, not only a waiting one", () => {
    expect(erasedRow("invites", { email: ANN, invitedBy: BOB, expiresAt: Date.now() - DAY_MS }, ANN)).toMatchObject({ email: ERASED_EMAIL });
    expect(erasedRow("joinRequests", { email: ANN, decision: "refused" }, ANN)).toMatchObject({ email: ERASED_EMAIL });
  });

  test("S25.11 only an invite to him that hasn't ended is cancelled: one he sent, or already ended, keeps how it stands", () => {
    const expiresAt = Date.now() - DAY_MS;
    expect(erasedRow("invites", { email: ANN, invitedBy: BOB, expiresAt }, ANN)).toMatchObject({ cancelledAt: expect.any(Number) });
    expect(erasedRow("invites", { email: BOB, invitedBy: ANN, expiresAt }, ANN)).toEqual({ email: BOB, invitedBy: ERASED_EMAIL, expiresAt });
    const joined = { teamId: "team", teamName: "Rovers XI" };
    expect(erasedRow("invites", { email: ANN, invitedBy: BOB, expiresAt, joined }, ANN)).toEqual({ email: ERASED_EMAIL, invitedBy: BOB, expiresAt, joined });
  });
});

test("S25.11 after a delete, no saved row holds his email", async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
  await t.run(async (ctx) => {
    await ctx.db.insert("displayNames", { email: ANN, name: "Ann" });
    await ctx.db.insert("timeZones", { email: ANN, zone: "Europe/London" });
    await ctx.db.insert("emailsOff", { email: ANN, kind: "onTheClock" });
    await ctx.db.insert("lastLeagues", { email: ANN, leagueId });
    await ctx.db.insert("signInAsks", { email: ANN, askedAt: Date.now(), listed: true });
    await ctx.db.insert("emailChanges", { from: ANN, to: "ann.new@example.com", askedAt: Date.now(), token: "t", expiresAt: Date.now() + DAY_MS });
    await ctx.db.insert("letters", { to: ANN, leagueId, at: Date.now(), subject: "Ann's own copy", body: "Hello" });
    await ctx.db.insert("letters", { to: BOB, leagueId, at: Date.now(), from: ANN, people: [ANN], subject: `${personMark(ANN)} wrote`, body: "Hello" });
    await ctx.db.insert("feedback", { from: ANN, at: Date.now(), message: "Lovely" });
  });

  await (await actingAs(t, ANN)).mutation(api.signIn.deleteAccount.deleteAccount, {});
  await everyJobRuns(t);

  const holdingHim = await t.run(async (ctx) => {
    const found: string[] = [];
    for (const table of Object.keys(schema.tables)) {
      for (const row of await ctx.db.query(table as never).collect()) if (JSON.stringify(row).includes(ANN)) found.push(table);
    }
    return found;
  });
  expect(holdingHim).toEqual([]);
  const bobsLetters = await t.run((ctx) => ctx.db.query("letters").collect());
  expect(bobsLetters.filter((letter) => letter.from === ERASED_EMAIL)).toHaveLength(1);
});

test("S25.11 a letter filed before the delete that named him reads Caretaker after it, sender and subject alike", async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
  await t.run((ctx) => ctx.db.insert("letters", { to: BOB, leagueId, at: Date.now(), from: ANN, people: [ANN], subject: `${personMark(ANN)} wrote`, body: "Hello" }));

  await (await actingAs(t, ANN)).mutation(api.signIn.deleteAccount.deleteAccount, {});
  await everyJobRuns(t);

  const letters = await (await actingAs(t, BOB)).query(api.mail.mail.letters, {});
  const his = letters.find((letter) => letter.subject.endsWith(" wrote"));
  expect(his?.subject).toBe(`${caretakerName} wrote`);
  expect(JSON.stringify(his)).toContain(caretakerName);
  expect(JSON.stringify(his)).not.toContain(ERASED_EMAIL);
});

describe("S25.11 a league he had only been invited to, or asked to join, after the delete", () => {
  const deleteHisAccount = async (t: TestConvex) => {
    await (await actingAs(t, ANN)).mutation(api.signIn.deleteAccount.deleteAccount, {});
    await everyJobRuns(t);
  };

  test("his invite is gone from the commissioner's page, and can't be resent to nobody", async () => {
    const { t, leagueId } = await freshLeague();
    const inviteId = await invite(t, leagueId, ANN);
    await deleteHisAccount(t);

    expect((await invitesPage(t, leagueId))?.invites).toEqual([]);
    await expectRefused((await asCommissioner(t)).mutation(api.joining.invites.resend, { inviteId }), joiningRefusals.inviteEnded);
  });

  test("his join request no longer waits for the commissioner", async () => {
    const { t, leagueId } = await freshLeague();
    await askToJoin(t, leagueId, await makeLink(t, leagueId), ANN);
    await deleteHisAccount(t);

    expect((await invitesPage(t, leagueId))?.requests).toEqual([]);
  });
});
