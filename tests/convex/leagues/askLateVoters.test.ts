import { describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { askVoteLetter } from "../../../convex/mail/letterWords";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { moveEmail } from "../../../convex/signIn/emailMove";
import { gameweekOver, holdGameweeks, KICKS_OFF_IN } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, ANN, BOB, CAT, DAN, freshLeague, lettersTo, noCommissionerLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { NEXT } from "../../support/convex/lineupSquad.harness";
import { clockRunsTo } from "../../support/convex/test.harness";

const CAT_MOVED = "cat.new@example.com";

// A manager who becomes a voter while a commissioner vote runs, by switching Away mode off or
// taking a team, counts towards its majority (spec/01 S01.6), so he gets the letter asking for his
// vote like the rest, once only (S01.8; #4353).

const askToRun = (t: TestConvex, leagueId: Id<"leagues">, email: string) => actingAs(t, email).then((as) => as.mutation(api.leagues.commissionerAsks.ask, { leagueId }));
const vote = (t: TestConvex, leagueId: Id<"leagues">, email: string) => actingAs(t, email).then((as) => as.mutation(api.leagues.commissionerAsks.vote, { leagueId, choice: "for" }));
/** Their own vote as the letter asking for it shows it, or undefined with no such letter. */
const myVote = async (t: TestConvex, leagueId: Id<"leagues">, email: string) =>
  (await (await actingAs(t, email)).query(api.mail.mail.letters, { leagueId })).find((each) => each.askVote !== null)?.askVote?.mine;
/** How many letters asking for their vote on BOB's ask `email` has. */
const asksTo = async (t: TestConvex, email: string) => (await lettersTo(t, email)).filter((each) => each.subject === askVoteLetter(BOB).subject).length;

describe("a manager who becomes a voter while the vote runs", () => {
  test("S01.8 back from Away mode, he gets the letter asking for his vote, once only", async () => {
    const { t, leagueId } = await noCommissionerLeague();
    const teamId = await addManager(t, leagueId, DAN);
    const away = async (on: boolean) => (await actingAs(t, DAN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId, on });
    await away(true);
    await askToRun(t, leagueId, BOB);
    expect(await asksTo(t, DAN)).toBe(0);

    await away(false);
    expect(await asksTo(t, DAN)).toBe(1);
    expect(await myVote(t, leagueId, DAN)).toBeNull();
    await vote(t, leagueId, DAN);
    expect(await myVote(t, leagueId, DAN)).toBe("for");

    await away(true);
    await away(false);
    expect(await asksTo(t, DAN)).toBe(1);
  });

  test("S01.8 taking a team, he gets the letter asking for his vote", async () => {
    const { t, leagueId } = await noCommissionerLeague();
    await askToRun(t, leagueId, BOB);
    await addManager(t, leagueId, DAN);
    expect(await asksTo(t, DAN)).toBe(1);
    expect(await myVote(t, leagueId, DAN)).toBeNull();
  });

  test("S01.8 his Away mode ending with its gameweek, he gets the letter asking for his vote", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB, CAT, DAN], before: (t) => holdGameweeks(t, { next: NEXT }) });
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { commissionerEmail: undefined }));
    await (await actingAs(t, DAN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: teams[3], on: true, endsAfter: NEXT });
    // Bob asks an hour before the deadline, so the vote still runs as the gameweek, its one match over at once, ends.
    vi.setSystemTime(Date.now() + KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS - HOUR_MS);
    await askToRun(t, leagueId, BOB);
    expect(await asksTo(t, DAN)).toBe(0);

    vi.advanceTimersByTime(HOUR_MS);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    expect(await asksTo(t, DAN)).toBe(0);
    await gameweekOver(t, NEXT);
    expect(await asksTo(t, DAN)).toBe(1);
  });
});

describe("a voter who changes address while the vote runs", () => {
  test("S25.6 S01.8 when someone else then switches Away mode off, he gets no second letter at his new address", async () => {
    const { t, leagueId } = await noCommissionerLeague();
    const teamId = await addManager(t, leagueId, DAN);
    const away = async (on: boolean) => (await actingAs(t, DAN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId, on });
    await away(true);
    await askToRun(t, leagueId, BOB);
    expect(await asksTo(t, CAT)).toBe(1);

    await actingAs(t, CAT);
    await t.run((ctx) => moveEmail(ctx, CAT, CAT_MOVED));
    await clockRunsTo(t, Date.now());
    await away(false);
    expect(await asksTo(t, CAT_MOVED)).toBe(1);
    expect(await asksTo(t, DAN)).toBe(1);
  });
});
