import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { asCommissioner, emailsTo, invite, openLastLinkTo } from "../../support/convex/joining.harness";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ANN, BOB, CAT, DAN, EVE, addManagers, eventsIn, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import type { SentEmail } from "../../support/convex/signIn.harness";
import { MINUTE_MS } from "../../../convex/shared/time";
import { expectRefused, everyJobRuns } from "../../support/convex/test.harness";

// Resending an invite in a full league (#4117; spec/13, Teams and Joining): a new team is made only
// up to the maximum, so Resend refuses a new-team invite as Send would; nor does it resend an
// invite to a vacated team someone else has since taken over (#4211).

const FAY = "fay@example.com";

let t: TestConvex;
let sent: SentEmail[];
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague());
});

describe("resending an invite in a full league", () => {
  test("a new-team invite is refused as sending one is, and goes while there is room (#4117)", async () => {
    const inviteId = await invite(t, leagueId, EVE);
    const commissioner = await asCommissioner(t);
    await commissioner.mutation(api.joining.invites.resend, { inviteId });
    expect((await eventsIn(t, leagueId)).at(-1)?.kind).toBe("inviteResent");

    await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
    vi.advanceTimersByTime(10 * MINUTE_MS);
    await expectRefused(commissioner.mutation(api.joining.invites.send, { leagueId, email: "fay@example.com" }), refusals.full(4));
    await expectRefused(commissioner.mutation(api.joining.invites.resend, { inviteId }), refusals.full(4));
  });

  test("an invite to take over a vacated team is still resent (#4117)", async () => {
    const [annsTeam] = await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
    const commissioner = await asCommissioner(t);
    await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    const inviteId = await invite(t, leagueId, EVE, annsTeam);
    await everyJobRuns(t);
    const before = emailsTo(sent, EVE).length;

    await commissioner.mutation(api.joining.invites.resend, { inviteId });
    await everyJobRuns(t);
    expect(emailsTo(sent, EVE)).toHaveLength(before + 1);
  });

  test("an invite to a team another invitee has since taken over is refused, and no email goes (#4211)", async () => {
    const [annsTeam] = await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
    const commissioner = await asCommissioner(t);
    await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await invite(t, leagueId, EVE, annsTeam);
    const faysInvite = await invite(t, leagueId, FAY, annsTeam);
    await openLastLinkTo(t, sent, EVE);
    vi.advanceTimersByTime(10 * MINUTE_MS);
    const before = emailsTo(sent, FAY).length;

    await expectRefused(commissioner.mutation(api.joining.invites.resend, { inviteId: faysInvite }), refusals.notVacated);
    await everyJobRuns(t);
    expect(emailsTo(sent, FAY)).toHaveLength(before);
  });
});
