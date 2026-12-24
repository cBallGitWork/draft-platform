import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { startingName } from "../../../convex/mail/letterWords";
import { SITE_MARK } from "../../../convex/shared/siteMark";
import { ANN, BOB, COMMISSIONER, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// #3131 (Craig, 10 Dec 2026: "yes, old letters included", spec/25 S25.13): letters filed before
// #3129 baked each person's starting name in; the one-off swaps each for the mark Mail tells as the
// name they have now.

/** Each letter as one filed before #3129 held it: each person's starting name, never a mark, and no
 *  `people` kept with it. */
const asFiledBefore = (t: TestConvex) =>
  t.run(async (ctx) => {
    const mark = new RegExp(`${SITE_MARK}([^${SITE_MARK}]+)${SITE_MARK}`, "g");
    const unmarked = (text: string) => text.replace(mark, (_mark, email: string) => startingName(email));
    for (const row of await ctx.db.query("letters").collect()) {
      await ctx.db.patch("letters", row._id, { subject: unmarked(row.subject), body: unmarked(row.body), people: undefined });
    }
  });
const migrate = async (t: TestConvex) => {
  await t.mutation(internal.migrations.letterNameMarks.markOldLetterNames, {});
  await everyJobRuns(t);
};
const mailOf = async (t: TestConvex, email: string) => (await actingAs(t, email)).query(api.mail.mail.letters, {});
const changes = async (t: TestConvex, email: string, name: string) => (await actingAs(t, email)).mutation(api.signIn.displayName.change, { name });

test("S25.13 a letter filed before names showed live names him by his new name once the one-off runs", async () => {
  // Bob alone joins, so his is the single letter those days filed, not the day's one letter (S16.18).
  const { t } = await freshLeague({ managers: [BOB] });
  await asFiledBefore(t);
  await changes(t, BOB, "Bobby Moore");
  expect((await mailOf(t, COMMISSIONER)).map(({ subject }) => subject)).toContainEqual(expect.stringMatching(/^bob joined/));

  await migrate(t);

  const subjects = (await mailOf(t, COMMISSIONER)).map(({ subject }) => subject);
  expect(subjects).toContainEqual(expect.stringMatching(/^Bobby Moore joined/));
  expect(subjects).not.toContainEqual(expect.stringMatching(/^bob /));
});

test("S25.13 a name inside a sentence takes the new name, and the same word as ordinary prose stays a word", async () => {
  const WILL = "will@example.com";
  const prose = "Pick 1 will go first";
  const { t, leagueId } = await freshLeague({ managers: [WILL] });
  await t.run((ctx) => ctx.db.insert("letters", { to: WILL, leagueId, at: 1, subject: prose, body: "commish added will as the manager. It will open soon." }));
  await changes(t, WILL, "Will Grigg");
  await migrate(t);

  const letter = (await mailOf(t, WILL)).find(({ subject }) => subject === prose);
  expect(letter?.body).toMatch(/^\S+ added Will Grigg as the manager\. It will open soon\.$/);
});

test("S25.13 a letter filed keeping whom it names already marks them, so the one-off leaves it as filed", async () => {
  const WILL = "will@example.com";
  const { t, leagueId } = await freshLeague({ managers: [WILL] });
  const filed = { subject: "Team news", body: "commish added will as the manager." };
  await t.run((ctx) => ctx.db.insert("letters", { to: WILL, leagueId, at: 1, ...filed, people: [] }));
  await changes(t, WILL, "Will Grigg");
  await migrate(t);

  expect((await mailOf(t, WILL)).find(({ subject }) => subject === filed.subject)?.body).toBe(filed.body);
});

test("S25.13 a starting name two people share stays as it is, since it can't say whose it is", async () => {
  const OTHER_BOB = "bob@elsewhere.com";
  const { t } = await freshLeague({ managers: [BOB, OTHER_BOB] });
  await asFiledBefore(t);
  await changes(t, BOB, "Bobby Moore");
  await migrate(t);

  const subjects = (await mailOf(t, OTHER_BOB)).map(({ subject }) => subject);
  expect(subjects).toContainEqual(expect.stringMatching(/^bob joined/));
  expect(subjects).not.toContainEqual(expect.stringMatching(/Bobby Moore/));
});

test("S25.13 a letter a person wrote keeps their words, and running it again changes nothing", async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
  await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "bob owes a round", body: "Ask bob." });
  await asFiledBefore(t);
  await migrate(t);
  const once = await t.run((ctx) => ctx.db.query("letters").collect());
  await migrate(t);

  expect(await t.run((ctx) => ctx.db.query("letters").collect())).toEqual(once);
  await changes(t, BOB, "Bobby Moore");
  expect((await mailOf(t, ANN)).find(({ subject }) => subject === "bob owes a round")?.body).toBe("Ask bob.");
});
