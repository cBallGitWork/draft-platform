import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import schema from "../../../convex/schema";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { EMAIL_PLACES, MOVED_AT_ONCE, NOT_MOVED, moveEmail, rowOnEmail } from "../../../convex/signIn/emailMove";
import { personMark } from "../../../convex/shared/siteMark";
import { DAY_MS } from "../../../convex/shared/time";
import { actingAs } from "../../support/convex/leagues.harness";
import { ADMIN, LISTED, ask, fakeResend, linkCode, openLink, signInDeployment } from "../../support/convex/signIn.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { everyJobRuns, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

const OLD = LISTED;
const NEW = "manager.new@example.com";
const RIVAL = "rival@example.com";

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
});

/** Signs in at `email` with a link, as the browser does: its tokens, or null when no link came. */
async function signIn(email: string) {
  const sent = fakeResend();
  await ask(t, email);
  return sent.length === 0 ? null : openLink(t, linkCode(sent[0]!));
}

const move = (from: string, to: string) => t.run((ctx) => moveEmail(ctx, from, to));

/** Every string field in the schema, as a dotted path with lists read through. */
function stringPaths(validator: any, path: string, found: Set<string>): Set<string> {
  if (validator.kind === "object") for (const [key, field] of Object.entries(validator.fields)) stringPaths(field, path ? `${path}.${key}` : key, found);
  else if (validator.kind === "union") for (const member of validator.members) stringPaths(member, path, found);
  else if (validator.kind === "array") stringPaths(validator.element, path, found);
  else if (validator.kind === "record") stringPaths(validator.value, path, found);
  else if (validator.kind === "string") found.add(path);
  return found;
}

/** A field named as if it holds a person's email. */
const NAMED_LIKE_EMAIL = /email|By$|^(by|from|to|replaced|people|for|against|asked|runner)$/i;

describe("the places a person's email is saved", () => {
  const listed = (places: Record<string, readonly string[]>) => Object.entries(places).flatMap(([table, paths]) => paths.map((path) => `${table}.${path}`));
  const named = new Set([...listed(EMAIL_PLACES), ...listed(MOVED_AT_ONCE), ...Object.keys(NOT_MOVED)]);
  const inSchema = new Set(
    Object.entries(schema.tables).flatMap(([table, { validator }]) => [...stringPaths(validator, "", new Set())].map((path) => `${table}.${path}`)),
  );

  test("S25.6 every field named like an email is moved or says why not", () => {
    const unnamed = [...inSchema].filter((path) => NAMED_LIKE_EMAIL.test(path.split(".").at(-1)!) && !named.has(path));
    expect(unnamed).toEqual([]);
  });

  test("S25.6 every place the list names is a string field in the schema", () => {
    expect([...named].filter((path) => !inSchema.has(path))).toEqual([]);
  });
});

describe("a row moved to the new address", () => {
  const NOW = Date.parse("2026-12-10T12:00:00Z");

  test("S25.6 every place in a row holding the old address holds the new one, and the rest stay", () => {
    const offer = { by: OLD, review: { acceptedBy: RIVAL, reviewer: { by: RIVAL, against: [OLD, RIVAL] } } };
    expect(rowOnEmail("tradeOffers", offer, OLD, NEW, NOW)).toEqual({
      by: NEW,
      review: { acceptedBy: RIVAL, reviewer: { by: RIVAL, against: [NEW, RIVAL] } },
    });
  });

  test("S25.6 a letter's marks naming him name the new address, both the site's and the old kind", () => {
    const letter = { to: RIVAL, people: [OLD], subject: `${personMark(OLD)} signed`, body: `{person:${OLD}} and ${personMark(RIVAL)}` };
    expect(rowOnEmail("letters", letter, OLD, NEW, NOW)).toEqual({
      to: RIVAL,
      people: [NEW],
      subject: `${personMark(NEW)} signed`,
      body: `{person:${NEW}} and ${personMark(RIVAL)}`,
    });
  });

  test("S25.6 a waiting invite moves and an ended or expired one stays at the old address", () => {
    const invite = { email: OLD, invitedBy: RIVAL, expiresAt: NOW + DAY_MS };
    expect(rowOnEmail("invites", invite, OLD, NEW, NOW).email).toBe(NEW);
    expect(rowOnEmail("invites", { ...invite, cancelledAt: NOW - DAY_MS }, OLD, NEW, NOW).email).toBe(OLD);
    expect(rowOnEmail("invites", { ...invite, expiresAt: NOW - 1 }, OLD, NEW, NOW).email).toBe(OLD);
  });

  test("S25.6 a waiting join request moves and a decided one stays at the old address", () => {
    expect(rowOnEmail("joinRequests", { email: OLD }, OLD, NEW, NOW).email).toBe(NEW);
    expect(rowOnEmail("joinRequests", { email: OLD, decision: "refused" }, OLD, NEW, NOW).email).toBe(OLD);
  });
});

describe("moving a person to a new address", () => {
  /** A league OLD manages a team in, with his name, switches and a waiting invite elsewhere. */
  async function seedOld() {
    return t.run(async (ctx) => {
      const leagueId = await ctx.db.insert("leagues", { name: "Sunday League", maxTeams: 8, commissionerEmail: RIVAL });
      const otherLeagueId = await ctx.db.insert("leagues", { name: "Work League", maxTeams: 8, commissionerEmail: RIVAL });
      const teamId = await ctx.db.insert("teams", { leagueId, number: 1, name: "Old Boys", managerEmail: OLD });
      await ctx.db.insert("displayNames", { email: OLD, name: "Dan" });
      await ctx.db.insert("timeZones", { email: OLD, zone: "Europe/London" });
      await ctx.db.insert("emailsOff", { email: OLD, kind: "onTheClock" });
      await ctx.db.insert("lastLeagues", { email: OLD, leagueId });
      await ctx.db.insert("invites", { leagueId: otherLeagueId, email: OLD, invitedBy: RIVAL, expiresAt: Date.now() + DAY_MS, delivery: "sent" });
      await ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by: RIVAL, event: { kind: "managerAdded", email: OLD, teamId, teamName: "Old Boys" } });
      return teamId;
    });
  }

  const savedUnder = (email: string) =>
    t.run(async (ctx) => ({
      teams: (await ctx.db.query("teams").withIndex("by_managerEmail", (q) => q.eq("managerEmail", email)).collect()).map(({ name }) => name),
      name: (await ctx.db.query("displayNames").withIndex("by_email", (q) => q.eq("email", email)).unique())?.name ?? null,
      zone: (await ctx.db.query("timeZones").withIndex("by_email", (q) => q.eq("email", email)).unique())?.zone ?? null,
      emailsOff: (await ctx.db.query("emailsOff").collect()).filter((row) => row.email === email).map(({ kind }) => kind),
      lastLeagues: (await ctx.db.query("lastLeagues").withIndex("by_email", (q) => q.eq("email", email)).collect()).length,
      invites: (await ctx.db.query("invites").collect()).filter((row) => row.email === email).length,
      events: (await ctx.db.query("leagueEvents").collect()).filter(({ event }) => "email" in event && event.email === email).length,
      listed: (await ctx.db.query("allowedEmails").withIndex("by_email", (q) => q.eq("email", email)).unique()) !== null,
    }));

  const NOTHING = { teams: [], name: null, zone: null, emailsOff: [], lastLeagues: 0, invites: 0, events: 0, listed: false };

  test("S25.6 S25.7 before the move the old address signs in and owns the team; after, only the new one does, with all of it", async () => {
    expect(await signIn(OLD)).not.toBeNull();
    await seedOld();
    const before = await savedUnder(OLD);
    expect(before).toEqual({ teams: ["Old Boys"], name: "Dan", zone: "Europe/London", emailsOff: ["onTheClock"], lastLeagues: 1, invites: 1, events: 1, listed: true });

    await move(OLD, NEW);
    await everyJobRuns(t);

    expect(await savedUnder(NEW)).toEqual(before);
    expect(await savedUnder(OLD)).toEqual(NOTHING);
    expect(await signIn(OLD)).toBeNull();
    // Signing in takes up the moved invite, which this bare league, with no rules, can't seat.
    const logged = silenceConsoleError();
    expect(await signIn(NEW)).not.toBeNull();
    expect(String(logged.mock.calls[0]?.[0])).toContain(`couldn't be taken up by ${NEW}`);
    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users.map(({ email }) => email)).toEqual([NEW]);
  });

  test("S25.6 a link sent to the old address before the move no longer signs anyone in", async () => {
    await signIn(OLD);
    const sent = fakeResend();
    await ask(t, OLD);

    await move(OLD, NEW);

    expect(await openLink(t, linkCode(sent[0]!))).toBeNull();
  });

  test("S25.6 a move to an address that already has an account is refused", async () => {
    await signIn(OLD);
    await t.mutation(internal.signIn.allowedEmails.add, { email: NEW });
    await signIn(NEW);

    await expect(move(OLD, NEW)).rejects.toThrow(`${NEW} already has an account`);
  });

  const listedTimes = (email: string) => t.run(async (ctx) => (await ctx.db.query("allowedEmails").collect()).filter((row) => row.email === email).length);

  test("S25.7 a new address already on the list, with no link sent to it, is on it once after the move and signs in", async () => {
    await signIn(OLD);
    await t.mutation(internal.signIn.allowedEmails.add, { email: NEW });

    await move(OLD, NEW);

    expect([await listedTimes(OLD), await listedTimes(NEW)]).toEqual([0, 1]);
    expect(await signIn(NEW)).not.toBeNull();
  });

  test("S25.7 the admin, who needs no row on the list, is put on it at his new address and signs in there", async () => {
    await signIn(ADMIN);

    await move(ADMIN, NEW);

    expect(await signIn(NEW)).not.toBeNull();
  });

  test("S25.7 someone taken off the list isn't put back on it by moving", async () => {
    await signIn(OLD);
    await t.run(async (ctx) => {
      for (const { _id } of await ctx.db.query("allowedEmails").collect()) await ctx.db.delete("allowedEmails", _id);
    });

    await move(OLD, NEW);

    expect(await listedTimes(NEW)).toBe(0);
  });

  test("S25.6 what the open app saves again at the new address before the pages have run is saved once", async () => {
    await signIn(OLD);
    await seedOld();
    const versionId = await t.run((ctx) => holdSiteScoring(ctx, { scoring: FIRST_SCORING, kind: "patch" }));
    const person = await actingAs(t, OLD);
    await person.mutation(api.scoring.patchNotes.dismissBanner, { versionId });

    await move(OLD, NEW);
    // The account's email has changed, so the app names the browser's zone again (liveApp.tsx).
    await person.mutation(api.signIn.timeZone.recordZone, { zone: "Europe/Paris" });
    await person.mutation(api.signIn.displayName.change, { name: "Danny" });
    await person.mutation(api.signIn.emailSwitches.switchEmail, { kind: "onTheClock", on: false });
    await person.mutation(api.scoring.patchNotes.dismissBanner, { versionId });
    await everyJobRuns(t);

    expect(await savedUnder(NEW)).toMatchObject({ name: "Danny", zone: "Europe/Paris", emailsOff: ["onTheClock"], lastLeagues: 1 });
    expect((await t.run((ctx) => ctx.db.query("patchBannerDismissals").collect())).map(({ email }) => email)).toEqual([NEW]);
  });

  test("S25.6 a name already kept for the new address, from a team given to it, gives way to his own", async () => {
    await signIn(OLD);
    await seedOld();
    await t.run((ctx) => ctx.db.insert("displayNames", { email: NEW, name: "dan2" }));

    await move(OLD, NEW);
    await everyJobRuns(t);

    expect((await savedUnder(NEW)).name).toBe("Dan");
  });
});
