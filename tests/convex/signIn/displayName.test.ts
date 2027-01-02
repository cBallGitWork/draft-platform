import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { personMark } from "../../../convex/shared/siteMark";
import { displayNameRowOf, nameOf } from "../../../convex/shared/displayNames";
import { displayNameRefusals } from "../../../convex/signIn/displayNameWords";
import { moveEmail } from "../../../convex/signIn/emailMove";
import { ADMIN, ANN, BOB, COMMISSIONER, TEAM_1, accountOf, actingAs,addManager, adminCreatesLeague, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, SAKA, insertClubs, insertPlayerRows } from "../../support/convex/footballRows.harness";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { everyJobRuns, expectRefused } from "../../support/convex/test.harness";

// A manager's one display name across his leagues (spec/25 S25.2, S25.3).

const nameHeld = (t: TestConvex, email: string) => t.run((ctx) => nameOf(ctx, email));
const changes = async (t: TestConvex, email: string, name: string) => (await actingAs(t, email)).mutation(api.signIn.displayName.change, { name });

describe("S25.2: one display name across all his leagues", () => {
  test("it starts as his email before the @, and a change shows in every league at once", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    expect((await accountOf(t, ANN)).displayName).toBe("ann");
    await changes(t, ANN, "  Annie  Lennox ");
    expect((await accountOf(t, ANN)).displayName).toBe("Annie Lennox");
  });
});

describe("S25.15: his name is stored when he joins", () => {
  const stored = (t: TestConvex, email: string) => t.run(async (ctx) => (await displayNameRowOf(ctx, email))?.name ?? null);

  test("a manager joining, and the commissioner a league is made with, each have the part of their email before the @ stored", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    expect(await stored(t, ANN)).toBe("ann");
    expect(await stored(t, COMMISSIONER)).toBe("commish");
  });

  test("the name he joined with stays his when his email changes", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    await actingAs(t, ANN);
    await t.run((ctx) => moveEmail(ctx, ANN, "a.smith@example.com"));
    await everyJobRuns(t);
    expect(await nameHeld(t, "a.smith@example.com")).toBe("ann");
  });

  test("joining another league keeps the name he chose", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    await changes(t, ANN, "Annie");
    await addManager(t, await adminCreatesLeague(t, 4, "Sunday League"), ANN);
    expect(await stored(t, ANN)).toBe("Annie");
  });

  test("one longer than 30 characters is stored cut to 30 (S25.3)", async () => {
    const { t } = await freshLeague({ managers: [`${"b".repeat(40)}@example.com`] });
    expect(await stored(t, `${"b".repeat(40)}@example.com`)).toBe("b".repeat(30));
  });

  test("a manager who joined before names were stored is still read by his email, with no row written", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    await t.run(async (ctx) => ctx.db.delete("displayNames", (await displayNameRowOf(ctx, ANN))!._id));
    expect((await accountOf(t, ANN)).displayName).toBe("ann");
    expect(await stored(t, ANN)).toBeNull();
  });
});

describe("S25.3: 1 to 30 characters, an emoji one, unique in each of his leagues", () => {
  test("30 characters with an emoji among them are kept; 31 and blank are refused", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    const thirty = `${"a".repeat(28)}🏴󠁧󠁢󠁥󠁮󠁧󠁿⚽`;
    await changes(t, ANN, thirty);
    expect(await nameHeld(t, ANN)).toBe(thirty);
    await expectRefused(changes(t, ANN, "a".repeat(31)), displayNameRefusals.tooLong);
    await expectRefused(changes(t, ANN, "   "), displayNameRefusals.blank);
    expect(await nameHeld(t, ANN)).toBe(thirty);
  });

  test("S25.16: a rename is refused when anyone in any of his leagues has the name, whatever its case, and no number is added", async () => {
    const { t } = await freshLeague({ managers: [ANN] });
    const other = await adminCreatesLeague(t, 4, "Sunday League");
    await addManager(t, other, ANN);
    await addManager(t, other, BOB);
    await expectRefused(changes(t, ANN, "BOB"), "Someone in your league is already called BOB"); // one-home-ok: pins Craig's exact line (S25.16)
    await expectRefused(changes(t, ANN, "commish"), displayNameRefusals.taken("commish"));
    expect(await nameHeld(t, ANN)).toBe("ann");
    await changes(t, ANN, "Ann");
    expect(await nameHeld(t, ANN)).toBe("Ann");
  });

  test('a joiner whose name clashes gets a number added: "craig2"', async () => {
    const { t, leagueId } = await freshLeague({ managers: ["craig@one.example"] });
    await addManager(t, leagueId, "craig@two.example");
    expect(await nameHeld(t, "craig@one.example")).toBe("craig");
    expect(await nameHeld(t, "craig@two.example")).toBe("craig2");
    await addManager(t, leagueId, "craig@three.example");
    expect(await nameHeld(t, "craig@three.example")).toBe("craig3");
  });

  test("a new commissioner or co-commissioner whose name clashes gets a number too", async () => {
    const { t, leagueId } = await freshLeague({ managers: ["craig@one.example"] });
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: "craig@two.example" });
    expect(await nameHeld(t, "craig@two.example")).toBe("craig2");
    await commissioner.mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: "craig@three.example" });
    expect(await nameHeld(t, "craig@three.example")).toBe("craig3");
    expect(await nameHeld(t, "craig@one.example")).toBe("craig");
  });

  test("a new co-commissioner keeps a name only the one he replaces had", async () => {
    const { t, leagueId } = await freshLeague();
    const commissioner = await actingAs(t, COMMISSIONER);
    for (const email of ["craig@one.example", "craig@two.example"]) await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email });
    expect(await nameHeld(t, "craig@two.example")).toBe("craig");
  });

  test("S25.3 S25.16 S01.1: a set-up manager with no team counts when names are compared, both ways", async () => {
    const { t } = await freshLeague();
    const leagueId = await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.create, { name: "Sunday League", maxTeams: 4, commissionerEmail: "craig@home.example", noCommissioner: true });
    await addManager(t, leagueId, "craig@work.example");
    expect(await nameHeld(t, "craig@home.example")).toBe("craig");
    expect(await nameHeld(t, "craig@work.example")).toBe("craig2");
    await expectRefused(changes(t, "craig@work.example", "craig"), displayNameRefusals.taken("craig"));
    await expectRefused(changes(t, "craig@home.example", "craig2"), displayNameRefusals.taken("craig2"));
  });

  test("S25.3 S25.14 S01.11: a set-up manager with no team who hands it on frees his name for the one he hands to", async () => {
    const { t } = await freshLeague();
    const leagueId = await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.create, { name: "Sunday League", maxTeams: 4, commissionerEmail: "craig@home.example", noCommissioner: true });
    await (await actingAs(t, "craig@home.example")).mutation(api.leagues.leagues.handOnSetUp, { leagueId, email: "craig@work.example" });
    expect(await nameHeld(t, "craig@work.example")).toBe("craig");
  });

  test("S25.3 S01.11: a set-up manager who also runs a team stays in the league when he hands it on, so the one he hands to gets a number", async () => {
    const { t } = await freshLeague();
    const leagueId = await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.create, { name: "Sunday League", maxTeams: 4, commissionerEmail: "craig@home.example", noCommissioner: true });
    await addManager(t, leagueId, "craig@home.example");
    await (await actingAs(t, "craig@home.example")).mutation(api.leagues.leagues.handOnSetUp, { leagueId, email: "craig@work.example" });
    expect(await nameHeld(t, "craig@work.example")).toBe("craig2");
  });

  test("S25.3 S25.16: a league being deleted still counts when names are compared, until it is gone for good (#4797)", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
    await deletes(t, COMMISSIONER, leagueId);
    await expectRefused(changes(t, ANN, "bob"), displayNameRefusals.taken("bob"));
    await undoes(t, COMMISSIONER, leagueId);
    expect(await nameHeld(t, ANN)).toBe("ann");

    await deletes(t, COMMISSIONER, leagueId);
    await everyJobRuns(t);
    await changes(t, ANN, "bob");
    expect(await nameHeld(t, ANN)).toBe("bob");
  });

  test("S25.3: a joiner's number skips a name held in his league being deleted (#4797)", async () => {
    const { t, leagueId } = await freshLeague({ managers: ["craig@one.example", "craig2@one.example"] });
    await deletes(t, COMMISSIONER, leagueId);
    const other = await adminCreatesLeague(t, 4, "Sunday League");
    await addManager(t, other, "craig@two.example");
    await addManager(t, other, "craig@one.example");
    expect(await nameHeld(t, "craig@one.example")).toBe("craig3");
  });

  test("a numbered name stays within 30 characters", async () => {
    const long = "b".repeat(30);
    const { t, leagueId } = await freshLeague({ managers: [`${long}@one.example`] });
    await addManager(t, leagueId, `${long}@two.example`);
    expect(await nameHeld(t, `${long}@two.example`)).toBe(`${"b".repeat(29)}2`);
  });
});

describe("S25.13: a changed name shows everywhere, old letters included", () => {
  const mailOf = async (t: TestConvex, email: string) => (await actingAs(t, email)).query(api.mail.mail.letters, {});

  test("letters filed before the change name him by his new name, as their writer too", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
    await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Draft night", body: "Friday at eight." });
    await changes(t, BOB, "Bobby Moore");
    await changes(t, COMMISSIONER, "The Gaffer");
    const letters = await mailOf(t, ANN);
    // The day's one letter names who joined (S16.18).
    expect(letters.map(({ body }) => body)).toContainEqual(expect.stringMatching(/^Joined: .*Bobby Moore \(/));
    expect(letters.find(({ subject }) => subject === "Draft night")?.sender).toEqual({ by: "person", name: "The Gaffer", part: "commissioner" });
    expect(letters.flatMap(({ subject, body, sender }) => [subject, body, JSON.stringify(sender)])).not.toContainEqual(expect.stringMatching(/@|\{person:/));
    const widget = await (await actingAs(t, ANN)).query(api.mail.mail.latest, { leagueId });
    const shown = [...(widget?.letters ?? []), ...(widget?.needsYou ?? [])];
    expect(shown.map(({ body }) => body)).toContainEqual(expect.stringMatching(/^Joined: .*Bobby Moore \(/));
    expect(shown.flatMap(({ subject, body, sender }) => [subject, body, JSON.stringify(sender)])).not.toContainEqual(expect.stringMatching(/@|\{person:/));
  });

  test("a {person:…} mark typed in a letter or a team name reads as typed, never as his name (#3133)", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] });
    const typed = `{person:${BOB}}`;
    await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: typed, body: `Ask ${typed}.` });
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: teams[0]!, name: typed });
    await changes(t, BOB, "Bobby Moore");
    const letters = await mailOf(t, ANN);
    expect(letters.find(({ subject }) => subject === typed)?.body).toBe(`Ask ${typed}.`);
    expect(letters.map(({ subject }) => subject)).toContain(`${TEAM_1} is now ${typed}`);
  });

  test("the site's own mark pasted in a letter or a team name never names him either (#3133)", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] });
    const pasted = personMark(BOB);
    await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: `${pasted} rules`, body: `Ask ${pasted}.` });
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: teams[0]!, name: `${pasted} FC` });
    await changes(t, BOB, "Bobby Moore");
    const told = (await mailOf(t, ANN)).flatMap(({ subject, body }) => [subject, body]);
    expect(told).toEqual(expect.arrayContaining([`${BOB} rules`, `Ask ${BOB}.`, `${TEAM_1} is now ${BOB} FC`]));
  });

  test("a letter filed before the site kept whom it names still names him by his name now", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
    await t.run((ctx) => ctx.db.insert("letters", { to: ANN, leagueId, at: 0, subject: `{person:${BOB}} joined`, body: "" }));
    await changes(t, BOB, "Bobby Moore");
    expect((await mailOf(t, ANN)).map(({ subject }) => subject)).toContain("Bobby Moore joined");
  });

  test("the Transactions tab names whoever made a move by his name now", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayerRows(ctx, [SAKA]);
    });
    await (await actingAs(t, COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId, playerId: SAKA.playerId, teamId: teams[0] });
    await changes(t, COMMISSIONER, "The Gaffer");
    const { transactions } = await (await actingAs(t, ANN)).query(api.squads.teamTransactions.ofMyTeam, { leagueId });
    expect(transactions.map(({ by }) => by)).toEqual(["The Gaffer"]);
  });
});
