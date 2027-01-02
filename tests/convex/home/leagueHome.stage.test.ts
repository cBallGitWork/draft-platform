import { describe, expect, test, vi } from "vitest";
import { leagueDeadlineOf } from "../../../convex/gameweeks/leagueDeadlines";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { EVERTON_CLUB, HULL_CITY } from "../../support/convex/matchStats.harness";
import { MADE_UP_CODES } from "../../support/convex/test.harness";
import { draftStarted, SHORT_PICK_MS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { fullTimeRecords, lockMatch } from "../../support/convex/gameweekScoresMatch.harness";
import { DEADLINE, GAMEWEEK, LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague } from "../../support/convex/leagues.harness";
import { leagueHomeOf } from "../../support/convex/screenReads.harness";

// Where league home says the season stands, for the deadline strip's first box (spec/12, S12.22;
// #2674): the draft and its start until the draft is over, then the season, then over once the last
// gameweek the league plays is final, in total points too (Craig, 19 Nov 2026, on #2716).

/** The stage as the commissioner reads it: he runs no team, so the scores league's own panels, whose
 *  clubs it doesn't hold, aren't read. */
const stageOf = async ({ t, leagueId }: Pick<ScoresLeague, "t" | "leagueId">) => (await leagueHomeOf(await actingAs(t, COMMISSIONER), leagueId, Date.now())).stage;

describe("S12.22 the stage league home reads", () => {
  test("before the draft, the draft with no start until the commissioner sets one, then its start", async () => {
    const league = await freshLeague({ managers: [ANN] });
    expect(await stageOf(league)).toEqual({ kind: "draft", startsAt: null });

    const startsAt = Date.now() + DAY_MS;
    await league.t.run(async (ctx) => {
      await ctx.db.insert("drafts", { leagueId: league.leagueId, startsAt });
    });
    expect(await stageOf(league)).toEqual({ kind: "draft", startsAt });
  });

  // Craig, 10 Dec 2026, on #2717: "Skip the Draft box when the league has no draft row and at least
  // one of its teams already holds players. A league with no draft row and empty squads keeps
  // 'Draft —'."
  test("with no draft row, a league whose squads were filled without one, as one moved from Fantrax, skips to the season", async () => {
    const league = await scoresLeague();
    expect(await league.t.run((ctx) => ctx.db.query("drafts").first())).toBeNull();
    expect((await stageOf(league)).kind).toBe("season");
  });

  test("with no draft row and every squad empty, the draft with no start", async () => {
    const league = await scoresLeague();
    await league.t.run(async (ctx) => {
      for (const { _id } of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", _id);
    });
    expect(await stageOf(league)).toEqual({ kind: "draft", startsAt: null });
  });

  test("S12.22 while the draft is live, the draft live, never the time it started", async () => {
    const league = await freshLeague({ managers: [ANN] });
    await draftStarted(league.t, league.leagueId, league.teams, 15);
    expect(await stageOf(league)).toEqual({ kind: "drafting", state: "live" });
  });

  /** The live draft's clock set to `clock`, as draftClock.ts writes it. */
  async function withClock(clock: { closing?: true; paused?: { at: number; pickSeconds: number } }) {
    const league = await freshLeague({ managers: [ANN] });
    await draftStarted(league.t, league.leagueId, league.teams, 15);
    await league.t.run(async (ctx) => {
      const draft = (await ctx.db.query("drafts").unique())!;
      await ctx.db.patch("drafts", draft._id, { clock: { pick: 1, startsAt: Date.now(), endsAt: Date.now() + SHORT_PICK_MS, ...clock } });
    });
    return league;
  }

  const paused = () => ({ at: Date.now(), pickSeconds: SHORT_PICK_SECONDS });

  test("S12.22 while the commissioner has the draft paused, the draft paused", async () => {
    expect(await stageOf(await withClock({ paused: paused() }))).toEqual({ kind: "drafting", state: "paused" });
  });

  test("S12.22 in the 10 seconds after the last pick, the draft ending, or paused while he pauses it", async () => {
    expect(await stageOf(await withClock({ closing: true }))).toEqual({ kind: "drafting", state: "ending" });
    expect(await stageOf(await withClock({ closing: true, paused: paused() }))).toEqual({ kind: "drafting", state: "paused" });
  });

  /** The scores league with its draft over and gameweek 6 the last it plays, at its kickoff. */
  async function endingAtSix(): Promise<ScoresLeague> {
    const league = await scoresLeague();
    await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam]);
    await league.t.run(async (ctx) => {
      await ctx.db.patch("leagues", league.leagueId, { unusedGameweeks: Array.from({ length: 38 - GAMEWEEK }, (_, i) => GAMEWEEK + 1 + i) });
    });
    vi.setSystemTime(LEAGUE_KICKOFF);
    return league;
  }

  /** `endingAtSix` played as total points, so no head-to-head is drawn. */
  async function totalPointsEndingAtSix(): Promise<ScoresLeague> {
    const league = await endingAtSix();
    await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
    return league;
  }

  test("in its last gameweek, the season while a score may still move", async () => {
    const league = await endingAtSix();
    expect(await stageOf(league)).toEqual({ kind: "season", gameweek: GAMEWEEK });
  });

  test("once its last gameweek is final, over", async () => {
    const league = await endingAtSix();
    await fullTimeRecords(league);
    await lockMatch(league);
    expect(await stageOf(league)).toEqual({ kind: "over" });
  });

  test("in total points, the season with the gameweek begun and its deadline, though no head-to-head is drawn", async () => {
    const league = await totalPointsEndingAtSix();
    const home = await leagueHomeOf(await actingAs(league.t, COMMISSIONER), league.leagueId, Date.now());
    expect(home.thisGameweek).toBeNull();
    expect(home.stage).toEqual({ kind: "season", gameweek: GAMEWEEK });
    expect(home.deadline).toBe(DEADLINE);
  });

  test("in total points, over once its last gameweek is final", async () => {
    const league = await totalPointsEndingAtSix();
    await fullTimeRecords(league);
    await lockMatch(league);
    expect(await stageOf(league)).toEqual({ kind: "over" });
  });

  // The first box's next deadline (Craig, 19 Nov 2026, on #2694: "The next deadline, with countdown").
  const homeOf = async ({ t, leagueId }: Pick<ScoresLeague, "t" | "leagueId">) => leagueHomeOf(await actingAs(t, COMMISSIONER), leagueId, Date.now());

  test("the following gameweek's league deadline, to count down to once this one's has passed", async () => {
    const league = await scoresLeague();
    await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam]);
    const home = await homeOf(league);
    const following = home.thisGameweek!.gameweek + 1;
    const deadline = await league.t.run(async (ctx) => (await leagueDeadlineOf(ctx, league.leagueId))(following));
    expect(home.nextDeadline).toEqual({ gameweek: following, deadline });
  });

  test("in total points too, the next gameweek it scores, though no head-to-head is drawn", async () => {
    const league = await scoresLeague();
    await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam]);
    await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
    const home = await homeOf(league);
    expect(home.thisGameweek).toBeNull();
    if (home.stage.kind !== "season" || home.stage.gameweek === null) throw new Error("expected the season with a gameweek");
    const following = home.stage.gameweek + 1;
    const deadline = await league.t.run(async (ctx) => (await leagueDeadlineOf(ctx, league.leagueId))(following));
    expect(home.nextDeadline).toEqual({ gameweek: following, deadline });
  });

  test("S12.22 S13.16 with the following gameweek unticked, its deadline, then the next played one's once it passes", async () => {
    const league = await scoresLeague();
    await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam]);
    // Gameweek 6 has begun; 7, a week on, is unticked; 8 is a week after that.
    const [unticked, played] = [GAMEWEEK + 1, GAMEWEEK + 2];
    const deadlineIn = (gameweek: number) => DEADLINE + (gameweek - GAMEWEEK) * WEEK_MS;
    await league.t.run(async (ctx) => {
      await ctx.db.patch("leagues", league.leagueId, { unusedGameweeks: [unticked] });
      for (const gameweek of [unticked, played]) {
        await ctx.db.insert("fixtures", { fixtureId: MADE_UP_CODES + gameweek, gameweek, homeClubId: HULL_CITY.clubId, awayClubId: EVERTON_CLUB.clubId, kickoff: LEAGUE_KICKOFF + (gameweek - GAMEWEEK) * WEEK_MS });
      }
    });
    const caller = await actingAs(league.t, COMMISSIONER);
    const before = await leagueHomeOf(caller, league.leagueId, DEADLINE + DAY_MS);
    expect(before.thisGameweek?.gameweek).toBe(GAMEWEEK);
    expect(before.nextDeadline).toEqual({ gameweek: unticked, deadline: deadlineIn(unticked) });
    const after = await leagueHomeOf(caller, league.leagueId, deadlineIn(unticked) + DAY_MS);
    expect(after.thisGameweek?.gameweek).toBe(GAMEWEEK);
    expect(after.nextDeadline).toEqual({ gameweek: played, deadline: deadlineIn(played) });
  });

  // Gameweek 6 has begun and scoring starts in 8: 7 and 8 each kick off a week after the one before.
  async function scoringFromEight({ untickSeven = false, totalPoints = false } = {}) {
    const league = await scoresLeague();
    await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam]);
    const [skipped, first] = [GAMEWEEK + 1, GAMEWEEK + 2];
    await league.t.run(async (ctx) => {
      await ctx.db.patch("leagues", league.leagueId, { scoringStart: first, ...(untickSeven ? { unusedGameweeks: [skipped] } : {}) });
      for (const gameweek of [skipped, first]) {
        await ctx.db.insert("fixtures", { fixtureId: MADE_UP_CODES + gameweek, gameweek, homeClubId: HULL_CITY.clubId, awayClubId: EVERTON_CLUB.clubId, kickoff: LEAGUE_KICKOFF + (gameweek - GAMEWEEK) * WEEK_MS });
      }
    });
    if (totalPoints) await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
    return { league, skipped, first };
  }
  const deadlineIn = (gameweek: number) => DEADLINE + (gameweek - GAMEWEEK) * WEEK_MS;

  test.each([
    { case: "", options: {} },
    { case: " with that gameweek unticked", options: { untickSeven: true } },
    { case: " in total points", options: { totalPoints: true } },
  ])("S12.22 S13.16 before the first scored gameweek has begun, the deadline of the one before it to come first$case, then the first scored one's", async ({ options }) => {
    const { league, skipped, first } = await scoringFromEight(options);
    const caller = await actingAs(league.t, COMMISSIONER);
    const before = await leagueHomeOf(caller, league.leagueId, DEADLINE + DAY_MS);
    expect(before.stage).toEqual({ kind: "season", gameweek: first });
    expect(before.nextDeadline).toEqual({ gameweek: skipped, deadline: deadlineIn(skipped) });
    const after = await leagueHomeOf(caller, league.leagueId, deadlineIn(skipped) + DAY_MS);
    expect(after.stage).toEqual({ kind: "season", gameweek: first });
    expect(after.deadline).toBe(deadlineIn(first));
    expect(after.nextDeadline?.gameweek).toBeGreaterThan(first);
  });

  test("in the last gameweek the league plays, no next deadline", async () => {
    const league = await scoresLeague();
    await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam]);
    const { thisGameweek } = await homeOf(league);
    await league.t.run(async (ctx) => {
      await ctx.db.patch("leagues", league.leagueId, { unusedGameweeks: Array.from({ length: 38 - thisGameweek!.gameweek }, (_, i) => thisGameweek!.gameweek + 1 + i) });
    });
    const home = await homeOf(league);
    expect(home.thisGameweek?.gameweek).toBe(thisGameweek!.gameweek);
    expect(home.nextDeadline).toBeNull();
  });
});
