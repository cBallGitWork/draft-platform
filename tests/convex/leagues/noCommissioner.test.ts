import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { tradeRulesOf } from "../../../convex/rules/firstRules";
import { latestRules } from "../../../convex/rules/rulesHistory";
import { refusals } from "../../../convex/shared/leagueAccess";
import { draftSteps } from "../../support/convex/draft.harness";
import { changeRules, rulesWith } from "../../support/convex/leagueRules.harness";
import {
  ADMIN,
  actingAs,
  COMMISSIONER,
  eventsIn,
  LEAGUE_NAME,
  leagueRow,
  lettersTo,
  MANAGERS,
  noCommissionerLeague,
  OUTSIDER,
  teamsIn,
  TEST_LEAGUE_TEAMS,
  type TestConvex,
} from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A league made with no commissioner (spec/01 S01.1, S01.2, S01.4; #2660): its set-up manager runs
// it until the draft starts, or whoever he hands it or it passes to (S01.11-S01.13), a veto is saved as a vote, and the commissioner's letters reach everyone.

const SET_UP_BY = MANAGERS[0];

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await noCommissionerLeague());
});

const setMaxTeams = async (email: string, maxTeams: number) =>
  (await actingAs(t, email)).mutation(api.leagues.leagues.setMaxTeams, { leagueId, maxTeams });
const review = () => t.run(async (ctx) => tradeRulesOf(await latestRules(ctx, leagueId)).review);

describe("a league with no commissioner", () => {
  test("S01.1 is made with none, and its set-up manager runs it until the draft starts, when the settings lock but for the admin", async () => {
    const made = await leagueRow(t, leagueId);
    expect(made?.commissionerEmail).toBeUndefined();
    expect(made?.setUpBy).toBe(SET_UP_BY);
    await expectRefused(setMaxTeams(MANAGERS[1], TEST_LEAGUE_TEAMS + 1), refusals.notRunner);
    await setMaxTeams(SET_UP_BY, TEST_LEAGUE_TEAMS + 1);

    const steps = draftSteps(() => ({ t, leagueId }));
    await steps.setSquadSize(2);
    await (await steps.as(SET_UP_BY)).mutation(api.draft.draftStart.start, { leagueId });

    expect((await leagueRow(t, leagueId))?.setUpBy).toBeUndefined();
    await expectRefused(setMaxTeams(SET_UP_BY, TEST_LEAGUE_TEAMS + 2), refusals.notRunner);
    await setMaxTeams(ADMIN, TEST_LEAGUE_TEAMS + 2);
  });

  test("S25.10 only the set-up manager's own account is sent that he is setting it up, so his page can say why he can't delete it", async () => {
    const sent = async (email: string) => (await (await actingAs(t, email)).query(api.signIn.account.signedInAs, {}))!.leagues.map(({ settingUp }) => settingUp);
    expect(await sent(SET_UP_BY)).toEqual([true]);
    expect(await sent(MANAGERS[1])).toEqual([undefined]);
    expect(await sent(ADMIN)).toEqual([undefined]);
  });

  test("S01.1 the set-up manager can't name a commissioner or delete the league", async () => {
    await expectRefused(
      (await actingAs(t, SET_UP_BY)).mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: MANAGERS[1] }),
      refusals.notNamer,
    );
    await expectRefused((await actingAs(t, SET_UP_BY)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId }), refusals.notDeleter);
  });

  test("S01.4 a commissioner veto is saved as a league vote, and stays one until a commissioner changes it", async () => {
    expect(await review()).toBe("vote");
    await changeRules(t, leagueId, rulesWith({ trades: { review: "veto", deadline: null } }), SET_UP_BY);
    expect(await review()).toBe("vote");

    await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: COMMISSIONER });
    expect(await review()).toBe("vote");
    expect((await leagueRow(t, leagueId))?.setUpBy).toBeUndefined();
    await changeRules(t, leagueId, rulesWith({ trades: { review: "veto", deadline: null } }));
    expect(await review()).toBe("veto");
  });

  test("S01.2 the commissioner's letters go to every manager", async () => {
    await (await actingAs(t, ADMIN)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId });

    for (const email of MANAGERS.slice(0, 3)) {
      expect((await lettersTo(t, email)).map(({ subject }) => subject)).toContain(`${LEAGUE_NAME} is being deleted`);
    }
  });

  test("S01.2 the commissioner's letters reach a set-up manager with no team too (#2724)", async () => {
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { setUpBy: OUTSIDER }));
    await (await actingAs(t, ADMIN)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId });

    expect((await lettersTo(t, OUTSIDER)).map(({ subject }) => subject)).toContain(`${LEAGUE_NAME} is being deleted`);
  });
});

describe("running it passes on (#3613)", () => {
  const FIRST_TO_JOIN = MANAGERS[1];
  const runsIt = async () => (await leagueRow(t, leagueId))?.setUpBy;
  const handOn = async (from: string, email: string) => (await actingAs(t, from)).mutation(api.leagues.leagues.handOnSetUp, { leagueId, email });
  const leaves = async (email: string) => (await actingAs(t, email)).mutation(api.leagues.teamLeaving.leave, { leagueId });
  const letter = (email: string, replaced: string) => ({
    subject: `${displayNameOf(email)} runs the league now`, // one-home-ok: pins the exact words a manager reads
    body: `${displayNameOf(email)} takes over from ${displayNameOf(replaced)}, and runs the league until the draft starts.`, // one-home-ok: pins the exact words a manager reads
  });

  test("S01.11, S01.12 once he leaves he can't change its settings, and the manager who joined first runs it and is told", async () => {
    await leaves(SET_UP_BY);

    await expectRefused(setMaxTeams(SET_UP_BY, TEST_LEAGUE_TEAMS + 1), refusals.notRunner);
    expect(await runsIt()).toBe(FIRST_TO_JOIN);
    await setMaxTeams(FIRST_TO_JOIN, TEST_LEAGUE_TEAMS + 1);
    for (const email of [FIRST_TO_JOIN, MANAGERS[2]]) expect(await lettersTo(t, email)).toContainEqual(letter(FIRST_TO_JOIN, SET_UP_BY));
    expect((await eventsIn(t, leagueId)).map(({ kind }) => kind).slice(-3)).toEqual(["managerLeft", "setUpRolePassed", "maxTeamsChanged"]);
  });

  test("S01.11, S01.12 the same once he is removed", async () => {
    const team = (await teamsIn(t, leagueId)).find(({ managerEmail }) => managerEmail === SET_UP_BY)!;
    await (await actingAs(t, ADMIN)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: team._id });

    await expectRefused(setMaxTeams(SET_UP_BY, TEST_LEAGUE_TEAMS + 1), refusals.notRunner);
    expect(await runsIt()).toBe(FIRST_TO_JOIN);
  });

  test("S01.12 another manager leaving passes nothing on", async () => {
    await leaves(FIRST_TO_JOIN);
    expect(await runsIt()).toBe(SET_UP_BY);
  });

  test("S01.11 with no other manager his powers still end, and nobody runs it", async () => {
    for (const email of [MANAGERS[1], MANAGERS[2], SET_UP_BY]) await leaves(email);
    expect(await runsIt()).toBeUndefined();
    await expectRefused(setMaxTeams(SET_UP_BY, TEST_LEAGUE_TEAMS + 1), refusals.notRunner);
  });

  test("S01.11 he hands it to someone else, who runs it in his place and can hand it on too (S01.12)", async () => {
    await handOn(SET_UP_BY, MANAGERS[2]);
    await setMaxTeams(MANAGERS[2], TEST_LEAGUE_TEAMS + 1);
    await expectRefused(setMaxTeams(SET_UP_BY, TEST_LEAGUE_TEAMS + 2), refusals.notRunner);
    expect(await lettersTo(t, FIRST_TO_JOIN)).toContainEqual(letter(MANAGERS[2], SET_UP_BY));

    await handOn(MANAGERS[2], OUTSIDER);
    expect(await runsIt()).toBe(OUTSIDER);
    expect(await lettersTo(t, OUTSIDER)).toContainEqual(letter(OUTSIDER, MANAGERS[2]));
  });

  test("S01.11 only whoever runs it hands it on, never to himself or to no address", async () => {
    for (const email of [FIRST_TO_JOIN, ADMIN]) await expectRefused(handOn(email, MANAGERS[2]), refusals.notSettingUp);
    await expectRefused(handOn(SET_UP_BY, SET_UP_BY), refusals.alreadySettingUp);
    await expectRefused(handOn(SET_UP_BY, "nobody"), refusals.notEmail("nobody"));
    expect(await runsIt()).toBe(SET_UP_BY);
  });

  test.each([
    ["handed it", () => handOn(SET_UP_BY, FIRST_TO_JOIN)],
    ["passed it", () => leaves(SET_UP_BY)],
  ])("S01.13 whoever was %s runs it only until the draft starts, then it has no commissioner", async (_how, passes) => {
    await passes();
    const steps = draftSteps(() => ({ t, leagueId }));
    await steps.setSquadSize(2);
    await (await steps.as(FIRST_TO_JOIN)).mutation(api.draft.draftStart.start, { leagueId });

    const league = await leagueRow(t, leagueId);
    expect([league?.setUpBy, league?.commissionerEmail]).toEqual([undefined, undefined]);
    await expectRefused(setMaxTeams(FIRST_TO_JOIN, TEST_LEAGUE_TEAMS + 1), refusals.notRunner);
    await expectRefused(handOn(FIRST_TO_JOIN, MANAGERS[2]), refusals.notSettingUp);
  });
});
