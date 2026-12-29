import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ANN, BOB, CAT, COMMISSIONER, LEAGUE_NAME, OUTSIDER, TEAM_1, TEAM_2, TEST_LEAGUE_TEAMS, actingAs, addManagers, adminCreatesLeague, freshLeague, noCommissionerLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { fromLeagueSubject, startingName } from "../../../convex/mail/letterWords";
import { MINUTE_MS } from "../../../convex/shared/time";

// The letter telling someone they were taken out of a league shows in the Mail of whichever league
// they have picked, unread until opened; the lost league's other letters stay out (S16.21, S16.1).

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
});

describe("S16.21: the letter saying you were taken out of a league", () => {
  test("a manager removed from one league finds it, unread, in the Mail of the league he still has, and nothing else from the lost one", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    const [, bobTeam] = await addManagers(t, leagueId, [ANN, BOB]);
    await addManagers(t, otherLeague, [BOB, CAT]);
    vi.advanceTimersByTime(MINUTE_MS);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: bobTeam });
    const removed = `${startingName(BOB)} was removed from ${TEAM_2}`;
    const bob = await actingAs(t, BOB);

    const listed = await bob.query(api.mail.mail.letters, { leagueId: otherLeague });
    const [first] = listed;
    expect({ subject: first?.subject, leagueName: first?.leagueName, read: first?.read, link: first?.link }).toEqual({ subject: fromLeagueSubject(LEAGUE_NAME, removed), leagueName: LEAGUE_NAME, read: false, link: null });
    expect(listed.filter((letter) => letter.leagueName === LEAGUE_NAME)).toHaveLength(1);
    const latest = await bob.query(api.mail.mail.latest, { leagueId: otherLeague });
    expect(latest?.unreadLetters[0]?.subject).toBe(fromLeagueSubject(LEAGUE_NAME, removed));
    const unreadBefore = await bob.query(api.mail.mail.unreadCount, { leagueId: otherLeague });
    expect(unreadBefore).toBe(latest?.unread);
    await bob.mutation(api.mail.mail.open, { letterId: first!.letterId });
    expect(await bob.query(api.mail.mail.unreadCount, { leagueId: otherLeague })).toBe(unreadBefore - 1);
  });

  test("nobody else in the other league sees it there", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    const [, bobTeam] = await addManagers(t, leagueId, [ANN, BOB]);
    await addManagers(t, otherLeague, [BOB, ANN]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: bobTeam });

    // Ann is still in the league Bob left, so its letters show only where she picks it.
    const ann = await actingAs(t, ANN);
    expect((await ann.query(api.mail.mail.letters, { leagueId: otherLeague })).map((letter) => letter.leagueName)).not.toContain(LEAGUE_NAME);
  });

  test("a manager removed from his only league still sees it in his Mail", async () => {
    const [annTeam] = await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annTeam });

    const ann = await actingAs(t, ANN);
    expect((await ann.query(api.mail.mail.letters, {}))[0]?.subject).toBe(`${startingName(ANN)} was removed from ${TEAM_1}`);
  });

  test("S16.21: drawn in another league's Mail, it names the league it came from", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    const [, bobTeam] = await addManagers(t, leagueId, [ANN, BOB]);
    await addManagers(t, otherLeague, [BOB]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: bobTeam });

    const [first] = await (await actingAs(t, BOB)).query(api.mail.mail.letters, { leagueId: otherLeague });
    expect(first?.subject).toContain(LEAGUE_NAME);
  });

  test("S16.21: someone handed the running of a league is told there, not as taken out of it", async () => {
    const { t: run, leagueId: runLeague } = await noCommissionerLeague();
    await (await actingAs(run, ANN)).mutation(api.leagues.leagues.handOnSetUp, { leagueId: runLeague, email: OUTSIDER });

    const told = await run.run((ctx) => ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", OUTSIDER)).collect());
    expect(told.map(({ leagueId, takenOut }) => ({ leagueId, takenOut }))).toEqual([{ leagueId: runLeague, takenOut: undefined }]);
  });
});
