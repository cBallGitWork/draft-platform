import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { startingName } from "../../../convex/mail/letterWords";
import { ANN, BOB, COMMISSIONER, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// #3131 (Craig, 10 Dec 2026: "yes, old letters included", spec/25 S25.13): letters filed before
// #3129 baked each person's starting name in; the one-off swaps each for the mark Mail tells as the
// name they have now.

/** Each letter as one filed before #3129 held it: each person's starting name, never a mark. */
const asFiledBefore = (t: TestConvex) =>
  t.run(async (ctx) => {
    const unmarked = (text: string) => text.replace(/\{person:([^{}]+)\}/g, (_mark, email: string) => startingName(email));
    for (const row of await ctx.db.query("letters").collect()) {
      await ctx.db.patch("letters", row._id, { subject: unmarked(row.subject), body: unmarked(row.body) });
    }
  });
const migrate = async (t: TestConvex) => {
  await t.mutation(internal.migrations.letterNameMarks.markOldLetterNames, {});
  await everyJobRuns(t);
};
const mailOf = async (t: TestConvex, email: string) => (await actingAs(t, email)).query(api.mail.mail.letters, {});
const changes = async (t: TestConvex, email: string, name: string) => (await actingAs(t, email)).mutation(api.signIn.displayName.change, { name });

test("S25.13 a letter filed before names showed live names him by his new name once the one-off runs", async () => {
  const { t } = await freshLeague({ managers: [ANN, BOB] });
  await asFiledBefore(t);
  await changes(t, BOB, "Bobby Moore");
  expect((await mailOf(t, ANN)).map(({ subject }) => subject)).toContainEqual(expect.stringMatching(/^bob joined/));

  await migrate(t);

  const subjects = (await mailOf(t, ANN)).map(({ subject }) => subject);
  expect(subjects).toContainEqual(expect.stringMatching(/^Bobby Moore joined/));
  expect(subjects).not.toContainEqual(expect.stringMatching(/^bob /));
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
