import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { changeRulesTo, giveDeadlineRule, holdGameweeks, KICKS_OFF_IN, moveFplDeadline, playUpTo, setUsed, storeWithBye } from "../../support/convex/leagueRules.harness";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { seasonRules } from "../../../convex/rules/rulesHistory";
import { standingsOf } from "../../../convex/table/leagueTable";
import { expectRefused } from "../../support/convex/test.harness";
import { MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { ADMIN, actingAs, addManagers, adminCreatesLeague, COMMISSIONER, OUTSIDER, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, CAT, DAN, freshLeague } from "../../support/convex/leagues.harness";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { LEAGUE_AVERAGE, type GameweekFixtures } from "../../../convex/table/roundRobin";
import { scoredFixtures } from "../../../convex/table/sentTables";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { startingName } from "../../../convex/mail/letterWords";

// The league's fixtures and table (#33), read from its teams, the gameweeks it plays and its
// rules, by anyone with a part in it. No gameweek has begun in these, so the table is all noughts;
// its scores are gameweekScores.test.ts's.

/** The gameweek a change made in the tests that hold a season takes effect from. */
const CHANGE_FROM = 10;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
});

const read = async (email = ANN) => (await actingAs(t, email)).query(api.table.leagueTable.ofLeague, { leagueId });

describe("who may read it", () => {
  beforeEach(() => addManagers(t, leagueId, [ANN, BOB]));

  test.each([ANN, COMMISSIONER, ADMIN])("%s, with a part in the league or the admin, may", async (email) => {
    expect((await read(email))?.table).toHaveLength(2);
  });

  test("anyone else is refused", async () => {
    await expectRefused(read(OUTSIDER), refusals.notInLeague);
  });
});

test("S22.13 a classic league's table says it is classic, so its Scoring tab shows classic's set; another's says nothing", async () => {
  await addManagers(t, leagueId, [ANN]);
  expect(await read()).not.toHaveProperty("classic");
  const classic = await freshLeague({ managers: [ANN], classic: true });
  expect(await (await actingAs(classic.t, ANN)).query(api.table.leagueTable.ofLeague, { leagueId: classic.leagueId })).toMatchObject({ classic: true });
});

/** The season's gameweeks held, none begun: the fixtures are drawn over however many it has (#1618). */
const holdSeasonToCome = () => holdGameweeks(t, { next: 1 });

describe("the fixtures", () => {
  test("three teams: every gameweek the league plays has fixtures, and the team left over plays the league's average by default", async () => {
    await holdSeasonToCome();
    await addManagers(t, leagueId, [ANN, BOB, CAT]);
    const league = await read();

    expect(league?.gameweeks).toHaveLength(PL_GAMEWEEKS);
    const [first] = league!.gameweeks;
    expect(first.fixtures.map((fixture) => fixture.opponent === null)).toEqual([false, true]);
    expect(first.byes).toEqual([]);
  });

  test("with byes, the team left over plays nobody", async () => {
    await holdSeasonToCome();
    // A gameweek played with a bye before S03.4 keeps it.
    await storeWithBye(t, leagueId, 1, await addManagers(t, leagueId, [ANN, BOB, CAT]));
    const [first] = (await read())!.gameweeks;
    expect(first.fixtures).toHaveLength(1);
    expect(first.byes).toHaveLength(1);
    expect([first.fixtures[0].team, first.fixtures[0].opponent, first.byes[0]].toSorted()).toEqual([teamNumbered(1), teamNumbered(2), teamNumbered(3)]);
  });

  test("with two games a gameweek, each team plays two every gameweek", async () => {
    await holdSeasonToCome();
    await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
    await changeRulesTo(t, leagueId, { gamesPerGameweek: 2 });
    const { gameweeks } = (await read())!;
    expect(gameweeks).toHaveLength(PL_GAMEWEEKS);
    for (const { fixtures } of gameweeks) {
      const named = fixtures.flatMap(({ team, opponent }) => [team, opponent]);
      expect([teamNumbered(1), teamNumbered(2), teamNumbered(3), teamNumbered(4)].map((team) => named.filter((each) => each === team).length)).toEqual([2, 2, 2, 2]);
    }
  });

  test("are the same on every read, drawn from the league's own seed", async () => {
    await holdSeasonToCome();
    await addManagers(t, leagueId, [ANN, BOB, CAT]);
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    await addManagers(t, otherLeague, [ANN, BOB, CAT]);
    const readOther = async () => (await actingAs(t, ANN)).query(api.table.leagueTable.ofLeague, { leagueId: otherLeague });

    expect((await read())?.gameweeks).toEqual((await read())?.gameweeks);
    expect((await readOther())?.gameweeks).not.toEqual((await read())?.gameweeks);
  });

  test("a gameweek the league doesn't play has none", async () => {
    await holdSeasonToCome();
    await addManagers(t, leagueId, [ANN, BOB]);
    await t.run(async (ctx) => {
      await ctx.db.patch("leagues", leagueId, { unusedGameweeks: [2] });
    });
    const gameweeks = (await read())!.gameweeks;
    expect(gameweeks.map((each) => each.gameweek)).not.toContain(2);
  });

  test("a change of rules leaves the gameweeks already played as they were, and draws the rest by it (#266)", async () => {
    await addManagers(t, leagueId, [ANN, BOB, CAT]);
    await holdGameweeks(t, { next: CHANGE_FROM });
    const before = (await read())!.gameweeks;
    expect(await changeRulesTo(t, leagueId, { gamesPerGameweek: 2 })).toBe(CHANGE_FROM);
    const after = (await read())!.gameweeks;

    const played = ({ gameweek }: { gameweek: number }) => gameweek < CHANGE_FROM;
    expect(after.filter(played)).toEqual(before.filter(played));
    for (const { fixtures, byes } of after.filter((each) => !played(each))) {
      // Two of three teams' rounds: a fixture and a game against the league's average each, never
      // one team against the average twice.
      expect(fixtures).toHaveLength(4);
      const onAverage = fixtures.filter(({ opponent }) => opponent === null).map(({ team }) => team);
      expect(new Set(onAverage).size).toBe(2);
      expect(byes).toEqual([]);
    }
  });

  test("a league of one team has none", async () => {
    await addManagers(t, leagueId, [ANN]);
    expect(await read()).toMatchObject({ gameweeks: [] });
  });

  test("a total-points league has none", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await changeRulesTo(t, leagueId, { format: "totalPoints" });
    expect(await read()).toMatchObject({ format: "totalPoints", gameweeks: [] });
  });
});

// Each gameweek carries the league's own deadline, and the fixtures open on the first it hasn't
// locked (#139): never FPL's (Craig, 22 Oct 2026: "ours, we arent fpl so stop copying them").
describe("each gameweek's deadline", () => {
  /** The first rules' deadline: 15 minutes before the first kickoff. */
  const FIRST_MINUTES = FIRST_RULES.deadline.minutesBeforeFirstKickoff;
  /** Gameweek 9's one match kicks off holdGameweeks' default time from now, each next a week on. */
  const kickoffOf = (gameweek: number) => Date.now() + KICKS_OFF_IN + (gameweek - 9) * WEEK_MS;
  const deadlineIn = async (gameweek: number) => (await read())!.gameweeks.find((each) => each.gameweek === gameweek)?.deadline;
  beforeEach(async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await holdGameweeks(t, { next: 9 });
  });

  test.each([
    ["earlier than FPL's", 180],
    ["equal to FPL's", FIRST_MINUTES],
    ["later than FPL's", 0],
  ])("is the league's own when it is %s", async (_, minutes) => {
    await giveDeadlineRule(t, leagueId, minutes);
    expect(await deadlineIn(9)).toBe(kickoffOf(9) - minutes * MINUTE_MS);
  });

  test("doesn't move when FPL's does", async () => {
    await moveFplDeadline(t, 9, 1234);
    expect(await deadlineIn(9)).toBe(kickoffOf(9) - FIRST_MINUTES * MINUTE_MS);
  });

  test("is under the rule in force in that gameweek, when the rule changes mid-season", async () => {
    await giveDeadlineRule(t, leagueId, 120, 20);
    expect(await deadlineIn(19)).toBe(kickoffOf(19) - FIRST_MINUTES * MINUTE_MS);
    expect(await deadlineIn(20)).toBe(kickoffOf(20) - 120 * MINUTE_MS);
  });

  test("is none while the gameweek has no kickoff time", async () => {
    await t.run(async (ctx) => {
      for await (const match of ctx.db.query("fixtures")) if (match.gameweek === 30) await ctx.db.patch("fixtures", match._id, { kickoff: null });
    });
    expect(await deadlineIn(30)).toBeNull();
  });
});

test("S03.16: the table has every team on nothing until matchups are scored, the team that drafts last top", async () => {
  const [annTeam, bobTeam] = await addManagers(t, leagueId, [ANN, BOB]);
  const nothing = { played: 0, won: 0, drawn: 0, lost: 0, pointsFor: 0, pointsAgainst: 0, difference: 0, points: 0, onAutoTeam: false };
  expect((await read())?.table).toEqual([
    { teamId: bobTeam, teamName: teamNumbered(2), managerName: startingName(BOB), ...nothing },
    { teamId: annTeam, teamName: teamNumbered(1), managerName: startingName(ANN), ...nothing },
  ]);
});

test("S03.16 S08.18: before the first gameweek, teams level stand in the reverse of the draft order, not the order they joined, the team that drafted last top and first to bid, each bid's table place its place in the Table (#4145)", async () => {
  await holdSeasonToCome();
  const joined = await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
  const drafted = [joined[3], joined[1], joined[0], joined[2]];
  await t.run((ctx) => ctx.db.patch("leagues", leagueId, { draftOrder: drafted }));

  const table = (await read())!.table.map((row) => row.teamId);
  expect(table).toEqual(drafted.toReversed());
  const waivers = await (await actingAs(t, ANN)).query(api.waivers.waiverOrder.ofLeague, { leagueId, hour: Date.now() });
  const [bids] = waivers.orders;
  expect(bids.teams.map(({ teamId }) => teamId)).toEqual(drafted.toReversed());
  for (const { teamId, tablePlace } of bids.teams) expect(tablePlace).toBe(table.indexOf(teamId) + 1);
});

test("S25.12: each row carries its manager's display name as he last set it, and none for a team with no manager", async () => {
  const [annTeam, bobTeam] = await addManagers(t, leagueId, [ANN, BOB]);
  await (await actingAs(t, ANN)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
  await t.run((ctx) => ctx.db.patch("teams", bobTeam, { managerEmail: undefined }));
  const named = new Map((await read())!.table.map((row) => [row.teamId, row.managerName]));
  expect([named.get(annTeam), named.get(bobTeam)]).toEqual(["Gaffer", null]);
});

test("the table marks a team on the auto team, switched on by a person or with no manager (spec/09)", async () => {
  const [annTeam, bobTeam, catTeam] = await addManagers(t, leagueId, [ANN, BOB, CAT]);
  await t.run(async (ctx) => {
    await ctx.db.patch("teams", annTeam, { autoTeam: { by: ANN } });
    await ctx.db.patch("teams", catTeam, { managerEmail: undefined });
  });
  const marked = new Map((await read())!.table.map((row) => [row.teamId, row.onAutoTeam]));
  expect([marked.get(annTeam), marked.get(bobTeam), marked.get(catTeam)]).toEqual([true, false, true]);
});

test("a league with no rules fails loudly, never draws an empty table (#147)", async () => {
  await addManagers(t, leagueId, [ANN, BOB]);
  await t.run(async (ctx) => {
    for await (const row of ctx.db.query("leagueRules")) await ctx.db.delete("leagueRules", row._id);
  });
  await expect(read()).rejects.toThrow("has no rules");
});

test("before any gameweek begins, each fixture has its teams and no points, and nothing is scored or unscored", async () => {
  await holdSeasonToCome();
  const [annTeam, bobTeam, catTeam] = await addManagers(t, leagueId, [ANN, BOB, CAT]);
  const league = (await read())!;
  const idOf = new Map([
    [teamNumbered(1), annTeam],
    [teamNumbered(2), bobTeam],
    [teamNumbered(3), catTeam],
  ]);
  const [first] = league.gameweeks;
  expect(first.fixtures).toEqual(
    first.fixtures.map(({ team, opponent }) => ({ teamId: idOf.get(team), game: 1, team, opponent, opponentId: opponent === null ? null : idOf.get(opponent), points: null })),
  );
  expect(first.fixtures.flatMap(({ team, opponent }) => [team, opponent]).toSorted()).toEqual([teamNumbered(1), teamNumbered(2), teamNumbered(3), null]);
  expect(league.results).toEqual([]);
  expect(league.unscored).toEqual([]);
});

test("a league-average game is sent final once its gameweek's drawn teams are, though a team that joined after is still live (#1745)", () => {
  const [ann, bob, cat, dan] = ["ann", "bob", "cat", "dan"] as Id<"teams">[];
  const drawn: GameweekFixtures<Id<"teams">> = { gameweek: 5, fixtures: [{ team: ann, opponent: bob }, { team: cat, opponent: LEAGUE_AVERAGE }], byes: [] };
  // Dan's team joined after gameweek 5 began: scored, and live, but no part of its draw.
  const results = new Map([
    [
      5,
      new Map([
        [ann, { points: 40, provisional: false }],
        [bob, { points: 30, provisional: false }],
        [cat, { points: 20, provisional: false }],
        [dan, { points: 0, provisional: true }],
      ]),
    ],
  ]);
  const [, catsGame] = scoredFixtures(drawn, results, String);
  expect(catsGame.points).toEqual({ team: 20, opponent: 30, provisional: false });
});

// The table ranks by the tie-breaks in force in the latest league deadline passed, so a change of
// them shows from the deadline it counts from, never in a table already played (#2279, #4433).
// The waiver order's table takes its tie-breaks from standingsOf too (waiverTable), so the bid
// order agrees.
async function expectTieBreaksFromTheirDeadline(changed: LeagueRules["tieBreaks"], beforeTheChange: () => Promise<unknown> = async () => {}) {
  await addManagers(t, leagueId, [ANN, BOB, CAT]);
  const firstKickoff = Date.now() + KICKS_OFF_IN;
  await holdGameweeks(t, { next: 1 });
  const playTo = async (gameweek: number) => {
    playUpTo(firstKickoff, gameweek);
    await t.run((ctx) => recordPassedDeadlines(ctx));
  };
  const tieBreaksNow = () =>
    t.run(async (ctx) => (await standingsOf(ctx, (await ctx.db.get(leagueId))!, await seasonRules(ctx, leagueId))).tieBreaks);

  await playTo(CHANGE_FROM - 1);
  await beforeTheChange();
  expect(await changeRulesTo(t, leagueId, { tieBreaks: changed })).toBe(CHANGE_FROM);
  expect(await tieBreaksNow()).toEqual(FIRST_RULES.tieBreaks);

  await playTo(CHANGE_FROM);
  expect(await tieBreaksNow()).toEqual(changed);
}

test("S03.9: a change of the tie-breaks ranks the table only once the gameweek it counts from has begun", () =>
  expectTieBreaksFromTheirDeadline(["headToHead", "pointsAgainst", "pointsFor"]));

test("S03.9 S13.16: a change of the tie-breaks ranks the table from its deadline even when that gameweek is unticked", () =>
  expectTieBreaksFromTheirDeadline(["pointsAgainst", "pointsFor", "headToHead"], () => setUsed(t, leagueId, CHANGE_FROM, false)));
