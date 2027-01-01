import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { pickUpRefusals } from "../../../convex/waivers/freeAgents";
import { undraftedHeldWords } from "../../../convex/waivers/undraftedWords";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { dropRefusals } from "../../../convex/waivers/waivers";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import { setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules, NO_AREA_MINIMUMS, setUsed } from "../../support/convex/leagueRules.harness";
import { withSquadMaximum } from "../../../convex/rules/squadMaximums";
import { actingAs, eventsIn, ANN, BOB, CAT, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { FOUR_FOUR_TWO, nameOf, passNextDeadline, SQUAD, SQUAD_CLUB } from "../../support/convex/lineupSquad.harness";
import { held, syncRun } from "../../support/convex/seasonSync.harness";
import { recordedOpening } from "../../support/recorded/season.payloads";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, NEXT, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { MINUTE_MS } from "../../../convex/shared/time";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// A free agent pickup (#1199, spec/08 Waivers and free agency): first come first served, from the
// first waiver run after a gameweek until the next deadline; with a full squad the manager names
// who goes, and both happen at once; one breaking the squad's limits is refused; none in the lock;
// the league gets a Mail letter for each.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
});

const pickUp = (email: string, playerCode: number, dropCode: number | null = null) => w.pickUp(email, playerCode, dropCode);

/** The waiver cron's check, and what it starts now: never a later timer, so the clock stays put. */
const cronRuns = async () => {
  await w.t.mutation(internal.waivers.waiverRun.runDue, {});
  // Two hops: the cron asks each league (#1762), and the league starts what is due in it.
  for (const _hop of [1, 2]) {
    vi.advanceTimersByTime(0);
    await w.t.finishInProgressScheduledFunctions();
  }
};

/** A real football sync a minute on, Sportmonks sending `codes` as its one club's squad, and what
 *  follows it; returns when it ran. Its season is next year's, no matches sent yet, so the sync
 *  leaves the league's own gameweeks and matches as they are. */
const syncSends = async (codes: readonly number[]) => {
  vi.setSystemTime(Date.now() + MINUTE_MS);
  const players = codes.map((code) => ({ player_id: code, player: { id: code, name: nameOf(code) } }));
  const { ranAt, outcome } = await syncRun(w.t, {
    league: { id: PREMIER_LEAGUE, currentseason: { ...recordedOpening().league.currentseason!, name: String(new Date().getUTCFullYear() + 1) } },
    teams: [{ id: SQUAD_CLUB.code, name: SQUAD_CLUB.name, short_code: SQUAD_CLUB.shortName, players }],
    schedule: [],
  });
  expect(outcome).toMatchObject({ ok: true, betweenSeasons: true });
  vi.advanceTimersByTime(0);
  await w.t.finishInProgressScheduledFunctions();
  return ranAt;
};

/** Gameweek NEXT's deadline, once it has passed. */
const nextDeadlineWas = () => w.t.run(async (ctx) => (await leagueDeadlines(ctx, w.leagueId)).get(NEXT));

/** Ann's squad at the league's maximum, in force at once, so a pickup needs a drop. */
const annsSquadFull = () => changeEveryRules(w.t, w.leagueId, (rules) => withSquadMaximum(rules, SQUAD.length));

describe("in the window", () => {
  beforeEach(async () => {
    await w.runWaivers();
  });

  test("a manager picks up a free agent, and the league gets a letter", async () => {
    await pickUp(BOB, SAKA);

    expect(await w.stateOf(SAKA)).toEqual({ kind: "owned", teamId: w.bobsTeam, teamName: teamNumbered(2) });
    expect((await eventsIn(w.t, w.leagueId)).at(-1)).toMatchObject({ kind: "playerPickedUp", playerCode: SAKA, teamId: w.bobsTeam, dropped: null, by: BOB });
    expect(await w.lettersTo(CAT)).toContainEqual({
      subject: `${TEAM_2} signed ${nameOf(SAKA)}`,
      body: `${displayNameOf(BOB)} signed ${nameOf(SAKA)} for ${TEAM_2} as a free agent.`, // one-home-ok: pins the exact words a manager reads
    });
    const { transactions } = await (await actingAs(w.t, BOB)).query(api.squads.teamTransactions.ofMyTeam, { leagueId: w.leagueId });
    expect(transactions).toContainEqual(expect.objectContaining({ kind: "pickedUp", playerCode: SAKA }));
  });

  test("a player who has left the Premier League can't be picked up", async () => {
    await playerLeaves(w.t, SAKA);
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.playerGone(nameOf(SAKA)));
  });

  test("S20.39: a man the feed stops sending is refused by his droppedAt mark alone; sent again, he is on waivers until the next run, then can be signed (S08.8)", async () => {
    const sakasRow = () => w.t.run((ctx) => ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", SAKA)).unique());
    const everyone = (await held(w.t)).players.map(({ code }) => code);
    await syncSends(everyone);
    const before = await sakasRow();
    expect(before).not.toHaveProperty("droppedAt");

    // Left out on two reads running, not one (#4730).
    const unsentAt = await syncSends(everyone.filter((code) => code !== SAKA));
    const droppedAt = await syncSends(everyone.filter((code) => code !== SAKA));
    expect(await sakasRow()).toEqual({ ...before, unsentAt, droppedAt });
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.playerGone(nameOf(SAKA)));

    const back = await syncSends(everyone);
    expect(await sakasRow()).toEqual({ ...before, clubSince: back, arrivedAt: back }); // #4638, #4806: back mid-season, his club and his coming back are dated from then
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.notFreeAgent(nameOf(SAKA)), "on waivers");
    await w.runWaivers();
    await pickUp(BOB, SAKA);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  });

  test("his new manager hears nothing of a position he lost before he joined (#1615)", async () => {
    await w.hasLostCentreBack(SAKA);
    await pickUp(BOB, SAKA);

    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
    expect(await w.positionWarningsTo(BOB)).toEqual([]);
  });

  test("two managers picking up the same free agent: the first wins", async () => {
    await pickUp(BOB, SAKA);
    await expectRefused(pickUp(CAT, SAKA), pickUpRefusals.notFreeAgent(nameOf(SAKA)));
    expect(await w.squadCodes(w.catsTeam)).not.toContain(SAKA);
  });

  test("with a full squad he names who goes, and both happen at once", async () => {
    await annsSquadFull();
    await pickUp(ANN, SAKA, ANNS_FIRST_DROP);

    const squad = await w.squadCodes(w.annsTeam);
    expect(squad).toContain(SAKA);
    expect(squad).not.toContain(ANNS_FIRST_DROP);
    expect(await w.stateOf(ANNS_FIRST_DROP)).toMatchObject({ kind: "onWaivers", claimableFrom: Date.now() + WAIVER_MS });
    expect((await eventsIn(w.t, w.leagueId)).slice(-2)).toMatchObject([
      { kind: "playerDropped", playerCode: ANNS_FIRST_DROP, teamId: w.annsTeam, toWaivers: true },
      { kind: "playerPickedUp", playerCode: SAKA, dropped: { playerCode: ANNS_FIRST_DROP, toWaivers: true } },
    ]);
    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} signed ${nameOf(SAKA)}`,
      body: `${displayNameOf(ANN)} signed ${nameOf(SAKA)} for ${TEAM_1} as a free agent and dropped ${nameOf(ANNS_FIRST_DROP)}. He's released, and bids on him settle in at least 24 hours.`, // one-home-ok: pins the exact words a manager reads
    });
  });

  test("S15.3: the letter says the player dropped for him has left the Premier League, never that bids on him settle", async () => {
    await playerLeaves(w.t, ANNS_FIRST_DROP);
    await pickUp(ANN, SAKA, ANNS_FIRST_DROP);

    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} signed ${nameOf(SAKA)}`,
      body: `${displayNameOf(ANN)} signed ${nameOf(SAKA)} for ${TEAM_1} as a free agent and dropped ${nameOf(ANNS_FIRST_DROP)}. Left the Premier League.`, // one-home-ok: pins the exact words a manager reads
    });
  });

  test("a pickup that would break the squad's limits is refused", async () => {
    await annsSquadFull();
    await expectRefused(pickUp(ANN, SAKA), `Your squad is full. Drop someone to sign ${nameOf(SAKA)}.`);
    expect(await w.squadCodes(w.annsTeam)).not.toContain(SAKA);
  });

  test("a pickup refused on a club's or an area's limit says which, and how many it would leave", async () => {
    const keeper = FOUR_FOUR_TWO.starters.find(({ area }) => area === "goalkeeper")!.playerCode;
    const needs = (minimums: Partial<typeof NO_AREA_MINIMUMS>) =>
      changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: { ...NO_AREA_MINIMUMS, ...minimums } } }));
    await needs({ goalkeeper: 1 });
    await expectRefused(pickUp(ANN, SAKA, keeper), `That drop would leave you with nobody in goal. The league needs at least 1.`); // one-home-ok: pins the exact words a manager reads

    const fromOneClub = SQUAD.length;
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null, maxPerClub: fromOneClub } }));
    await expectRefused(pickUp(ANN, SAKA), `Signing ${nameOf(SAKA)} would give you ${fromOneClub + 1} from ${SQUAD_CLUB.shortName}. The league allows ${fromOneClub} from one club.`);
  });

  test("S22.10 a classic league's pickup that drops its only keeper isn't refused for a minimum, even one saved with them before #4420", async () => {
    const keeper = FOUR_FOUR_TWO.starters.find(({ area }) => area === "goalkeeper")!.playerCode;
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, classic: true, squad: { ...rules.squad, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } } }));
    await w.t.run((ctx) => setLines(ctx));
    await pickUp(ANN, SAKA, keeper);
    expect(await w.squadCodes(w.annsTeam)).toContain(SAKA);
    expect(await w.squadCodes(w.annsTeam)).not.toContain(keeper);
  });

  test("a free agent picked up and dropped before the next deadline is a free agent again (the churn rule)", async () => {
    await pickUp(BOB, SAKA);
    await w.drop(BOB, SAKA);
    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
  });

  test("a player on waivers or on a team, or a drop not his own, is refused", async () => {
    await w.onWaivers([PALMER]);
    await expectRefused(pickUp(BOB, PALMER), pickUpRefusals.notFreeAgent(nameOf(PALMER)), "on waivers");
    await expectRefused(pickUp(BOB, ANNS_FIRST_DROP), pickUpRefusals.notFreeAgent(nameOf(ANNS_FIRST_DROP)), "on a team");
    await expectRefused(pickUp(BOB, SAKA, ANNS_FIRST_DROP), dropRefusals.notYours(nameOf(ANNS_FIRST_DROP)), "another's drop");
  });
});

describe("outside the window", () => {
  test("before the first waiver run after a gameweek, there are no free agents to pick up", async () => {
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.notOpen);
  });

  test("a pickup in the lock is refused, and the window waits for the next run after it", async () => {
    await w.runWaivers();
    await passNextDeadline(w.t);
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.locked, "before the match");
    await w.matchIs(NEXT, "live");
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.locked, "during it");

    await w.matchIs(NEXT, "fullTime");
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.notOpen, "after the last match, before the run");
    await w.runWaivers();
    await pickUp(BOB, SAKA);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  });

  test("a free agent nobody picks up goes back on waivers at the deadline, and the next run hands him out by the waiver order (#1478, S08.13)", async () => {
    await w.runWaivers();
    expect(await w.stateOf(SAKA)).toEqual({ kind: "freeAgent" });
    await passNextDeadline(w.t);
    await cronRuns();
    expect(await w.stateOf(SAKA)).toEqual({ kind: "onWaivers", claimableFrom: await nextDeadlineWas() });
    expect(await w.stateOf(RICE)).toMatchObject({ kind: "onWaivers" });

    await w.matchIs(NEXT, "fullTime");
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.notOpen);
    // Cat is first in the order, everyone level on the table and its reverse draft order putting her top.
    await w.claim(BOB, SAKA);
    await w.claim(CAT, SAKA);
    await w.runWaivers();
    expect(await w.squadCodes(w.catsTeam)).toContain(SAKA);
    expect(await w.squadCodes(w.bobsTeam)).not.toContain(SAKA);

    // Rice, claimed by nobody, is a free agent again through the window, never put back twice.
    await cronRuns();
    expect(await w.stateOf(RICE)).toEqual({ kind: "freeAgent" });
    await pickUp(BOB, RICE);
    expect(await w.squadCodes(w.bobsTeam)).toContain(RICE);
  });

  test("S04.52: a mid-season draft sending its undrafted to free agents opens the window as it ends, until the next deadline puts the rest on waivers", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, draft: { ...rules.draft!, undrafted: "freeAgents" } }));
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.notOpen, "before the draft's end, with no run since the deadline");
    const endedAt = Date.now();
    await w.t.run(async (ctx) => {
      const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique())!;
      await ctx.db.patch("drafts", draft._id, { clock: { pick: 99, startsAt: endedAt, endsAt: endedAt, closing: true } });
    });
    await w.t.mutation(internal.draft.pickWindow.makeDraftEnd, { leagueId: w.leagueId });

    await pickUp(BOB, SAKA);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
    expect(await w.stateOf(PALMER)).toEqual({ kind: "freeAgent" });

    await passNextDeadline(w.t);
    await cronRuns();
    expect(await w.stateOf(PALMER)).toEqual({ kind: "onWaivers", claimableFrom: await nextDeadlineWas() });
    await w.matchIs(NEXT, "fullTime");
    await expectRefused(pickUp(BOB, RICE), pickUpRefusals.notOpen, "after the deadline, before the next run");
  });

  test("S08.38: a deadline putting every free agent on waivers ends the hold on a draft's undrafted, with their own job never run", async () => {
    await w.runWaivers();
    await w.t.run(async (ctx) => {
      const draft = (await ctx.db.query("drafts").first())!;
      await ctx.db.patch("drafts", draft._id, { undraftedDue: Date.now() });
    });
    await expectRefused(pickUp(BOB, SAKA), undraftedHeldWords(nameOf(SAKA)));
    await passNextDeadline(w.t);
    await cronRuns();
    await w.matchIs(NEXT, "fullTime");
    await w.runWaivers();
    await pickUp(BOB, SAKA);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  });

  test("a player dropped onto waivers before the deadline keeps his own time on them (#1478, S08.13)", async () => {
    await w.runWaivers();
    await (await actingAs(w.t, ANN)).mutation(api.waivers.waivers.drop, { leagueId: w.leagueId, playerCode: ANNS_FIRST_DROP });
    const claimableFrom = Date.now() + WAIVER_MS;
    await passNextDeadline(w.t);
    await cronRuns();
    expect(await w.stateOf(ANNS_FIRST_DROP)).toEqual({ kind: "onWaivers", claimableFrom });
  });

  test("a pickup through a gameweek the league doesn't play is refused until its last match is over (spec/13)", async () => {
    await setUsed(w.t, w.leagueId, NEXT, false);
    await w.runWaivers();
    await passNextDeadline(w.t);
    await w.matchIs(NEXT, "live");
    await expectRefused(pickUp(BOB, SAKA), pickUpRefusals.locked);

    await w.matchIs(NEXT, "fullTime");
    await w.runWaivers();
    await pickUp(BOB, SAKA);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  });
});
