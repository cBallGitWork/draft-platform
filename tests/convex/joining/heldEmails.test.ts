import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { moveEmail } from "../../../convex/signIn/emailMove";
import { asCommissioner, askToJoin, emailsTo, finishWhatIsDueNow, invitesPage, makeLink } from "../../support/convex/joining.harness";
import { ANN, BOB, CAT, DAN, EVE, actingAs, addManager, addManagers, freshLeague, managerGoes, type TestConvex } from "../../support/convex/leagues.harness";
import { spendTodaysEmails, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// An email held for tomorrow, past the day's emails (spec/13 Joining), is checked again when it
// goes: an invite that sending would now refuse ends instead, and a "you're in" email goes where
// the account is then, or not at all once he has gone (#4351). spec/13 has no answer ID for this.

let t: TestConvex;
let sent: SentEmail[];
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague());
});

const FAY = "fay@example.com";
const BOBS_HOME = "bob.home@example.com";

/** The commissioner invites `email` past the day's emails, so it waits for tomorrow. */
async function heldInvite(email: string, teamId?: Id<"teams">): Promise<Id<"invites">> {
  await spendTodaysEmails(t);
  const inviteId = await (await asCommissioner(t)).mutation(api.joining.invites.send, { leagueId, email, teamId });
  await finishWhatIsDueNow(t);
  return inviteId;
}

const inviteRow = async (inviteId: Id<"invites">) => (await invitesPage(t, leagueId))?.invites.find((row) => row.inviteId === inviteId);

/** A team its manager was removed from, so it has none. */
async function vacatedTeam(): Promise<Id<"teams">> {
  const teamId = await addManager(t, leagueId, CAT);
  await managerGoes(t, "is removed", leagueId, teamId, CAT);
  return teamId;
}

describe("an invite held for tomorrow (#4351)", () => {
  test("to a team someone else has taken meanwhile isn't sent, and ends saying why", async () => {
    const teamId = await vacatedTeam();
    const inviteId = await heldInvite(FAY, teamId);
    await addManager(t, leagueId, EVE, teamId);

    await everyJobRuns(t);
    expect(emailsTo(sent, FAY)).toEqual([]);
    expect(await inviteRow(inviteId)).toMatchObject({ heldBack: refusals.notVacated, couldNotJoin: null, delivery: "notSent" });
  });

  test("for a new team in a league that has filled meanwhile isn't sent", async () => {
    const inviteId = await heldInvite(FAY);
    await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);

    await everyJobRuns(t);
    expect(emailsTo(sent, FAY)).toEqual([]);
    expect((await inviteRow(inviteId))?.heldBack).toBe(refusals.full(4));
  });

  test("for a new team once the draft has started isn't sent", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    const inviteId = await heldInvite(FAY);
    await (await asCommissioner(t)).mutation(api.draft.draftStart.start, { leagueId });
    // Paused, so its clock picks for nobody overnight: the draft has still started.
    await (await asCommissioner(t)).mutation(api.draft.draftPause.pause, { leagueId });

    await everyJobRuns(t);
    expect(emailsTo(sent, FAY)).toEqual([]);
    expect((await inviteRow(inviteId))?.heldBack).toBe(refusals.draftStarted);
  });

  test("that still works goes as before", async () => {
    const inviteId = await heldInvite(FAY, await vacatedTeam());

    await everyJobRuns(t);
    expect(emailsTo(sent, FAY)).toHaveLength(1);
    expect(await inviteRow(inviteId)).toMatchObject({ heldBack: null, delivery: "sent" });
  });
});

describe("a \"you're in\" email held for tomorrow (#4351)", () => {
  /** Bob asks by the invite link and is approved past the day's emails. */
  async function approvedPastTheDaysEmails() {
    const requestId = await askToJoin(t, leagueId, await makeLink(t, leagueId), BOB);
    await spendTodaysEmails(t);
    await (await asCommissioner(t)).mutation(api.joining.joinRequests.approve, { requestId });
    await finishWhatIsDueNow(t);
    expect(emailsTo(sent, BOB)).toEqual([]);
  }

  test("goes to the address his account has by then", async () => {
    await approvedPastTheDaysEmails();
    await t.run((ctx) => moveEmail(ctx, BOB, BOBS_HOME));

    await everyJobRuns(t);
    expect(emailsTo(sent, BOB)).toEqual([]);
    expect(emailsTo(sent, BOBS_HOME)).toHaveLength(1);
  });

  test("isn't sent once he has been removed from the league", async () => {
    await approvedPastTheDaysEmails();
    const teamId = (await invitesPage(t, leagueId))!.teams.find((team) => team.managerEmail === BOB)!.teamId;
    await managerGoes(t, "is removed", leagueId, teamId, BOB);

    await everyJobRuns(t);
    expect(emailsTo(sent, BOB)).toEqual([]);
  });

  test("isn't sent once his account is deleted", async () => {
    await approvedPastTheDaysEmails();
    await (await actingAs(t, BOB)).mutation(api.signIn.deleteAccount.deleteAccount, {});

    await everyJobRuns(t);
    expect(emailsTo(sent, BOB)).toEqual([]);
  });
});
