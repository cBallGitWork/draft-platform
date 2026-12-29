import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ADMIN, COMMISSIONER, CO_COMMISSIONER, LEAGUE_NAME, actingAs, addManagers, adminCreatesLeague, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, CAT, TEAM_1, TEAM_2, TEAM_3, freshLeague } from "../../support/convex/leagues.harness";
import { adminByline, displayNameOf, pickColoursLetter, startingName } from "../../../convex/mail/letterWords";
import { mailRefusals } from "../../../convex/mail/mail";
import { BODY_MAX, LATEST_LETTERS, LETTERS_SHOWN, SUBJECT_MAX, UNREAD_COUNTED } from "../../../convex/mail/mailLimits";
import { MINUTE_MS } from "../../../convex/shared/time";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { expectRefused } from "../../support/convex/test.harness";
import { changeRulesTo } from "../../support/convex/leagueRules.harness";

// Mail (#26, spec/16): a filed letter reaches exactly the right people, unread until opened, and
// the count matches; the commissioner writes to the whole league.

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
});

async function mailOf(email: string) {
  const person = await actingAs(t, email);
  return {
    letters: () => person.query(api.mail.mail.letters, {}),
    subjects: async () => (await person.query(api.mail.mail.letters, {})).map((letter) => letter.subject),
    unread: () => person.query(api.mail.mail.unreadCount, {}),
    open: (letterId: Id<"letters">) => person.mutation(api.mail.mail.open, { letterId }),
    writeToLeague: (subject: string, body: string) => person.mutation(api.mail.mail.writeToLeague, { leagueId, subject, body }),
  };
}

/** The first letter a new team's manager gets, just before the one saying he joined (S12.33). */
const PICK_COLOURS = pickColoursLetter(TEAM_1, false).subject;

/** Every letter filed, as [to, subject]. */
const everyLetter = () => t.run(async (ctx) => (await ctx.db.query("letters").collect()).map((row) => [row.to, row.subject]));

describe("letters about the league's events", () => {
  test("each goes to everyone in the league as it is after the event, and to nobody else", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);

    expect(await (await mailOf(ANN)).subjects()).toEqual(["2 managers joined", PICK_COLOURS]);
    // Bob joined after Ann, so his never tells of her.
    expect(await (await mailOf(BOB)).subjects()).toEqual([`${startingName(BOB)} joined as manager of ${TEAM_2}`, PICK_COLOURS]);
    expect(await (await mailOf(CAT)).letters()).toEqual([]);
    expect(await (await mailOf(ADMIN)).letters()).toEqual([]);
  });

  test("what joining, gameweeks, rules and deleting do is filed too: here, a new invite link", async () => {
    await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.joining.inviteLink.make, { leagueId });

    expect((await (await mailOf(ANN)).subjects())[0]).toBe("The league has a new invite link");
    expect((await (await mailOf(COMMISSIONER)).subjects())[0]).toBe("The league has a new invite link");
  });

  test("someone with two parts in the league gets one copy", async () => {
    await addManagers(t, leagueId, [COMMISSIONER, ANN]);
    const copies = (await everyLetter()).filter(([to, subject]) => to === COMMISSIONER && subject === "2 managers joined");
    expect(copies).toHaveLength(1);
  });

  test("a league's letters stay in that league", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    await addManagers(t, otherLeague, [CAT]);
    await addManagers(t, leagueId, [ANN]);

    expect((await (await mailOf(CAT)).letters()).map((letter) => letter.leagueName)).toEqual(["Other", "Other"]);
    expect((await (await mailOf(ANN)).letters()).map((letter) => letter.leagueName)).toEqual([LEAGUE_NAME, LEAGUE_NAME]);
  });

  test("Mail in one league lists that league's letters and the site's, newest first, never another league's (S16.1)", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    await addManagers(t, leagueId, [ANN]);
    vi.advanceTimersByTime(MINUTE_MS);
    await addManagers(t, otherLeague, [ANN]);
    vi.advanceTimersByTime(MINUTE_MS);
    await t.run((ctx) => ctx.db.insert("letters", { to: ANN, at: Date.now(), subject: "Patch 1.4", body: "Clean sheets." }));
    const ann = await actingAs(t, ANN);
    const subjectsIn = async (league: Id<"leagues">) => (await ann.query(api.mail.mail.letters, { leagueId: league })).map((letter) => letter.subject);

    expect(await subjectsIn(leagueId)).toEqual(["Patch 1.4", `${startingName(ANN)} joined as manager of ${TEAM_1}`, PICK_COLOURS]);
    expect(await subjectsIn(otherLeague)).toEqual(["Patch 1.4", `${startingName(ANN)} joined as manager of ${TEAM_1}`, PICK_COLOURS]);
    expect((await ann.query(api.mail.mail.letters, { leagueId })).map((letter) => letter.leagueName)).toEqual([PRODUCT_NAME, LEAGUE_NAME, LEAGUE_NAME]);
    expect(await (await mailOf(ANN)).letters()).toHaveLength(5);
  });

  test("S16.1: the top menu's unread count in one league counts that league's letters and the site's, as its Mail widget does (#2843)", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    await addManagers(t, leagueId, [ANN]);
    await addManagers(t, otherLeague, [ANN, BOB]);
    await t.run((ctx) => ctx.db.insert("letters", { to: ANN, at: Date.now(), subject: "Patch 1.4", body: "Clean sheets." }));
    const ann = await actingAs(t, ANN);
    const unreadIn = (league: Id<"leagues">) => ann.query(api.mail.mail.unreadCount, { leagueId: league });

    expect(await unreadIn(leagueId)).toBe(3);
    expect(await unreadIn(otherLeague)).toBe(3);
    expect(await unreadIn(leagueId)).toBe((await ann.query(api.mail.mail.latest, { leagueId }))?.unread);
    expect(await (await mailOf(ANN)).unread()).toBe(5);
  });

  test("the copy to whoever did it is filed read, and everyone else's unread", async () => {
    await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.setMaxTeams, { leagueId, maxTeams: 6 });
    const commissioner = await mailOf(COMMISSIONER);
    const ann = await mailOf(ANN);

    expect((await commissioner.letters()).map((letter) => letter.read)).toEqual([true, false, false, false]);
    expect(await ann.unread()).toBe(3);
  });

  test("the admin is named as the admin, never by his email", async () => {
    const [, named] = await t.run((ctx) => ctx.db.query("letters").collect());
    expect(named.body).toBe(`${adminByline} named ${displayNameOf(COMMISSIONER)} the league's commissioner.`);
    expect(named.body).not.toContain(ADMIN);
  });

  test("a manager who is removed is told, and gets nothing after", async () => {
    const [annTeam] = await addManagers(t, leagueId, [ANN, BOB]);
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annTeam });
    await addManagers(t, leagueId, [CAT]);

    const joinedLetter = async (email: string) => (await (await mailOf(email)).letters()).find(({ subject }) => subject.endsWith("managers joined"))!.body;
    const ann = await (await mailOf(ANN)).subjects();
    expect(ann[0]).toBe(`${startingName(ANN)} was removed from ${TEAM_1}`);
    expect(await joinedLetter(ANN)).not.toContain(startingName(CAT));
    expect(await joinedLetter(BOB)).toContain(`${startingName(CAT)} (${TEAM_3})`);
    expect(await (await mailOf(BOB)).subjects()).toContain(`${startingName(ANN)} was removed from ${TEAM_1}`);
  });

  test("a co-commissioner who is replaced is told, as is the one named", async () => {
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: ANN });

    const replacing = `${startingName(ANN)} is the co-commissioner`;
    expect((await (await mailOf(CO_COMMISSIONER)).subjects())[0]).toBe(replacing);
    expect((await (await mailOf(ANN)).subjects())[0]).toBe(replacing);
  });

  test("a manager who leaves gets the letter saying so, already read", async () => {
    await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });

    const [left] = await (await mailOf(ANN)).letters();
    expect(left).toMatchObject({ subject: `${startingName(ANN)} left ${TEAM_1}`, read: true });
  });

  test("each carries its kind: the commissioner's doing, or a manager's own; one filed before letters held a kind carries none (#1030)", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    vi.advanceTimersByTime(MINUTE_MS);
    await t.run((ctx) => ctx.db.insert("letters", { to: BOB, leagueId, leagueName: LEAGUE_NAME, at: Date.now(), subject: "Old", body: "Filed before kinds." }));

    const kinds = (await (await mailOf(BOB)).letters()).map(({ subject, kind }) => [subject, kind]);
    expect(kinds).toEqual([
      ["Old", null],
      [`${startingName(ANN)} left ${TEAM_1}`, "league"],
      [`${startingName(BOB)} joined as manager of ${TEAM_2}`, "commissioner"],
      [PICK_COLOURS, "colours"],
    ]);
  });

  test("each carries its one link to where what it reports shows: a join or a leaving to the table, a rule change to League settings; one about nothing shown has none (S16.2, S16.10)", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    vi.advanceTimersByTime(MINUTE_MS);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    vi.advanceTimersByTime(MINUTE_MS);
    await changeRulesTo(t, leagueId, { gamesPerGameweek: 2 });
    vi.advanceTimersByTime(MINUTE_MS);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.setMaxTeams, { leagueId, maxTeams: 6 });
    vi.advanceTimersByTime(MINUTE_MS);
    await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Christmas break", body: "We're off." });

    const links = (await (await mailOf(BOB)).letters()).map(({ link }) => link);
    expect(links).toEqual([null, { to: "leagues" }, { to: "settings", leagueId, tab: "fixtures" }, { to: "table" }, { to: "table" }, { to: "teamSettings" }]);
  });
});

describe("unread", () => {
  test("a letter is unread until its reader opens it, and the count says so", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.setMaxTeams, { leagueId, maxTeams: 6 });
    const ann = await mailOf(ANN);
    expect(await ann.unread()).toBe(3);

    const [newest] = await ann.letters();
    await ann.open(newest.letterId);
    expect((await ann.letters()).map((letter) => letter.read)).toEqual([true, false, false]);
    expect(await ann.unread()).toBe(2);

    await ann.open(newest.letterId);
    expect(await ann.unread()).toBe(2);
  });

  test("opening your copy leaves everyone else's unread", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    const ann = await mailOf(ANN);
    for (const letter of await ann.letters()) await ann.open(letter.letterId);

    expect(await ann.unread()).toBe(0);
    expect(await (await mailOf(BOB)).unread()).toBe(2);
  });

  test("nobody can open a letter that isn't theirs", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    const [annsLetter] = await (await mailOf(ANN)).letters();
    await expectRefused((await mailOf(BOB)).open(annsLetter.letterId), mailRefusals.noLetter);
    await expectRefused(t.mutation(api.mail.mail.open, { letterId: annsLetter.letterId }), refusals.signedOut);
  });

  test(`the count stops at the ${LETTERS_SHOWN} letters listed, past the ${UNREAD_COUNTED} the menu shows`, async () => {
    await addManagers(t, leagueId, [ANN]);
    const commissioner = await mailOf(COMMISSIONER);
    for (let letter = 0; letter < LETTERS_SHOWN + 5; letter += 1) await commissioner.writeToLeague(`Letter ${letter}`, "Hello");

    expect(await (await mailOf(ANN)).unread()).toBe(LETTERS_SHOWN);
    expect(LETTERS_SHOWN).toBeGreaterThan(UNREAD_COUNTED);
  });

  test(`a letter older than the latest ${LETTERS_SHOWN} isn't counted, so opening every listed letter clears the count`, async () => {
    // Ann's oldest two, asking for her colours and saying she joined, are unread and fall off the list.
    await addManagers(t, leagueId, [ANN]);
    vi.advanceTimersByTime(MINUTE_MS);
    const commissioner = await mailOf(COMMISSIONER);
    for (let letter = 0; letter < LETTERS_SHOWN; letter += 1) await commissioner.writeToLeague(`Letter ${letter}`, "Hello");
    expect((await everyLetter()).filter(([to]) => to === ANN)).toHaveLength(LETTERS_SHOWN + 2);

    const ann = await mailOf(ANN);
    for (const letter of await ann.letters()) await ann.open(letter.letterId);

    expect(await ann.unread()).toBe(0);
  });

  test("signed out, there is no Mail", async () => {
    expect(await t.query(api.mail.mail.letters, {})).toEqual([]);
    expect(await t.query(api.mail.mail.unreadCount, {})).toBe(0);
    expect(await t.query(api.mail.mail.latest, { leagueId })).toBeNull();
  });

  test(`a screen's Mail widget reads the newest ${LATEST_LETTERS} letters, as Mail lists them, and Mail's unread count`, async () => {
    await addManagers(t, leagueId, [ANN]);
    const commissioner = await mailOf(COMMISSIONER);
    for (let letter = 0; letter < LATEST_LETTERS + 2; letter += 1) {
      vi.advanceTimersByTime(MINUTE_MS);
      await commissioner.writeToLeague(`Letter ${letter}`, "Hello");
    }
    const ann = await mailOf(ANN);
    const [newest] = await ann.letters();
    await ann.open(newest.letterId);

    const latest = (await (await actingAs(t, ANN)).query(api.mail.mail.latest, { leagueId }))!;
    expect(latest.letters).toEqual((await ann.letters()).slice(0, LATEST_LETTERS));
    expect(latest.unread).toBe(await ann.unread());
  });

  test(`S16.3: it reads the newest ${LATEST_LETTERS} unread letters too, though newer ones are read`, async () => {
    await addManagers(t, leagueId, [ANN]);
    const commissioner = await mailOf(COMMISSIONER);
    for (let letter = 0; letter < 2 * LATEST_LETTERS; letter += 1) {
      vi.advanceTimersByTime(MINUTE_MS);
      await commissioner.writeToLeague(`Letter ${letter}`, "Hello");
    }
    const ann = await mailOf(ANN);
    for (const letter of (await ann.letters()).slice(0, LATEST_LETTERS)) await ann.open(letter.letterId);

    const latest = (await (await actingAs(t, ANN)).query(api.mail.mail.latest, { leagueId }))!;
    expect(latest.letters.every(({ read }) => read)).toBe(true);
    expect(latest.unreadLetters).toEqual((await ann.letters()).slice(LATEST_LETTERS, 2 * LATEST_LETTERS));
    expect(latest.unread).toBeGreaterThan(LATEST_LETTERS);
  });
});

describe("the commissioner's letter to the league", () => {
  beforeEach(async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
  });

  test("it reaches everyone in the league, from the commissioner, newest first", async () => {
    vi.advanceTimersByTime(MINUTE_MS);
    await (await mailOf(COMMISSIONER)).writeToLeague("  Draft night  ", " Friday at eight. ");

    const [newest, older] = await (await mailOf(BOB)).letters();
    expect(newest).toMatchObject({ subject: "Draft night", body: "Friday at eight.", sender: { by: "person", name: startingName(COMMISSIONER), part: "commissioner" }, kind: "commissioner", read: false });
    expect(newest.at).toBeGreaterThan(older.at);
    expect((await everyLetter()).filter(([, subject]) => subject === "Draft night").map(([to]) => to).sort()).toEqual(
      [ANN, BOB, COMMISSIONER].sort(),
    );
    expect((await (await mailOf(COMMISSIONER)).letters())[0].read).toBe(true);
  });

  test.each([CO_COMMISSIONER, ADMIN])("%s can write one too", async (writer) => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await (await mailOf(writer)).writeToLeague("Hello", "From me.");
    expect((await (await mailOf(ANN)).letters())[0]).toMatchObject({ subject: "Hello", sender: { name: writer === ADMIN ? adminByline : startingName(writer) } });
  });

  test("a manager can't write one", async () => {
    await expectRefused((await mailOf(ANN)).writeToLeague("Hello", "Hi."), refusals.notRunner);
  });

  test.each([
    { case: "a blank subject", subject: "  ", body: "Hi.", refusal: mailRefusals.blankSubject },
    { case: "blank text", subject: "Hello", body: " ", refusal: mailRefusals.blankBody },
    { case: "a subject too long", subject: "x".repeat(SUBJECT_MAX + 1), body: "Hi.", refusal: mailRefusals.subjectTooLong },
    { case: "text too long", subject: "Hello", body: "x".repeat(BODY_MAX + 1), refusal: mailRefusals.bodyTooLong },
  ])("a letter with $case is refused, and nothing is filed", async ({ subject, body, refusal }) => {
    const before = (await everyLetter()).length;
    await expectRefused((await mailOf(COMMISSIONER)).writeToLeague(subject, body), refusal);
    expect(await everyLetter()).toHaveLength(before);
  });

  test("a subject and text at their longest are sent", async () => {
    await (await mailOf(COMMISSIONER)).writeToLeague("x".repeat(SUBJECT_MAX), "y".repeat(BODY_MAX));
    expect((await (await mailOf(ANN)).letters())[0].subject).toHaveLength(SUBJECT_MAX);
  });
});
