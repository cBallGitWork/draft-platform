// Leagues' tests' shared setup (#24): sign-in's deployment, people signed in by email, and a
// league made by the admin.

import { vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ADMIN, fakeResend, signInDeployment } from "./signIn.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { letterAsRead, peopleIn } from "../../../convex/mail/letterMoments";
import { namesOf } from "../../../convex/mail/namesNow";
import type { TestConvex } from "./test.harness";

export { ADMIN };
export type { TestConvex };

export const COMMISSIONER = "commish@example.com";
export const CO_COMMISSIONER = "co@example.com";
export const MANAGERS = ["ann@example.com", "bob@example.com", "cat@example.com", "dan@example.com", "eve@example.com"];
/** The five managers by name, so no test picks them out of MANAGERS by place. */
export const [ANN, BOB, CAT, DAN, EVE] = MANAGERS;
/** `count` managers' emails, manager1@example.com upward, for a league fuller than MANAGERS. */
export const managersNamed = (count: number) => Array.from({ length: count }, (_, i) => `manager${i + 1}@example.com`);
/** Someone signed in who has no part in any league. */
export const OUTSIDER = "outsider@example.com";

/** The name adminCreatesLeague gives a league unless told another. */
export const LEAGUE_NAME = "Tim Hortons Pro League";

/** `email` signed in, with a verified account made for it if it has none, as opening a sign-in
 *  link makes. */
export async function actingAs(t: TestConvex, email: string) {
  const userId = await t.run(async (ctx) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .unique();
    return user?._id ?? ctx.db.insert("users", { email, emailVerificationTime: Date.now() });
  });
  // Convex Auth's token names the user and the session, as `getAuthUserId` reads it.
  return t.withIdentity({ subject: `${userId}|session` });
}

/** What signIn/account:signedInAs tells the screens for `email`. */
export const accountOf = async (t: TestConvex, email: string) => (await (await actingAs(t, email)).query(api.signIn.account.signedInAs, {}))!;

/** What the team `teamId` is called now. */
export const teamName = (t: TestConvex, teamId: Id<"teams">) => t.run(async (ctx) => (await ctx.db.get("teams", teamId))!.name);

/** The letters `email` has been sent, oldest first, as their subjects and bodies. */
export const lettersTo = (t: TestConvex, email: string) =>
  t.run(async (ctx) => (await ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", email)).collect()).map(({ subject, body }) => ({ subject, body })));
/** Every letter filed, oldest first, its times told with no zone and each person it names by the
 *  display name they have now, as Mail shows it (S25.13). */
export const lettersAsRead = (t: TestConvex, after: LettersMark = 0) =>
  t.run(async (ctx) => {
    const rows = (await ctx.db.query("letters").collect()).filter(({ _creationTime }) => _creationTime > after);
    const names = await namesOf(ctx, rows.flatMap(peopleIn));
    return rows.map((row) => ({ to: row.to, ...letterAsRead(row, undefined, names), read: row.readAt !== undefined }));
  });
/** How many letters the deployment holds. */
export const lettersCount = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("letters").collect()).length);

/** Where the letters stand now, the newest one's creation time, so `lettersAsRead` and
 *  `lettersAfter` can give those filed since: unlike a count, a "you're up next" letter taken from
 *  Mail meanwhile (S04.77) doesn't move it. */
export type LettersMark = number;
export const lettersMark = (t: TestConvex): Promise<LettersMark> => t.run(async (ctx) => (await ctx.db.query("letters").order("desc").first())?._creationTime ?? 0);
/** The letters filed since `mark`, oldest first, as stored. */
export const lettersAfter = (t: TestConvex, mark: LettersMark) => t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter(({ _creationTime }) => _creationTime > mark));

/** How many teams a league `adminCreatesLeague` makes may hold, unless a test says. */
export const TEST_LEAGUE_TEAMS = 4;
/** Its teams' starting names, as convex/leagues/teams.ts gives them: "Team 1" to "Team 4". */
export const [TEAM_1, TEAM_2, TEAM_3, TEAM_4] = Array.from({ length: TEST_LEAGUE_TEAMS }, (_, index) => teamNumbered(index + 1));

/** The admin makes a league of `maxTeams` run by COMMISSIONER, and its scheduled link is sent.
 *  Only what is due now runs, and the clock stays put: a held season has an alarm pending for its
 *  next deadline (deadlineRecorder.ts), which running every timer would fire. `classic` makes it a
 *  classic league (spec/22). */
export async function adminCreatesLeague(t: TestConvex, maxTeams = TEST_LEAGUE_TEAMS, name = LEAGUE_NAME, classic?: boolean): Promise<Id<"leagues">> {
  const admin = await actingAs(t, ADMIN);
  const leagueId = await admin.mutation(api.leagues.leagues.create, { name, maxTeams, commissionerEmail: COMMISSIONER, classic });
  await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(0));
  return leagueId;
}

/** A player no match plays, whom `filledByHand` puts in a squad. */
const HAND_PICKED = 990_001;

/** Fills the league's squads by hand, with no draft (S04.53), so its gameweeks score as they begin:
 *  one player no match plays on its first team, which a manager joining makes. A league still to
 *  draft scores none. */
export async function filledByHand(t: TestConvex, leagueId: Id<"leagues">): Promise<void> {
  await t.run(async (ctx) => {
    const team = (await ctx.db.query("teams").withIndex("by_leagueId_and_number", (q) => q.eq("leagueId", leagueId)).first())!;
    await ctx.db.insert("squadPlayers", { leagueId, teamId: team._id, playerCode: HAND_PICKED });
  });
}

/** A new league as most server tests open on: sign-in's deployment (stopped at `morning`, held to
 *  Convex's limits with `atConvexLimits`), Resend faked, whatever `before` holds put in, then the
 *  admin's league of `maxTeams` called `name`, with `managers` added in order. Its `teams` are
 *  their new teams' ids, and `sent` the emails the faked Resend was asked to send. */
export async function freshLeague({
  managers = [],
  maxTeams = TEST_LEAGUE_TEAMS,
  name = LEAGUE_NAME,
  morning,
  atConvexLimits = false,
  before,
  classic,
}: {
  managers?: readonly string[];
  maxTeams?: number;
  name?: string;
  morning?: number;
  atConvexLimits?: boolean;
  /** What the deployment holds before the league is made, such as its gameweeks. */
  before?: (t: TestConvex) => Promise<unknown>;
  /** A classic league (spec/22), as adminCreatesLeague makes it. */
  classic?: boolean;
} = {}) {
  const t = await signInDeployment(morning, atConvexLimits);
  const sent = fakeResend();
  await before?.(t);
  const leagueId = await adminCreatesLeague(t, maxTeams, name, classic);
  const teams = await addManagers(t, leagueId, [...managers]);
  return { t, leagueId, teams, sent };
}

/** The admin makes `email` the manager of the vacated team `teamId`, or of a new team: its id. */
export async function addManager(t: TestConvex, leagueId: Id<"leagues">, email: string, teamId?: Id<"teams">): Promise<Id<"teams">> {
  return (await actingAs(t, ADMIN)).mutation(api.leagues.teams.addManager, { leagueId, email, teamId });
}

/** The admin adds each email as a manager: their new teams' ids, in order. */
export async function addManagers(t: TestConvex, leagueId: Id<"leagues">, emails: string[]): Promise<Id<"teams">[]> {
  const teamIds = [];
  for (const email of emails) teamIds.push(await addManager(t, leagueId, email));
  return teamIds;
}

/** A fresh deployment and a league the admin makes with no commissioner (spec/01 S01.1), its
 *  first three MANAGERS managing, the first its set-up manager. */
export async function noCommissionerLeague(): Promise<{ t: TestConvex; leagueId: Id<"leagues"> }> {
  const t = await signInDeployment();
  fakeResend();
  const leagueId = await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.create, {
    name: LEAGUE_NAME,
    maxTeams: TEST_LEAGUE_TEAMS,
    commissionerEmail: MANAGERS[0],
    noCommissioner: true,
  });
  await addManagers(t, leagueId, MANAGERS.slice(0, 3));
  return { t, leagueId };
}

export function teamsIn(t: TestConvex, leagueId: Id<"leagues">) {
  return t.run((ctx) =>
    ctx.db
      .query("teams")
      .withIndex("by_leagueId_and_number", (q) => q.eq("leagueId", leagueId))
      .collect(),
  );
}

/** Each of the league's teams' name and manager's email, in team order. */
export const managersOf = async (t: TestConvex, leagueId: Id<"leagues">) => (await teamsIn(t, leagueId)).map(({ name, managerEmail }) => ({ name, managerEmail }));

/** What the league's events say happened, oldest first, for Mail (#26). */
export async function eventsIn(t: TestConvex, leagueId: Id<"leagues">) {
  const rows = await t.run((ctx) =>
    ctx.db
      .query("leagueEvents")
      .withIndex("by_leagueId_and_at", (q) => q.eq("leagueId", leagueId))
      .collect(),
  );
  return rows.map(({ by, event }) => ({ by, ...event }));
}

/** When the league's last event was filed: the time a refusal naming that event gives. */
export const lastEventAt = (t: TestConvex, leagueId: Id<"leagues">) =>
  t.run(async (ctx) => (await ctx.db.query("leagueEvents").withIndex("by_leagueId_and_at", (q) => q.eq("leagueId", leagueId)).order("desc").first())!.at);

/** Whether a sign-in link may go to this email: whether it is on the allowed list. */
export const onTheList = (t: TestConvex, email: string) =>
  t.run(async (ctx) =>
    (await ctx.db
      .query("allowedEmails")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique()) !== null,
  );

/** The ways a manager goes from a league, each working as leaving (spec/13 S13.3, spec/25 S25.9). */
export const MANAGER_GOES = ["is removed", "leaves", "deletes his account"] as const;

/** `email`, manager of `teamId`, goes from the league as `how` says. */
export async function managerGoes(t: TestConvex, how: (typeof MANAGER_GOES)[number], leagueId: Id<"leagues">, teamId: Id<"teams">, email: string) {
  if (how === "is removed") await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId });
  else if (how === "leaves") await (await actingAs(t, email)).mutation(api.leagues.teamLeaving.leave, { leagueId });
  else await (await actingAs(t, email)).mutation(api.signIn.deleteAccount.deleteAccount, {});
}

export const leagueRow = (t: TestConvex, leagueId: Id<"leagues">) => t.run((ctx) => ctx.db.get("leagues", leagueId));
