import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { pickFirstLineupAgain } from "../../../convex/lineup/lineups";
import { refusals } from "../../../convex/shared/leagueAccess";
import { unheldPlayerWords } from "../../../convex/football/clubs/players";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { answerAt } from "../../../convex/gameweeks/hourAnswers";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { clockHourOf } from "../../../convex/home/homeAt";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { HELD_FIRST_RULES, KICKS_OFF_IN, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { COMMISSIONER, actingAs, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { UNHELD } from "../../support/convex/footballRows.harness";
import { availabilityIs, BENCH_POSITION, FOUR_FOUR_TWO, holdSquad, leavesLeague, nameOf, NEXT, SQUAD, STARTER_POSITIONS } from "../../support/convex/lineupSquad.harness";
import { playableRatings, ratedRoles } from "../../../convex/stars/stars";
import { NO_DATA } from "../../../convex/shared/starsShape";
import type { Position } from "../../../convex/positions/positionTables";
import { movedToFullBack } from "../../support/convex/positionStarts.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { FIRST_RUNS } from "../../../convex/scoring/draftedRoleRuns";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_ROLE_OWN_STATS } from "../../../convex/scoring/draftedRoleAdjustments";
import { instructionPointsOf } from "../../../convex/lineup/instructionsWords";
import { tacticsOf } from "../../support/convex/screenReads.harness";

// What My team's Tactics tab is set from (#14): the gameweek a save now is from, its league
// deadline, the league's area limits and presets in it, the squad with each player's positions,
// and the lineup held for it.

/** A player with no counted match yet: "—" for every role whose slot he can stand in (#11, #5058). */
const noStarsYet = (positions: readonly Position[]) =>
  playableRatings(
    positions,
    ratedRoles(positions).map(({ area, role }) => ({ area, role, stars: NO_DATA })),
  );
const CLUB = { code: 1, name: "Arsenal", shortName: "ARS" };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  // The club holdSquad puts every player at.
  await t.run((ctx) => ctx.db.insert("clubs", CLUB));
  await holdSquad(t, leagueId, annsTeam);
});

const tacticsAs = async (email: string) => tacticsOf(await actingAs(t, email), leagueId);
/** The next gameweek's kickoff, as holdGameweeks sets it, less the first rules' deadline. */
const nextDeadline = () => Date.now() + KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS;

describe("the lineup to set", () => {
  test("is the next gameweek's, with its league deadline, the league's limits and presets, and the squad", async () => {
    const deadline = nextDeadline();
    const tactics = await tacticsAs(ANN);

    expect(tactics).toMatchObject({
      kind: "open",
      gameweek: NEXT,
      deadline,
      areaLimits: HELD_FIRST_RULES.areaLimits,
      presets: HELD_FIRST_RULES.presets,
      // The lineup it got with its squad: its first, picked from the squad (spec/05, #637, #1040).
      lineup: { fromGameweek: NEXT, starters: FOUR_FOUR_TWO.starters, bench: FOUR_FOUR_TWO.bench },
      // What the league plays, for the role parts: everything, as every league today (#1582).
      mode: gameModeOf(HELD_FIRST_RULES),
    });
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    expect(tactics.squad).toEqual(
      SQUAD.map((code) => ({ playerCode: code, name: nameOf(code), clubShortName: CLUB.shortName, clubName: CLUB.name, clubCode: CLUB.code, unheld: false, gone: false, positions: STARTER_POSITIONS.get(code) ?? [BENCH_POSITION], flagged: [], number: null, stars: noStarsYet(STARTER_POSITIONS.get(code) ?? [BENCH_POSITION]), availability: "available", availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null, notPlaying: false })),
    );
  });

  // S05.8
  test("sends the roles' runs the site's scoring set holds in the gameweek, none while it holds none", async () => {
    const before = await tacticsAs(ANN);
    expect(before.kind === "open" && before.runs).toEqual([]);
    await t.run((ctx) => holdSiteScoring(ctx, { scoring: { ...FIRST_SCORING, runs: [...FIRST_RUNS] }, kind: "fix" }));
    const after = await tacticsAs(ANN);
    expect(after.kind === "open" && after.runs).toEqual(FIRST_RUNS);
  });

  test("S05.84 sends each instruction's points the site's scoring set holds in the gameweek, none while it scores none", async () => {
    const before = await tacticsAs(ANN);
    expect(before.kind === "open" && before.instructionPoints).toEqual([]);
    const scoring = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], instructions: [...FIRST_INSTRUCTION_SCORING] };
    await t.run((ctx) => holdSiteScoring(ctx, { scoring, kind: "fix" }));
    const after = await tacticsAs(ANN);
    expect(after.kind === "open" && after.instructionPoints).toEqual(instructionPointsOf(scoring));
  });

  test("keeps a squad player the football sync doesn't hold, saying so in place of his name (#323)", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerCode: UNHELD }));
    const tactics = await tacticsAs(ANN);
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    expect(tactics.squad.at(-1)).toEqual({ playerCode: UNHELD, name: unheldPlayerWords(UNHELD), clubShortName: null, clubName: null, clubCode: null, unheld: true, gone: false, positions: [], flagged: [], number: null, stars: [], availability: null, availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null, notPlaying: false });
    expect(tactics.squad).toHaveLength(SQUAD.length + 1);
  });

  test("S12.4: sends that a player has left the Premier League, for him to show as left and Best XI to leave out (#4402)", async () => {
    const [keeper, other] = FOUR_FOUR_TWO.starters;
    await leavesLeague(t, keeper.playerCode);
    const tactics = await tacticsAs(ANN);
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    expect(tactics.squad.find((member) => member.playerCode === keeper.playerCode)).toMatchObject({ gone: true });
    expect(tactics.squad.find((member) => member.playerCode === other.playerCode)).toMatchObject({ gone: false });
  });

  test("sends each player's positions flagged by a run elsewhere, with its length, for the mark after his name (#23)", async () => {
    const [benched] = FOUR_FOUR_TWO.bench;
    await t.run(async (ctx) => {
      const row = await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", benched)).unique();
      await ctx.db.patch("playerPositions", row!._id, { starts: movedToFullBack(3), approved: ["CB", "FB"], set: [] });
    });
    const tactics = await tacticsAs(ANN);
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    expect(tactics.squad.find((member) => member.playerCode === benched)).toMatchObject({ positions: ["CB", "FB"], flagged: [{ position: "CB", startsElsewhere: 3 }] });
  });

  test("sends each player's stars, which pick the role his first lineup puts him on (#11)", async () => {
    const [keeper] = FOUR_FOUR_TWO.starters;
    const ratings = [
      { area: "goalkeeper" as const, role: "shotStopper", perMatch: 2, stars: 2 },
      { area: "goalkeeper" as const, role: "sweeperKeeper", perMatch: 3, stars: 4.5 },
    ];
    // His stars held before his squad's first lineup is picked.
    await t.run(async (ctx) => {
      await ctx.db.insert("playerRoleStars", { playerCode: keeper.playerCode, matches: 3, ratings });
      for (const row of await ctx.db.query("lineups").collect()) await ctx.db.delete("lineups", row._id);
      await pickFirstLineupAgain(ctx, leagueId, annsTeam);
    });

    const tactics = await tacticsAs(ANN);
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    expect(tactics.squad.find((member) => member.playerCode === keeper.playerCode)?.stars).toEqual(ratings.map(({ area, role, stars }) => ({ area, role, stars })));
    expect(tactics.lineup.starters[0]).toEqual({ ...keeper, role: "sweeperKeeper" });
  });

  test("sends each player's availability, the admin's over the feed's, which Quick Pick reads (#849)", async () => {
    const [keeper, back] = FOUR_FOUR_TWO.starters;
    await t.run(async (ctx) => {
      const row = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", keeper.playerCode)).unique();
      await ctx.db.patch("players", row!._id, { availability: "doubtful" });
      await ctx.db.insert("availabilitySettings", { code: back.playerCode, availability: "out" });
    });
    const tactics = await tacticsAs(ANN);
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    const availabilityOf = (code: number) => tactics.squad.find((member) => member.playerCode === code)?.availability;
    expect([availabilityOf(keeper.playerCode), availabilityOf(back.playerCode)]).toEqual(["doubtful", "out"]);
  });

  test("S12.8: sends why each flagged player may miss out, injured, suspended or doubtful by the admin, for the Lineup check (#1976)", async () => {
    const [keeper, back, midfielder] = FOUR_FOUR_TWO.starters;
    await availabilityIs(t, keeper.playerCode, "out", "Hamstring Injury - Expected back 22 Nov"); // one-home-ok: a reason the feed sends, not the preview's
    await availabilityIs(t, back.playerCode, "out", "Red Card Suspension");
    await t.run((ctx) => ctx.db.insert("availabilitySettings", { code: midfielder.playerCode, availability: "doubtful" }));
    const tactics = await tacticsAs(ANN);
    if (tactics.kind !== "open") throw new Error("expected an open gameweek");
    expect(tactics.squad.filter(({ availability }) => availability !== "available").map(({ playerCode, availability, availabilityReason }) => [playerCode, availability, availabilityReason])).toEqual([
      [keeper.playerCode, "out", "Hamstring Injury - Expected back 22 Nov"], // one-home-ok: as above
      [back.playerCode, "out", "Red Card Suspension"],
      [midfielder.playerCode, "doubtful", null],
    ]);
  });

  test("holds the lineup the manager saved", async () => {
    const ann = await actingAs(t, ANN);
    await ann.mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...FOUR_FOUR_TWO.starters], bench: [...FOUR_FOUR_TWO.bench] } });

    expect(await tacticsAs(ANN)).toMatchObject({ lineup: { fromGameweek: NEXT, starters: FOUR_FOUR_TWO.starters, bench: FOUR_FOUR_TWO.bench } });
  });

  test("S05.55: hands on the mark of the save the lineup was last left by, new with each save", async () => {
    const ann = await actingAs(t, ANN);
    const markOf = async () => {
      const tactics = await tacticsAs(ANN);
      if (tactics.kind !== "open") throw new Error("expected an open gameweek");
      return tactics.lineupEdit;
    };
    const save = (seen: string | undefined) =>
      ann.mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...FOUR_FOUR_TWO.starters], bench: [...FOUR_FOUR_TWO.bench] }, basedOn: { tab: "tab", ...(seen !== undefined && { seen }) } });
    // The squad's first lineup, already marked as written by no tab.
    const picked = await markOf();
    await save(picked);
    const first = await markOf();
    await save(first);
    const second = await markOf();
    expect([picked, first, second]).toEqual([expect.stringMatching(/^:/), expect.stringMatching(/^tab:/), expect.stringMatching(/^tab:/)]);
    expect(second).not.toBe(first);
  });

  test("moves on to the gameweek after once the deadline passes, counting down to that one's", async () => {
    const deadline = nextDeadline();
    vi.advanceTimersByTime(deadline - Date.now());
    expect(await tacticsAs(ANN)).toMatchObject({ gameweek: NEXT + 1, deadline: deadline + WEEK_MS });
  });

  test("counts down to the league's recorded deadline for its gameweek once one is recorded", async () => {
    const recorded = nextDeadline() - MINUTE_MS;
    vi.advanceTimersByTime(recorded - Date.now() - MINUTE_MS);
    await t.run(async (ctx) => {
      await ctx.db.insert("passedDeadlines", { leagueId, gameweek: NEXT, deadline: recorded, recordedAt: Date.now() });
    });
    // deadlineRecorder.ts writes the row once the deadline passes; here it is ahead of the clock
    // asked, so the gameweek is still open and the recorded time is the one counted down to.
    expect(await tacticsAs(ANN)).toMatchObject({ gameweek: NEXT, deadline: recorded });
  });
});

describe("the hour's read (#2008)", () => {
  /** What `ofMyTeam` sends for the hour holding `moment`, each answer as its start and gameweek. */
  const hourOf = async (moment: number) => {
    const hour = clockHourOf(moment);
    const answers = await (await actingAs(t, ANN)).query(api.lineup.tactics.ofMyTeam, { leagueId, hour });
    return { hour, answers, turns: answers.map(({ from, tactics }) => [from, tactics.kind === "open" ? tactics.gameweek : tactics.kind]) };
  };

  test("S05.25 with the deadline inside the hour, sends the gameweek to set from its start and the next from the deadline's minute", async () => {
    const deadline = nextDeadline();
    const { hour, answers, turns } = await hourOf(deadline);
    expect(deadline).toBeGreaterThan(hour);
    expect(turns).toEqual([
      [hour, NEXT],
      [deadline, NEXT + 1],
    ]);
    expect(answerAt(answers, deadline - MINUTE_MS)?.tactics).toMatchObject({ gameweek: NEXT, deadline });
    expect(answerAt(answers, deadline)?.tactics).toMatchObject({ gameweek: NEXT + 1, deadline: deadline + WEEK_MS });
  });

  test("S05.25 sends one answer for an hour with no deadline in it", async () => {
    const { hour, turns } = await hourOf(nextDeadline() - HOUR_MS);
    expect(turns).toEqual([[hour, NEXT]]);
  });

  test("S05.25 sends one answer when the deadline inside the hour leaves no lineup to set either side of it", async () => {
    // The league's season ends before NEXT, so the hour holding NEXT's deadline has none to set
    // at its start or after it: the deadline's turn changes nothing and is dropped.
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { unusedGameweeks: seasonGameweeks(PL_GAMEWEEKS).filter((gameweek) => gameweek >= NEXT) }));
    const { hour, turns } = await hourOf(nextDeadline());
    expect(turns).toEqual([[hour, "seasonOver"]]);
  });
});

describe("no lineup to set", () => {
  test("once every gameweek has begun", async () => {
    vi.advanceTimersByTime((PL_GAMEWEEKS - NEXT + 1) * WEEK_MS);
    expect(await tacticsAs(ANN)).toEqual({ kind: "seasonOver" });
  });

  test("is refused to someone who runs no team in the league", async () => {
    await expectRefused(tacticsAs(COMMISSIONER), refusals.runsNoTeam);
  });
});
