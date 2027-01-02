import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { draftOrderRefusals } from "../../../convex/draft/draftOrder";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import { SAKA } from "../../support/convex/footballRows.harness";
import { changeRules, HELD_FIRST_RULES, holdGameweeks, rulesWith } from "../../support/convex/leagueRules.harness";
import { elapse, expectRefused, everyJobRuns, silenceConsoleWarn } from "../../support/convex/test.harness";
import { invitesPage } from "../../support/convex/joining.harness";
import { actingAs, addManager, adminCreatesLeague, COMMISSIONER, lettersCount, MANAGERS, OUTSIDER, TEST_LEAGUE_TEAMS, type TestConvex, freshLeague } from "../../support/convex/leagues.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { startingName } from "../../../convex/mail/letterWords";

// Starting the draft (spec/04, Starting it; #1089): on the commissioner's date or when he presses
// start, with the teams there, at least 2, in a league with a squad size limit; in the draft order
// he set or drew at random, or the order the teams joined; and no new team joins after (Craig,
// 4 Nov 2026).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: MANAGERS.slice(0, 3), maxTeams: 5 }));
});

const ROUNDS = HELD_FIRST_RULES.squad.size!.maximum;

const as = (email = COMMISSIONER) => actingAs(t, email);
const read = async (email = COMMISSIONER) => (await as(email)).query(api.draft.draftStart.ofLeague, { leagueId });
const start = async (email = COMMISSIONER) => (await as(email)).mutation(api.draft.draftStart.start, { leagueId });
/** Sets the date, or clears it with null; `from`, the date it was typed over; left out, as by a page opened before pages sent it, any date is replaced. */
const setStart = async (startsAt: number | null, from?: number | null) => (await as()).mutation(api.draft.draftStart.setStart, { leagueId, startsAt, from });
const draw = async () => (await as()).mutation(api.draft.draftOrder.drawTeamOrder, { leagueId });
const setOrder = async (teamIds: Id<"teams">[]) => (await as()).mutation(api.draft.draftOrder.setTeamOrder, { leagueId, teamIds });
const orderOf = async () => (await read()).order.map(({ teamId }) => teamId);
/** The three teams in the order they joined, each with its name and its manager's display name. */
const inJoiningOrder = () => [0, 1, 2].map((index) => ({ teamId: teams[index], name: teamNumbered(index + 1), managerName: startingName(MANAGERS[index]) }));
const status = async () => (await read()).status;
/** The clock moves on `ms`, and every start scheduled by then runs. */
const pass = (ms: number) => elapse(t, ms);
/** A league of its own with one team. */
async function leagueOfOne() {
  const lonely = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Lonely League");
  await addManager(t, lonely, MANAGERS[4]);
  return lonely;
}
/** The league's latest rules lose their squad size limit. */
const dropSquadSize = () =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", leagueId)).order("desc").first())!;
    await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules!, squad: { ...row.rules!.squad, size: null } } });
  });

describe("before it starts", () => {
  test("waits with no date for the commissioner to press start, in the order the teams joined, over the squad's most players", async () => {
    expect(await read()).toEqual({
      status: "waiting",
      startsAt: null,
      rounds: ROUNDS,
      order: inJoiningOrder(),
    });
  });

  test("is read by every manager in the league, and no one outside it", async () => {
    expect((await read(MANAGERS[0])).status).toBe("waiting");
    await expectRefused(read(OUTSIDER), refusals.notInLeague);
  });

  test("has no rounds in a league with no squad size limit", async () => {
    await dropSquadSize();
    expect((await read()).rounds).toBeNull();
  });
});

describe("pressing start", () => {
  test("starts it now, with the teams there in the order they joined, the first team on the clock", async () => {
    const now = Date.now();
    await start();

    expect(await read()).toEqual({
      status: "live",
      startedAt: now,
      rounds: ROUNDS,
      order: inJoiningOrder(),
      picksMade: 0,
      onTheClock: { pick: 1, round: 1, teamId: teams[0], name: teamNumbered(1) },
      clock: { startsAt: now, endsAt: now + HELD_FIRST_RULES.draft!.pickSeconds * SECOND_MS },
      ownPickBy: null,
    });
  });

  test("runs with fewer teams than the league's maximum: 3 of 5", async () => {
    await start();
    expect(await orderOf()).toEqual(teams);
  });

  test("uses the order the commissioner set", async () => {
    await setOrder([teams[2], teams[0], teams[1]]);
    await start();

    expect(await read()).toMatchObject({ order: [{ teamId: teams[2] }, { teamId: teams[0] }, { teamId: teams[1] }], onTheClock: { teamId: teams[2] } });
  });

  test("is refused a second time, and keeps the draft as it started", async () => {
    await start();
    const started = await read();

    await expectRefused(start(), draftStartRefusals.started);
    expect(await read()).toEqual(started);
  });

  test("is refused with fewer than 2 teams", async () => {
    leagueId = await leagueOfOne();
    await expectRefused(start(), draftStartRefusals.tooFewTeams);
    expect(await status()).toBe("waiting");
  });

  test("is refused in a league with no squad size limit", async () => {
    await dropSquadSize();
    await expectRefused(start(), draftStartRefusals.noSquadSize);
  });

  test("is refused while any squad holds a player", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: SAKA.playerId }));
    await expectRefused(start(), draftStartRefusals.squadsNotEmpty);
    expect(await status()).toBe("waiting");
  });

  test("takes its rounds and its squad rules from a change waiting for the next gameweek, as the waiting draft shows them (#1130, S04.1)", async () => {
    await holdGameweeks(t, { next: 5 });
    const waiting = { ...HELD_FIRST_RULES.squad, size: { minimum: 11, maximum: ROUNDS - 1 } };
    expect(await changeRules(t, leagueId, rulesWith({ squad: waiting }))).toBe(5);
    expect(await read()).toMatchObject({ status: "waiting", rounds: ROUNDS - 1 });
    await start();

    expect(await read()).toMatchObject({ status: "live", rounds: ROUNDS - 1 });
    const started = await t.run(async (ctx) => (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!.started);
    expect(started?.squad).toEqual(waiting);
  });

  test("is refused to a manager", async () => {
    await expectRefused(start(MANAGERS[0]), refusals.notRunner);
    expect(await status()).toBe("waiting");
  });

  test("cancels a date set, which then starts nothing", async () => {
    // Within the first pick's clock, so only the cancelled start could change anything.
    await setStart(Date.now() + MINUTE_MS);
    await start();
    const started = await read();
    await pass(MINUTE_MS);

    expect(await read()).toEqual(started);
  });
});

describe("a start date", () => {
  test("starts the draft when it comes, and not before", async () => {
    const startsAt = Date.now() + DAY_MS;
    await setStart(startsAt);
    expect(await read()).toMatchObject({ status: "waiting", startsAt });

    await pass(DAY_MS - HOUR_MS);
    expect(await status()).toBe("waiting");
    await pass(HOUR_MS);
    expect(await read()).toMatchObject({ status: "live", startedAt: startsAt, order: [{ teamId: teams[0] }, { teamId: teams[1] }, { teamId: teams[2] }] });
  });

  test("changed, starts it at the new date only", async () => {
    await setStart(Date.now() + HOUR_MS);
    const later = Date.now() + DAY_MS;
    await setStart(later);

    await pass(2 * HOUR_MS);
    expect(await read()).toMatchObject({ status: "waiting", startsAt: later });
    await pass(DAY_MS);
    expect(await status()).toBe("live");
  });

  test("cleared, goes back to waiting for the commissioner to press start", async () => {
    await setStart(Date.now() + HOUR_MS);
    await setStart(null);

    await pass(DAY_MS);
    expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
  });

  test("typed over a date a co-commissioner has changed since isn't saved, and answers with the date now, which it can then be saved over", async () => {
    const saturday = Date.now() + DAY_MS;
    const sunday = Date.now() + 2 * DAY_MS;
    await setStart(sunday, null);

    expect(await setStart(saturday, null)).toEqual({ setNow: sunday });
    expect(await setStart(null, saturday)).toEqual({ setNow: sunday });
    expect(await read()).toMatchObject({ status: "waiting", startsAt: sunday });
    expect(await setStart(saturday, sunday)).toBeNull();
    expect(await read()).toMatchObject({ status: "waiting", startsAt: saturday });

    await setStart(null, saturday);
    expect(await setStart(sunday, saturday)).toEqual({ setNow: null });
    expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
  });

  test("typed over a changed date, but one it couldn't be saved over anyway, is refused for that", async () => {
    await setStart(Date.now() + DAY_MS, null);
    await expectRefused(setStart(Date.now() - HOUR_MS, null), draftStartRefusals.notAhead);
  });

  test("that a co-commissioner has set to the same moment already is as asked, and tells nobody again", async () => {
    const sunday = Date.now() + 2 * DAY_MS;
    await setStart(sunday, null);
    const told = await lettersCount(t);
    expect(told).toBeGreaterThan(0);

    expect(await setStart(sunday, null)).toBeNull();
    expect(await lettersCount(t)).toBe(told);
  });

  test("must be in the future", async () => {
    await expectRefused(setStart(Date.now()), draftStartRefusals.notAhead);
    await expectRefused(setStart(Date.now() - HOUR_MS), draftStartRefusals.notAhead);
  });

  test("can't be set until the league has 2 teams", async () => {
    leagueId = await leagueOfOne();
    await expectRefused(setStart(Date.now() + DAY_MS), draftStartRefusals.tooFewTeams);
  });

  test("can't be set in a league with no squad size limit", async () => {
    await dropSquadSize();
    await expectRefused(setStart(Date.now() + DAY_MS), draftStartRefusals.noSquadSize);
  });

  describe("set while a squad holds a player (Craig, 11 Nov 2026, on #1459, S04.13)", () => {
    const holdSaka = () => t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: SAKA.playerId }));

    test("is accepted, and starts the draft if the squads are empty when it comes", async () => {
      const held = await holdSaka();
      const startsAt = Date.now() + DAY_MS;
      await setStart(startsAt);
      expect(await read()).toMatchObject({ status: "waiting", startsAt });

      await t.run((ctx) => ctx.db.delete("squadPlayers", held));
      await pass(DAY_MS);
      expect(await read()).toMatchObject({ status: "live", startedAt: startsAt });
    });

    test("leaves the draft waiting, its date cleared, if a squad still holds one when it comes", async () => {
      await holdSaka();
      await setStart(Date.now() + DAY_MS);
      const warn = silenceConsoleWarn();

      await pass(DAY_MS);
      expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(draftStartRefusals.squadsNotEmpty));
    });
  });

  test("can't be set or cleared once the draft has started", async () => {
    await start();
    await expectRefused(setStart(Date.now() + DAY_MS), draftStartRefusals.started);
    await expectRefused(setStart(null), draftStartRefusals.started);
  });

  test("that comes when the league can't start leaves it waiting, its date cleared", async () => {
    await setStart(Date.now() + DAY_MS);
    await dropSquadSize();

    await pass(DAY_MS);
    expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
    await expectRefused(start(), draftStartRefusals.noSquadSize);
  });

  test("set in a league that is then deleted for good starts nothing", async () => {
    await setStart(Date.now() + 2 * DAY_MS);
    await (await as()).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId });
    await everyJobRuns(t);

    expect(await t.run((ctx) => ctx.db.query("drafts").collect())).toEqual([]);
  });
});

describe("once it has started", () => {
  beforeEach(() => start());

  test("its order can't be drawn or moved", async () => {
    const order = await orderOf();
    await expectRefused(draw(), draftOrderRefusals.started);
    await expectRefused(setOrder([...teams].reverse()), draftOrderRefusals.started);
    expect(await orderOf()).toEqual(order);
  });

  test("no new team can join", async () => {
    await expectRefused(addManager(t, leagueId, MANAGERS[3]), refusals.draftStarted);
    await expectRefused((await as()).mutation(api.joining.invites.send, { leagueId, email: MANAGERS[3] }), refusals.draftStarted);
  });

  test("the invites page offers no new team, though the league has room (#1549)", async () => {
    expect((await invitesPage(t, leagueId))?.hasRoom).toBe(false);
  });

  test("a vacated team can still be handed on", async () => {
    await (await as()).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: teams[0] });
    expect(await addManager(t, leagueId, MANAGERS[3], teams[0])).toBe(teams[0]);
  });

  test("shows a team renamed since under its new name", async () => {
    await (await as(MANAGERS[1])).mutation(api.leagues.teamSettings.rename, { teamId: teams[1], name: "Kroos Control" });
    expect((await read()).order[1]).toEqual({ teamId: teams[1], name: "Kroos Control", managerName: startingName(MANAGERS[1]) });
  });

  test("S25.12: names each team's manager by his display name as he last set it, and none for a team with no manager", async () => {
    await (await as(MANAGERS[1])).mutation(api.signIn.displayName.change, { name: "Gaffer" });
    await (await as()).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: teams[2] });
    expect((await read()).order.map(({ managerName }) => managerName)).toEqual([startingName(MANAGERS[0]), "Gaffer", null]);
  });
});
