import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { feedbackRefusals } from "../../../convex/feedback/feedback";
import type { Id } from "../../../convex/_generated/dataModel";
import { FEEDBACK_A_DAY, FEEDBACK_COPIED_A_PASS, FEEDBACK_MAX, FEEDBACK_PAGE_MAX, FEEDBACK_SHOWN } from "../../../convex/feedback/feedbackLimits";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import {
  ADMIN,
  COMMISSIONER,
  LEAGUE_NAME,
  TEAM_1,
  actingAs,
  freshLeague,
  type TestConvex,
  ANN,
  BOB,
} from "../../support/convex/leagues.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";
import { EMOJI, expectRefused } from "../../support/convex/test.harness";

// Feedback to the admin (#357; spec/12 The frame, spec/15 The admin): anyone signed in sends a
// message, stored with who sent it and when; the admin alone reads the list, newest first.

const SENT_AT = Date.parse("2026-10-24T20:00:00Z");

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
  vi.setSystemTime(SENT_AT);
});

const send = async (email: string, message: string) => (await actingAs(t, email)).mutation(api.feedback.feedback.send, { message });
const list = async (email: string) => (await actingAs(t, email)).query(api.feedback.feedback.list, {});
/** Stores messages numbered `first` to `last` from Ann straight into the table, a minute apart. */
const storeMessages = (first: number, last: number) =>
  t.run(async (ctx) => {
    for (let number = first; number <= last; number++) {
      await ctx.db.insert("feedback", { from: ANN, at: SENT_AT + number * MINUTE_MS, message: `Message ${number}` });
    }
  });
/** Every stored message, as [from, message]. */
const stored = () => t.run(async (ctx) => (await ctx.db.query("feedback").collect()).map((row) => [row.from, row.message]));

describe("sending", () => {
  test("#357 Done: a manager sends, and the admin sees it with who sent it and when", async () => {
    await send(ANN, "The table looks wrong.");
    const { entries, more } = await list(ADMIN);
    expect(entries.map(({ from, at, message, read }) => ({ from, at, message, read }))).toEqual([
      { from: ANN, at: SENT_AT, message: "The table looks wrong.", read: false },
    ]);
    expect(more).toBe(false);
  });

  test("what's sent is trimmed, and its lines kept", async () => {
    await send(ANN, "  First line.\nSecond line.\n\n ");
    expect(await stored()).toEqual([[ANN, "First line.\nSecond line."]]);
  });

  test("#357 Done: a blank message is refused, and nothing is stored", async () => {
    await expectRefused(send(ANN, ""), feedbackRefusals.blank);
    await expectRefused(send(ANN, " \n\t "), feedbackRefusals.blank);
    expect(await stored()).toEqual([]);
  });

  test(`up to ${FEEDBACK_MAX} characters is sent; one more is refused`, async () => {
    await send(ANN, "a".repeat(FEEDBACK_MAX));
    await expectRefused(send(ANN, "a".repeat(FEEDBACK_MAX + 1)), feedbackRefusals.tooLong);
    expect(await stored()).toHaveLength(1);
  });

  test("the limit counts characters, not UTF-16 units, so an emoji of two units is one", async () => {
    await send(ANN, EMOJI.repeat(FEEDBACK_MAX));
    expect(await stored()).toHaveLength(1);
  });

  test("someone signed out can't send", async () => {
    await expectRefused(t.mutation(api.feedback.feedback.send, { message: "Hello" }), refusals.signedOut);
  });

  test("a commissioner, and someone in no league, can send too: the link is on every signed-in frame", async () => {
    await send(COMMISSIONER, "From the commissioner.");
    await send(BOB, "From someone in no league.");
    expect(await stored()).toEqual([
      [COMMISSIONER, "From the commissioner."],
      [BOB, "From someone in no league."],
    ]);
  });
});

describe(`S15.7: at most ${FEEDBACK_A_DAY} a day from one person`, () => {
  const sendTimes = async (email: string, times: number) => {
    for (let number = 1; number <= times; number++) await send(email, `Message ${number}`);
  };

  test(`${FEEDBACK_A_DAY} are sent; one more is refused in plain words, and not stored`, async () => {
    await sendTimes(ANN, FEEDBACK_A_DAY);
    await expectRefused(send(ANN, "One too many."), feedbackRefusals.tooMany);
    expect(await stored()).toHaveLength(FEEDBACK_A_DAY);
  });

  test("the limit is each person's own", async () => {
    await sendTimes(ANN, FEEDBACK_A_DAY);
    await send(BOB, "Bob's first.");
    expect(await stored()).toHaveLength(FEEDBACK_A_DAY + 1);
  });

  test("a day after the first, its place is free again", async () => {
    await send(ANN, "First.");
    vi.advanceTimersByTime(HOUR_MS);
    await sendTimes(ANN, FEEDBACK_A_DAY - 1);
    vi.advanceTimersByTime(DAY_MS - HOUR_MS - 1);
    await expectRefused(send(ANN, "Still too soon."), feedbackRefusals.tooMany);
    vi.advanceTimersByTime(1);
    await send(ANN, "A day on.");
    await expectRefused(send(ANN, "Too many again."), feedbackRefusals.tooMany);
  });
});

describe("S15.7: the admin marks a message read or deletes it", () => {
  const onlyId = async () => (await list(ADMIN)).entries[0].feedbackId;
  const markRead = async (email: string, feedbackId: Id<"feedback">) =>
    (await actingAs(t, email)).mutation(api.feedback.feedback.markRead, { feedbackId });
  const remove = async (email: string, feedbackId: Id<"feedback">) =>
    (await actingAs(t, email)).mutation(api.feedback.feedback.remove, { feedbackId });

  test("marked read, the list says so, and marking again changes nothing", async () => {
    await send(ANN, "Read me.");
    const feedbackId = await onlyId();
    await markRead(ADMIN, feedbackId);
    expect((await list(ADMIN)).entries.map((entry) => entry.read)).toEqual([true]);
    const readAt = await t.run(async (ctx) => (await ctx.db.get("feedback", feedbackId))?.readAt);
    vi.advanceTimersByTime(MINUTE_MS);
    await markRead(ADMIN, feedbackId);
    expect(await t.run(async (ctx) => (await ctx.db.get("feedback", feedbackId))?.readAt)).toBe(readAt);
  });

  test("deleted, it leaves the list", async () => {
    await send(ANN, "Delete me.");
    await send(BOB, "Keep me.");
    const doomed = (await list(ADMIN)).entries.find((entry) => entry.message === "Delete me.")?.feedbackId;
    if (doomed === undefined) throw new Error("Ann's message wasn't listed");
    await remove(ADMIN, doomed);
    expect(await stored()).toEqual([[BOB, "Keep me."]]);
  });

  test("a message already deleted is refused, read or deleted again", async () => {
    await send(ANN, "Gone soon.");
    const feedbackId = await onlyId();
    await remove(ADMIN, feedbackId);
    await expectRefused(markRead(ADMIN, feedbackId), feedbackRefusals.gone);
    await expectRefused(remove(ADMIN, feedbackId), feedbackRefusals.gone);
  });

  test("no one but the admin can, and nothing changes", async () => {
    await send(ANN, "Mine.");
    const feedbackId = await onlyId();
    for (const email of [ANN, COMMISSIONER]) {
      await expectRefused(markRead(email, feedbackId), refusals.notAdmin);
      await expectRefused(remove(email, feedbackId), refusals.notAdmin);
    }
    expect((await list(ADMIN)).entries.map((entry) => entry.read)).toEqual([false]);
  });

  test("a deleted message frees its place in the sender's day", async () => {
    for (let number = 1; number <= FEEDBACK_A_DAY; number++) await send(ANN, `Message ${number}`);
    await remove(ADMIN, (await list(ADMIN)).entries[0].feedbackId);
    await send(ANN, "In its place.");
    expect(await stored()).toHaveLength(FEEDBACK_A_DAY);
  });
});

describe("the admin's list", () => {
  test("#357 Done: a non-admin can't read it", async () => {
    await send(ANN, "Private to the admin.");
    await expectRefused(list(ANN), refusals.notAdmin);
    await expectRefused(list(COMMISSIONER), refusals.notAdmin);
    await expectRefused(t.query(api.feedback.feedback.list, {}), refusals.signedOut);
  });

  test("newest first", async () => {
    await send(ANN, "First.");
    vi.advanceTimersByTime(MINUTE_MS);
    await send(BOB, "Second.");
    expect((await list(ADMIN)).entries.map((entry) => entry.message)).toEqual(["Second.", "First."]);
  });

  test(`past ${FEEDBACK_SHOWN}, it lists the newest and says more came, never a silent cut`, async () => {
    await storeMessages(0, FEEDBACK_SHOWN);
    const { entries, more } = await list(ADMIN);
    expect(entries).toHaveLength(FEEDBACK_SHOWN);
    expect(entries[0].message).toBe(`Message ${FEEDBACK_SHOWN}`);
    expect(entries.at(-1)?.message).toBe("Message 1");
    expect(more).toBe(true);
  });

  test(`at exactly ${FEEDBACK_SHOWN}, nothing more is said`, async () => {
    await storeMessages(1, FEEDBACK_SHOWN);
    expect((await list(ADMIN)).more).toBe(false);
  });
});

describe("S15.16: what a message carries", () => {
  const sendFrom = async (page: string, message: string) =>
    (await actingAs(t, ANN)).mutation(api.feedback.feedback.send, { message, page });

  test("the page it was sent from, and the time, with the text", async () => {
    await sendFrom("/table?view=form", "Blank column.");
    const rows = await t.run(async (ctx) => (await ctx.db.query("feedback").collect()).map(({ at, page, message }) => ({ at, page, message })));
    expect(rows).toEqual([{ at: SENT_AT, page: "/table?view=form", message: "Blank column." }]);
  });

  test("the admin's list says the page and the time, and no page for a message kept from before pages", async () => {
    await sendFrom("/table?view=form", "Blank column.");
    vi.advanceTimersByTime(MINUTE_MS);
    await send(BOB, "No page.");
    expect((await list(ADMIN)).entries.map(({ at, page }) => ({ at, page }))).toEqual([
      { at: SENT_AT + MINUTE_MS, page: null },
      { at: SENT_AT, page: "/table?view=form" },
    ]);
  });

  test(`a page address past ${FEEDBACK_PAGE_MAX} characters is cut to it`, async () => {
    await sendFrom(`/${"a".repeat(FEEDBACK_PAGE_MAX)}`, "Long.");
    expect(await t.run(async (ctx) => (await ctx.db.query("feedback").first())?.page)).toBe(`/${"a".repeat(FEEDBACK_PAGE_MAX - 1)}`);
  });

  test("S15.18 S25.6: an invite's token, a sign-in link's code and invite and a change-email link's token never reach the page kept", async () => {
    await sendFrom("/join/secret-token", "Invite.");
    await sendFrom("/sign-in?join=secret-token&code=123456&next=%2Ftable#top", "Sign-in.");
    await sendFrom("https://elsewhere.example/table", "Another site.");
    await sendFrom("/account?emailChange=secret-token", "Email change.");
    const pages = await t.run(async (ctx) => (await ctx.db.query("feedback").collect()).map(({ page }) => page ?? null));
    expect(pages).toEqual(["/join", "/sign-in?next=%2Ftable", null, "/account"]);
  });
});

describe("S15.17, S15.18: the lead's read and its copied mark", () => {
  const forLead = () => t.query(internal.feedback.feedback.forLead, {});
  const markCopied = (feedbackId: Id<"feedback">) => t.mutation(internal.feedback.feedback.markCopied, { feedbackId });
  const copiedAt = (feedbackId: Id<"feedback">) => t.run(async (ctx) => (await ctx.db.get("feedback", feedbackId))?.copiedAt);

  test("S15.18: a report names its sender by team and league, never by email", async () => {
    ({ t } = await freshLeague({ managers: [ANN] }));
    vi.setSystemTime(SENT_AT);
    await (await actingAs(t, ANN)).mutation(api.feedback.feedback.send, { message: "The table looks wrong.", page: "/table" });
    const { reports, more } = await forLead();
    expect(reports.map(({ at, page, message, teams, moreTeams }) => ({ at, page, message, teams, moreTeams }))).toEqual([
      { at: SENT_AT, page: "/table", message: "The table looks wrong.", teams: [{ team: TEAM_1, league: LEAGUE_NAME }], moreTeams: false },
    ]);
    expect(JSON.stringify(reports)).not.toContain(ANN);
    expect(more).toBe(false);
  });

  test("S15.18: someone with no team is named by nothing, and a message kept from before pages has none", async () => {
    await t.run((ctx) => ctx.db.insert("feedback", { from: BOB, at: SENT_AT, message: "Old." }));
    expect((await forLead()).reports.map(({ page, teams }) => ({ page, teams }))).toEqual([{ page: null, teams: [] }]);
  });

  test("S15.17: oldest first; one marked copied leaves the read, and marking again changes nothing", async () => {
    await storeMessages(1, 2);
    const [first, second] = (await forLead()).reports;
    expect([first.message, second.message]).toEqual(["Message 1", "Message 2"]);
    await markCopied(first.feedbackId);
    expect(await copiedAt(first.feedbackId)).toBe(SENT_AT);
    vi.advanceTimersByTime(MINUTE_MS);
    await markCopied(first.feedbackId);
    expect(await copiedAt(first.feedbackId)).toBe(SENT_AT);
    expect((await forLead()).reports.map((report) => report.message)).toEqual(["Message 2"]);
  });

  test("S15.17: copied, it stays on the admin's list", async () => {
    await send(ANN, "Still mine to read.");
    await markCopied((await forLead()).reports[0].feedbackId);
    expect((await list(ADMIN)).entries.map((entry) => entry.message)).toEqual(["Still mine to read."]);
  });

  test("S15.17: one the admin deleted before the lead marked it stays deleted", async () => {
    await send(ANN, "Gone soon.");
    const { feedbackId } = (await forLead()).reports[0];
    await (await actingAs(t, ADMIN)).mutation(api.feedback.feedback.remove, { feedbackId });
    await markCopied(feedbackId);
    expect(await stored()).toEqual([]);
  });

  test(`S15.17: past ${FEEDBACK_COPIED_A_PASS}, the read hands over the oldest and says more wait`, async () => {
    await storeMessages(1, FEEDBACK_COPIED_A_PASS + 1);
    const { reports, more } = await forLead();
    expect(reports).toHaveLength(FEEDBACK_COPIED_A_PASS);
    expect(reports[0].message).toBe("Message 1");
    expect(more).toBe(true);
  });
});
