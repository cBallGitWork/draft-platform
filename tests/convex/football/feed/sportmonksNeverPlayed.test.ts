// A match Sportmonks calls postponed, abandoned or awarded (#2164; spec/05): it counts as never
// played, so it holds no gameweek open. A postponed one has no kickoff until its new date (S05.4,
// S05.54); an abandoned or awarded one is marked as the admin marks one (S05.6, S05.7, S05.70), once,
// and his own say stands over the feed's (S05.46). The league and its match are
// sportmonksLeague.harness.ts's; the six-hourly read's are sportmonks.harness.ts's Premier League.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { WORKED_OUT } from "../../../../convex/football/feed/sportmonksPlayerStats";
import { gameweekEnd } from "../../../../convex/gameweeks/gameweekEnd";
import { heldFixtures } from "../../../../convex/gameweekScorer/heldMatches";
import { matchWords, unabandonedSubject } from "../../../../convex/mail/letterWords";
import { LIVE_WINDOW_MS } from "../../../../convex/football/feed/dueMatches";
import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from "../../../../convex/shared/time";
import { annsScoredGame, HULL_SCORER, LEAGUE_KICKOFF, slotOf, type ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { actingAs, ADMIN, ANN, COMMISSIONER } from "../../../support/convex/leagues.harness";
import { matchAs } from "../../../support/convex/matchPage.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, LIVE_NOW, PL_SHIFT, premierLeagueOn, stubSportmonks, sync, syncs, ticks, TOKEN, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, LEAGUE_LIVE_READ, liveRead, readLeague, statusOfMatch } from "../../../support/convex/sportmonksLeague.harness";
import { clockRunsTo, elapse, freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";

const { calledByFeed } = internal.match.abandonedMatches;
const MATCH_NAME = matchWords(HULL_CITY.name, EVERTON_CLUB.name);
const abandoned = (raw: RawFixture) => void (raw.state_id = SM_STATE.abandoned);
/** Awarded to the away side, whatever was played. */
const awarded = (raw: RawFixture) => {
  raw.state_id = SM_STATE.awarded;
  for (const score of raw.scores ?? []) score.score.goals = score.score.participant === "away" ? 3 : 0;
};

/** The score each shows once the admin takes its mark off: an abandoned one's as its goals left it,
 *  an awarded one's as given. */
const UNMARKED = [
  ["abandoned", abandoned, { homeGoals: 2, awayGoals: 1 }],
  ["awarded", awarded, { homeGoals: 0, awayGoals: 3 }],
] as const;

const marksOf = (t: TestConvex) => t.run((ctx) => ctx.db.query("abandonedMatches").collect());
const recordsOf = (t: TestConvex) => t.run((ctx) => ctx.db.query("playerMatchStats").collect());
const scoreOf = (t: TestConvex) => t.run((ctx) => ctx.db.query("matchScores").unique());
const lettersAbout = (t: TestConvex, subject: string) => t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter((letter) => letter.subject === subject));

describe("a match read as it is played", () => {
  let league: ScoresLeague;
  let t: TestConvex;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
    league = await readLeague();
    ({ t } = league);
    // A mark makes the gameweek final, which asks for its recap, and Claude isn't set up here.
    silenceConsoleError();
  });

  type Job = "tick" | "late";
  /** One live tick, or one late-stats run, at `at`, Sportmonks answering `read`; whether it asked. */
  async function runAt(job: Job, at: number, read: { data: RawFixture[] }): Promise<boolean> {
    vi.setSystemTime(at);
    const fetch = vi.fn(async () => Response.json(asHullEverton(read)));
    stubSportmonks(fetch);
    if (job === "tick") await t.action(internal.football.feed.sportmonksLive.tick, {});
    else await t.action(internal.football.feed.sportmonksLateStats.run, { trigger: "cron" });
    await elapse(t, 0);
    return fetch.mock.calls.length > 0;
  }
  const next = LEAGUE_LIVE_READ + MINUTE_MS;

  test("S05.6 S05.7 S05.47: abandoned by the feed, its points go, its gameweek is over, and the league is told once, by nobody's name", async () => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    expect(await recordsOf(t)).not.toEqual([]);
    // In the league himself, the admin is told as everyone is: the mark isn't his.
    await t.run((ctx) => ctx.db.patch("leagues", league.leagueId, { coCommissionerEmail: ADMIN }));

    await runAt("tick", next, liveRead(abandoned));
    expect(await recordsOf(t)).toEqual([]);
    expect(await statusOfMatch(t)).toBe("locked");
    expect(await scoreOf(t)).toMatchObject({ state: "upcoming", homeGoals: null });
    expect(await t.run((ctx) => gameweekEnd(ctx, (gameweek) => heldFixtures(ctx, gameweek), 6))).toEqual({ underWay: false, endedAt: next });
    const letters = await lettersAbout(t, `${MATCH_NAME} was abandoned`);
    expect(letters.map(({ to }) => to)).toContain(ADMIN);
    expect(letters[0].body).toMatch(new RegExp(`^${MATCH_NAME}, gameweek 6, was abandoned\\. .*Only the replay counts\\.$`));
    for (const letter of letters) expect([letter.sender, letter.readAt]).toEqual([undefined, undefined]);

    // Said again, by the six-hourly read say, nothing more happens; read on in case the feed takes it back (#4825).
    expect(await t.mutation(calledByFeed, { fixtureCode: HULL_EVERTON, called: "abandoned" })).toBe("marked");
    await elapse(t, 0);
    expect(await runAt("tick", next + MINUTE_MS, liveRead(abandoned))).toBe(true);
    expect(await marksOf(t)).toHaveLength(1);
    expect(await lettersAbout(t, `${MATCH_NAME} was abandoned`)).toHaveLength(letters.length);
  });

  test("S05.70: an awarded match gives no points and its gameweek finishes, its score as given, the letter naming no replay", async () => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(awarded));

    // The goals played don't come to the score given, which is no fault in the read.
    expect((await ticks(t)).at(-1)?.outcome).toEqual({ ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: true }] });
    expect(await recordsOf(t)).toEqual([]);
    expect(await statusOfMatch(t)).toBe("locked");
    expect(await scoreOf(t)).toMatchObject({ state: "fullTime", homeGoals: 0, awayGoals: 3 });
    expect(await t.run((ctx) => gameweekEnd(ctx, (gameweek) => heldFixtures(ctx, gameweek), 6))).toMatchObject({ underWay: false });
    const [letter] = await lettersAbout(t, `${MATCH_NAME} was awarded`);
    expect(letter.body).toContain("It counts as never played.");
    expect(letter.body).not.toContain("replay");
  });

  test("S05.6: a match late stats first find abandoned is marked too, as over when it must have ended", async () => {
    await runAt("late", LEAGUE_KICKOFF + DAY_MS, liveRead(abandoned));
    const over = LEAGUE_KICKOFF + LIVE_WINDOW_MS;
    expect(await marksOf(t)).toMatchObject([{ fixtureCode: HULL_EVERTON, at: over }]);
    // Locked then too, so a season's load dates its gameweek by it and not by the read (S14.39).
    expect(await t.run((ctx) => ctx.db.query("matchStatsStatus").unique())).toMatchObject({ state: "locked", fullTimeAt: over, lockedAt: over });
  });

  test.each(UNMARKED)("S05.46: the admin's undo of an %s match stands over the next reads, its stats back, an abandoned one's score as its goals left it and an awarded one's as given", async (_, change, score) => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(change));
    const admin = await actingAs(t, ADMIN);
    await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });

    await runAt("tick", next + MINUTE_MS, liveRead(change));
    expect(await marksOf(t)).toEqual([]);
    expect(await scoreOf(t)).toMatchObject({ state: "fullTime", ...score });
    expect((await recordsOf(t)).find(({ playerCode }) => playerCode === HULL_SCORER)?.stats.goals_scored).toBe(2);
    expect(await statusOfMatch(t)).toBe("complete");
    // Its two dubious goals wait for the admin first (S24.22).
    await elapse(t, 3 * HOUR_MS);
    expect(await statusOfMatch(t)).toBe("locked");

    // Marked by him again, his newest say is what the feed's then agrees with.
    await admin.mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
    expect(await t.run((ctx) => ctx.db.query("abandonedMarksTakenBack").collect())).toEqual([]);
  });

  /** Abandoned at 1-0 in the first half: Kyogo's first goal, and nothing after it. */
  const stoppedEarly = (raw: RawFixture) => {
    abandoned(raw);
    raw.events = raw.events!.filter(({ minute }) => minute! <= 30);
    raw.periods = raw.periods!.slice(0, 1);
  };
  const RESULT = [WORKED_OUT.wins, WORKED_OUT.draws, WORKED_OUT.losses, WORKED_OUT.winningGoal];
  const HALF_TIME = [WORKED_OUT.cleanSheetHalfTime, WORKED_OUT.goalsConcededHalfTime];

  test.each([
    ["in the first half", stoppedEarly, { homeGoals: 1, awayGoals: 0 }, []],
    ["in the second half", abandoned, { homeGoals: 2, awayGoals: 1 }, HALF_TIME],
    ["in the second half and awarded", awarded, { homeGoals: 0, awayGoals: 3 }, HALF_TIME],
  ])("S05.46: unmarked, a match stopped %s gives its men no result or winning goal, and half-time's stats only once the second half began", async (_, change, score, given) => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(change));
    await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
    await runAt("late", next + LIVE_WINDOW_MS, liveRead(change));

    const starters = (await recordsOf(t)).filter(({ started }) => started);
    expect(starters.find(({ playerCode }) => playerCode === HULL_SCORER)?.stats).toMatchObject({ appearances: 1, minutes: 67 });
    expect(await scoreOf(t)).toMatchObject({ state: "fullTime", ...score });
    for (const { stats } of starters) expect([...RESULT, ...HALF_TIME].filter((stat) => stat in stats)).toEqual(given);
  });

  /** The six-hourly read gives the match a new date, `days` on, and says so. */
  async function replayedIn(days: number): Promise<number> {
    const kickoff = LEAGUE_KICKOFF + days * DAY_MS;
    await t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, { kickoff }));
    await t.mutation(internal.match.abandonedMatches.takeBackForReplays, {});
    await elapse(t, 0);
    return kickoff;
  }

  test("S05.7: a new date takes the feed's mark off with no letter, and the replay is read live and counts", async () => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(abandoned));
    await t.mutation(internal.match.abandonedMatches.takeBackForReplays, {});
    expect(await marksOf(t)).toHaveLength(1);

    const replay = await replayedIn(3);
    expect(await marksOf(t)).toEqual([]);
    expect(await statusOfMatch(t)).toBeNull();
    // Still called abandoned before it kicks off again, it isn't marked.
    expect(await t.mutation(calledByFeed, { fixtureCode: HULL_EVERTON, called: "abandoned" })).toBe("left");
    expect(await lettersAbout(t, unabandonedSubject(MATCH_NAME))).toEqual([]);

    await runAt("tick", replay + HOUR_MS, liveRead());
    expect(await recordsOf(t)).not.toEqual([]);
    await runAt("tick", replay + 2 * HOUR_MS, fullTimeRead());
    expect(await statusOfMatch(t)).toBe("complete");
  });

  const overridesIn = () => t.run((ctx) => ctx.db.query("pointsOverrides").collect());
  const storedScores = () => t.run((ctx) => ctx.db.query("finalScores").collect());
  const gameweekSix = () => t.run((ctx) => gameweekEnd(ctx, (gameweek) => heldFixtures(ctx, gameweek), 6));

  test.each(UNMARKED)("S05.7 S05.46: an %s match the admin counted as played is one to come once it has a new date: its first game's stats and overrides go, and its gameweek waits for the replay, read live", async (_, change) => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(change));
    await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
    await runAt("tick", next + MINUTE_MS, liveRead(change));
    // Its two dubious goals wait for the admin first (S24.22).
    await elapse(t, 3 * HOUR_MS);
    expect(await statusOfMatch(t)).toBe("locked");
    await clockRunsTo(t, Date.now()); // The lock asks each league to store, a job after a job.
    expect(await storedScores()).not.toEqual([]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.table.pointsOverrides.override, { leagueId: league.leagueId, fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, points: 12, reason: "A goal the feed missed" });
    // With no new date yet, it goes on counting.
    await t.mutation(internal.match.abandonedMatches.takeBackForReplays, {});
    expect(await recordsOf(t)).not.toEqual([]);
    expect(await overridesIn()).toHaveLength(1);

    const replay = await replayedIn(3);
    expect(await statusOfMatch(t)).toBeNull();
    expect(await scoreOf(t)).toMatchObject({ state: "upcoming", homeGoals: null, awayGoals: null });
    expect([await recordsOf(t), await overridesIn(), await storedScores()]).toEqual([[], [], []]);
    expect(await gameweekSix()).toEqual({ underWay: true });
    expect(await t.run((ctx) => ctx.db.query("abandonedMarksTakenBack").collect())).toEqual([]);

    expect(await runAt("tick", replay + HOUR_MS, liveRead())).toBe(true);
    expect(await recordsOf(t)).not.toEqual([]);
    expect(await scoreOf(t)).toMatchObject({ state: "live" });
    await runAt("tick", replay + 2 * HOUR_MS, fullTimeRead());
    expect(await statusOfMatch(t)).toBe("complete");
    expect(await gameweekSix()).toEqual({ underWay: false, endedAt: replay + 2 * HOUR_MS });
  });

  test.each(UNMARKED)("S05.7 S05.54: an %s match still marked, given a new date in its gameweek, opens it again: no score of it stands, nor the points stored without it", async (_, change) => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(change));
    expect(await storedScores()).not.toEqual([]);

    await replayedIn(3);
    expect(await scoreOf(t)).toMatchObject({ state: "upcoming", homeGoals: null, awayGoals: null });
    expect(await gameweekSix()).toEqual({ underWay: true });
    expect(await storedScores()).toEqual([]);
  });

  test("S05.7 S24.22: a new date takes the admin's own mark off as it takes the feed's, and the replay is read live, its unclear assists waiting for him", async () => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    vi.setSystemTime(next);
    await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
    expect(await marksOf(t)).toMatchObject([{ by: ADMIN }]);

    const replay = await replayedIn(3);
    expect(await marksOf(t)).toEqual([]);
    expect(await statusOfMatch(t)).toBeNull();
    expect(await runAt("tick", replay + HOUR_MS, liveRead())).toBe(true);
    expect(await recordsOf(t)).not.toEqual([]);
    expect((await t.run((ctx) => ctx.db.query("dubiousGoals").collect())).some(({ waiting }) => waiting)).toBe(true);
  });

  test("S05.46: a mark taken off a match still being played has its next live tick write its men's stats, none of them auto-subbed, and its full time is the read that sees it", async () => {
    await runAt("tick", LEAGUE_LIVE_READ - 10 * MINUTE_MS, liveRead());
    vi.setSystemTime(LEAGUE_LIVE_READ - 5 * MINUTE_MS);
    const admin = await actingAs(t, ADMIN);
    await admin.mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
    await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
    expect(await statusOfMatch(t)).toBeNull();

    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    expect(await recordsOf(t)).not.toEqual([]);
    const { team } = await annsScoredGame(league);
    const scorer = slotOf(team, HULL_SCORER);
    expect([scorer.counts, scorer.autoSub]).toEqual([true, null]);
    expect(scorer.points).not.toBeNull();

    const fullTime = LEAGUE_LIVE_READ + HOUR_MS;
    await runAt("tick", fullTime, fullTimeRead());
    expect(await t.run((ctx) => ctx.db.query("matchStatsStatus").unique())).toMatchObject({ state: "complete", fullTimeAt: fullTime });
  });

  test("S05.7 S10.13: a match to be replayed loses its first game's points lines, commentary, team stats, line-ups and the figures the admin set by hand in it, so its page names nobody", async () => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    await runAt("tick", next, liveRead(abandoned));
    const HAND_SET_ASSISTS = 5;
    // The read gives no team stats or team sheets, so these stand in for one that did.
    const side = { shots: 9, shotsOnTarget: 4, possession: 50, corners: 3, yellowCards: 1, redCards: 0 };
    await t.run(async (ctx) => {
      await ctx.db.insert("matchTeamStats", { fixtureCode: HULL_EVERTON, home: side, away: side });
      await ctx.db.insert("matchTeamSheets", { fixtureCode: HULL_EVERTON, men: [{ playerCode: HULL_SCORER, started: true }] });
      await ctx.db.insert("thresholdStepReads", { fixtureCode: HULL_EVERTON, minute: 58, steps: [{ playerCode: HULL_SCORER, stat: "key_passes", from: 2, to: 3, minutes: 58 }] });
      await ctx.db.insert("matchStatEdits", { fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, stat: "assists", value: HAND_SET_ASSISTS, by: ADMIN, at: next });
    });
    const tables = ["thresholdStepReads", "matchCommentary", "commentaryChunks", "matchTeamStats", "matchStatEdits", "matchTeamSheets"] as const;
    const leftOf = (table: (typeof tables)[number]) => t.run((ctx) => ctx.db.query(table).collect());
    for (const table of tables) expect(await leftOf(table), table).not.toEqual([]);

    const replay = await replayedIn(3);
    for (const table of tables) expect(await leftOf(table), table).toEqual([]);
    expect((await matchAs(league, ANN))?.men).toEqual([]);
    await runAt("tick", replay + HOUR_MS, liveRead());
    expect((await recordsOf(t)).find(({ playerCode }) => playerCode === HULL_SCORER)?.stats.assists).not.toBe(HAND_SET_ASSISTS);
  });

  test("S05.46: the admin's undo in the first game doesn't stop the replay being marked, and his undo of that one holds in its turn", async () => {
    await runAt("tick", LEAGUE_LIVE_READ, liveRead());
    vi.setSystemTime(next);
    const admin = await actingAs(t, ADMIN);
    await admin.mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
    await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
    const replay = await replayedIn(3);
    vi.setSystemTime(replay + HOUR_MS);
    expect(await t.mutation(calledByFeed, { fixtureCode: HULL_EVERTON, called: "abandoned" })).toBe("marked");
    await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
    expect(await t.mutation(calledByFeed, { fixtureCode: HULL_EVERTON, called: "abandoned" })).toBe("kept");
  });
});

describe("the six-hourly read", () => {
  useSportmonks();
  const GAMEWEEK = 12;
  const end = (t: TestConvex) => t.run((ctx) => gameweekEnd(ctx, (gameweek) => heldFixtures(ctx, gameweek), GAMEWEEK));
  /** The Premier League's season with the Old Firm at full time, `match` changed by `change`. */
  const season = (match: number, change: (raw: RawFixture) => void) => {
    const payloads = sportmonksSeason();
    const matches = payloads.schedule.flatMap((stage) => stage.rounds ?? []).flatMap((round) => round.fixtures ?? []);
    matches.find(({ id }) => id === SM.oldFirm)!.state_id = SM_STATE.fullTime;
    change(matches.find(({ id }) => id === match)!);
    return payloads;
  };
  const kickoffIn = (t: TestConvex, code: number) => t.run(async (ctx) => (await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", code + PL_SHIFT)).unique())!);

  test("S05.4 S05.54: a postponed match, its old date still sent, leaves its gameweek, which is then over; a new date in it puts it back", async () => {
    const t = freshConvex();
    await premierLeagueOn(t);
    await sync(t, { premierLeague: season(SM.heartsCeltic, () => {}) });
    expect(await end(t)).toEqual({ underWay: true });
    const { kickoff } = await kickoffIn(t, SM.heartsCeltic);
    expect(kickoff).not.toBeNull();

    await sync(t, { premierLeague: season(SM.heartsCeltic, (raw) => void (raw.state_id = SM_STATE.postponed)) });
    expect(await kickoffIn(t, SM.heartsCeltic)).toMatchObject({ kickoff: null, gameweek: null });
    expect(await end(t)).toMatchObject({ underWay: false });

    const later = kickoff! + DAY_MS;
    await sync(t, {
      premierLeague: season(SM.heartsCeltic, (raw) => {
        raw.starting_at = new Date(later).toISOString().slice(0, 19).replace("T", " ");
        raw.starting_at_timestamp = later / SECOND_MS;
      }),
    });
    expect(await kickoffIn(t, SM.heartsCeltic)).toMatchObject({ kickoff: later, gameweek: GAMEWEEK });
    expect(await end(t)).toEqual({ underWay: true });
  });

  test("S05.6 S05.70: it marks a Premier League match called abandoned or awarded, never the Scottish one", async () => {
    const t = freshConvex();
    await premierLeagueOn(t);
    const called = season(SM.oldFirm, abandoned);
    await sync(t, { season: season(SM.oldFirm, abandoned), premierLeague: called });
    expect((await syncs(t)).map(({ outcome }) => outcome.ok)).toEqual([true, true]);
    expect((await marksOf(t)).map(({ fixtureCode, by, at }) => ({ fixtureCode, by, at }))).toEqual([{ fixtureCode: SM.oldFirm + PL_SHIFT, by: undefined, at: LIVE_NOW }]);
  });

  test.each(UNMARKED)("S05.46: once the admin takes the mark off an %s match, the live read and this one agree on its score", async (_, change, score) => {
    vi.stubEnv("ADMIN_EMAIL", ADMIN);
    const t = freshConvex();
    const fixtureCode = SM.oldFirm + PL_SHIFT;
    const premierLeague = season(SM.oldFirm, change);
    const held = () => t.run((ctx) => ctx.db.query("matchScores").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode)).unique());
    await premierLeagueOn(t);
    await sync(t, { premierLeague });
    await elapse(t, 0);
    await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.unmark, { fixtureCode });

    vi.advanceTimersByTime(MINUTE_MS);
    const [scottish] = fullTimeRead().data;
    stubSportmonks(async () => Response.json({ data: [scottish, { ...liveRead(change).data[0], id: fixtureCode }] }));
    await t.action(internal.football.feed.sportmonksLive.tick, {});
    expect(await held()).toMatchObject({ state: "fullTime", ...score });

    vi.advanceTimersByTime(6 * HOUR_MS);
    await sync(t, { premierLeague });
    expect((await syncs(t)).at(-1)?.outcome.ok).toBe(true);
    expect(await held()).toMatchObject({ state: "fullTime", ...score });
  });
});
