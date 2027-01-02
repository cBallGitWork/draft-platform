import { beforeEach, describe, expect, test, vi } from "vitest";
import type { FunctionReference } from "convex/server";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { nextDeadline } from "../../../convex/gameweeks/deadline";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { setGameweekDeadline } from "../../../convex/gameweeks/setDeadline";
import { NEVER_DUE } from "../../../convex/leagues/leagueChecks";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { MINUTE_MS } from "../../../convex/shared/time";
import { WAIVER_CHECK_EVERY } from "../../../convex/waivers/waiverTimes";
import { firstRunFrom } from "../../../convex/waivers/waiverTimes";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { changeRules, HELD_FIRST_RULES, rulesWith } from "../../support/convex/leagueRules.harness";
import { undoes } from "../../support/convex/leagueDeletion.harness";
import { ADMIN, adminCreatesLeague, ANN, BOB } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { pendingJobs } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { NEXT } from "../../support/convex/waivers.harness";

// The waiver and trade crons read only the leagues due a look (#1998): each league's next check is
// kept on its row, so a pass between them reads no league at all, and whatever brings a check
// sooner wakes the league for the next pass.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

type PerLeague = FunctionReference<"mutation", "internal", { leagueId: Id<"leagues"> }>;

/** One pass of `cron`, each league it asks for then looked at by `perLeague`, the clock still: the
 *  leagues it asked for. */
async function pass(cron: FunctionReference<"mutation", "internal", Record<string, never>>, perLeague: PerLeague): Promise<Id<"leagues">[]> {
  const before = new Set((await pendingJobs(w.t, perLeague)).map(({ _id }) => _id));
  await w.t.mutation(cron, {});
  const asked = (await pendingJobs(w.t, perLeague)).filter(({ _id }) => !before.has(_id)).map((job) => job.args[0] as { leagueId: Id<"leagues"> });
  for (const args of asked) await w.t.mutation(perLeague, args);
  return asked.map(({ leagueId }) => leagueId);
}
const waiverPass = () => pass(internal.waivers.waiverRun.runDue, internal.waivers.waiverRun.runLeagueDue);
const offerPass = () => pass(internal.trades.tradeClose.closeDue, internal.trades.tradeClose.closeLeagueDue);
/** A second league beside the trade one, both looked at and neither due again yet: their ids. */
async function twoLeaguesLookedAt(): Promise<Id<"leagues">[]> {
  const leagueIds = [w.leagueId, await adminCreatesLeague(w.t)];
  expect(await waiverPass()).toEqual(leagueIds);
  expect(await waiverPass()).toEqual([]);
  return leagueIds;
}

const row = () => w.t.run((ctx) => ctx.db.query("leagueChecks").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique());
const nextDeadlineAt = () => w.t.run(async (ctx) => nextDeadline(await leagueDeadlines(ctx, w.leagueId), Date.now())!.at);

describe("the waiver cron", () => {
  test("looks at a league once its work is done, then not again until its next run time or deadline", async () => {
    // The league's window shut at gameweek 4's deadline, so its free agents go back on waivers,
    // and the cron looks again on its next pass, as it always did.
    expect(await waiverPass()).toEqual([w.leagueId]);
    const [back] = await pendingJobs(w.t, internal.waivers.backOnWaivers.putBackOnWaivers);
    await w.t.mutation(internal.waivers.backOnWaivers.putBackOnWaivers, back.args[0] as { leagueId: Id<"leagues">; deadline: number });
    vi.setSystemTime(Date.now() + WAIVER_CHECK_EVERY.minutes * MINUTE_MS);
    expect(await waiverPass()).toEqual([w.leagueId]);

    const expected = Math.min(firstRunFrom(FIRST_RULES.waivers.runs, Date.now() + 1)!, await nextDeadlineAt());
    expect((await row())?.waiversAt).toBe(expected);

    // A pass before then reads no league.
    expect(await waiverPass()).toEqual([]);
  });

  test("a league frozen for deletion is left alone until an undo wakes it, and one gone is forgotten", async () => {
    await (await asAdmin(w.t)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: w.leagueId });
    await w.t.mutation(internal.waivers.waiverRun.runLeagueDue, { leagueId: w.leagueId });
    expect((await row())?.waiversAt).toBe(NEVER_DUE);
    expect(await pendingJobs(w.t, internal.waivers.backOnWaivers.putBackOnWaivers)).toEqual([]);
    await undoes(w.t, ADMIN, w.leagueId);
    expect(await waiverPass()).toEqual([w.leagueId]);

    await w.t.run((ctx) => ctx.db.delete("leagues", w.leagueId));
    await w.t.mutation(internal.waivers.waiverRun.runLeagueDue, { leagueId: w.leagueId });
    expect(await row()).toBeNull();
  });

  test("a rules save wakes the league for the next pass", async () => {
    await waiverPass();
    await changeRules(w.t, w.leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, runs: [{ day: "monday", hour: 9, minute: 0 }] } }));
    expect(await waiverPass()).toEqual([w.leagueId]);
  });

  test("the first pass after the release, with no row kept, looks at every league", async () => {
    const leagueIds = await twoLeaguesLookedAt();
    await w.t.run(async (ctx) => {
      for (const { _id } of await ctx.db.query("leagueChecks").collect()) await ctx.db.delete("leagueChecks", _id);
    });
    expect(await waiverPass()).toEqual(leagueIds);
  });

  test("a moved kickoff wakes every league", async () => {
    const leagueIds = await twoLeaguesLookedAt();
    const kickoff = await w.t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).find(({ fixtureId }) => fixtureId === NEXT + 1)!);
    const { _id, _creationTime, ...sent } = kickoff;
    await w.t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...sent, kickoff: kickoff.kickoff! - MINUTE_MS }] });
    expect(await waiverPass()).toEqual(leagueIds);
  });

  test("a match the admin moves to another gameweek wakes every league (#2417)", async () => {
    const leagueIds = await twoLeaguesLookedAt();
    await (await asAdmin(w.t)).mutation(api.gameweeks.matchMoves.move, { fixtureId: NEXT + 1, gameweek: NEXT });
    expect(await waiverPass()).toEqual(leagueIds);
  });

  test("a deadline set in test mode wakes every league", async () => {
    const leagueIds = await twoLeaguesLookedAt();
    await w.t.run((ctx) => setGameweekDeadline(ctx, NEXT, Date.now() + MINUTE_MS));
    expect(await waiverPass()).toEqual(leagueIds);
  });
});

describe("the trade cron", () => {
  test("leaves a league with no open offer alone until one is made", async () => {
    await offerPass();
    expect((await row())?.offersAt).toBe(NEVER_DUE);
    expect(await offerPass()).toEqual([]);

    await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    expect(await offerPass()).toEqual([w.leagueId]);
  });

  test("looks at an open offer's league only once the coming deadline passes, and closes it then", async () => {
    await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await offerPass();
    expect((await row())?.offersAt).toBe(await nextDeadlineAt());
    expect(await offerPass()).toEqual([]);
    expect(await w.offers()).toHaveLength(1);

    await w.gameweekEnds(NEXT);
    await offerPass();
    expect(await w.offers()).toEqual([]);
    expect(await w.subjectsTo(BOB)).toContainEqual(expect.stringContaining("closed"));
  });
});
