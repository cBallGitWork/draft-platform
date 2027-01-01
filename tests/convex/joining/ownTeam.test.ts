import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { asCommissioner, askToJoin, emailsTo, invitesPage, makeLink } from "../../support/convex/joining.harness";
import { joiningRefusals } from "../../../convex/joining/joining";
import { refusals } from "../../../convex/shared/leagueAccess";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { ANN, BOB, CAT, COMMISSIONER, CO_COMMISSIONER, DAN, actingAs, addManagers, eventsIn, freshLeague, teamsIn, type TestConvex } from "../../support/convex/leagues.harness";
import type { SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns, expectRefused } from "../../support/convex/test.harness";

// A commissioner with no team makes his own from My team, in one press (spec/13 S13.23; #4938).

let t: TestConvex;
let sent: SentEmail[];
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague());
});

const room = async (email = COMMISSIONER) => (await actingAs(t, email)).query(api.joining.joinRequests.ownTeamRoom, { leagueId });
const makeOwnTeam = async (email = COMMISSIONER) => (await actingAs(t, email)).mutation(api.joining.joinRequests.makeOwnTeam, { leagueId });

describe("S13.23: the commissioner making his own team", () => {
  test("makes him a new team, numbered like any, filed for Mail as a request he approved, and sends no email", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    expect(await room()).toEqual({ noRoom: null });
    await makeOwnTeam();
    await everyJobRuns(t);

    const team = (await teamsIn(t, leagueId)).at(-1);
    expect(team).toMatchObject({ name: teamNumbered(3), managerEmail: COMMISSIONER });
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({ by: COMMISSIONER, kind: "joinRequestApproved", email: COMMISSIONER, teamId: team?._id, teamName: teamNumbered(3) });
    expect(emailsTo(sent, COMMISSIONER).filter((email) => email.subject.startsWith("You're in"))).toEqual([]);
    expect(await room()).toBeNull();
  });

  test("settles a request of his own already waiting", async () => {
    const token = await makeLink(t, leagueId);
    await askToJoin(t, leagueId, token, COMMISSIONER);
    await makeOwnTeam();
    expect((await invitesPage(t, leagueId))?.requests).toEqual([]);
  });

  test("is off in a full league, saying so, and refused if pressed", async () => {
    await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
    expect(await room()).toEqual({ noRoom: refusals.full(4) });
    await expectRefused(makeOwnTeam(), refusals.full(4));
    expect(await teamsIn(t, leagueId)).toHaveLength(4);
  });

  test("is off once the draft has started, saying so", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await (await asCommissioner(t)).mutation(api.draft.draftStart.start, { leagueId });
    expect(await room()).toEqual({ noRoom: refusals.draftStarted });
    await expectRefused(makeOwnTeam(), refusals.draftStarted);
  });

  test("is refused to anyone who isn't the commissioner, the co-commissioner too, who see no button", async () => {
    await addManagers(t, leagueId, [ANN]);
    await (await asCommissioner(t)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    for (const email of [ANN, CO_COMMISSIONER, CAT]) {
      expect(await room(email)).toBeNull();
      await expectRefused(makeOwnTeam(email), refusals.notTheCommissioner);
    }
    expect(await teamsIn(t, leagueId)).toHaveLength(1);
  });

  test("pressed a second time makes no second team", async () => {
    await makeOwnTeam();
    await expectRefused(makeOwnTeam(), joiningRefusals.alreadyIn);
    expect((await teamsIn(t, leagueId)).map((team) => team.managerEmail)).toEqual([COMMISSIONER]);
  });
});
