import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { NEXT_FIXTURES_SHOWN } from "../../../convex/playerCard/cardLimits";
import type { Position } from "../../../convex/positions/positionTables";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { OUTSIDER, actingAs, teamName, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { EXAMPLE_SET, GOAL_AND_ASSIST, pricedRole } from "../../support/convex/scoring.example";
import { holdExampleScoring, holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { heldFixturesSeason } from "../../../convex/football/matches/fixtures";
import { ARSENAL, CHELSEA, COVENTRY, GONE, completeRecord, insertClubs, insertDroppedPlayer, insertPlayers, insertSeasonPoints } from "../../support/convex/footballRows.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A player's card (#381, spec/12 The player card): who he is, who owns him in the league, whether
// he can play, this season's matches at his base points under the site's scoring, at each position he has
// (Craig, 31 Oct 2026), with his role's line apart where his team started him, and his club's next
// fixtures. The site plays EXAMPLE_SET throughout.

const SAKA = {
  playerId: 1001,
  name: "Saka",
  fullName: "Bukayo Saka",
  clubId: ARSENAL.clubId,
  availability: "out" as const,
  availabilityReason: "Red Card Suspension",
  positions: ["W"] as Position[],
};
/** A centre-back who is available, and played for Arsenal in gameweek 1 and has since joined Chelsea. */
const MOVER = { playerId: 1002, name: "Mover", fullName: "Moving Man", clubId: CHELSEA.clubId, availability: "available" as const, availabilityReason: "", positions: ["CB"] as Position[] };
/** An Arsenal forward with two positions, held front first, who scored and assisted in gameweek 1. */
const FORWARD = { ...MOVER, playerId: 1003, name: "Forward", fullName: "Two Positions", clubId: ARSENAL.clubId, positions: ["ST", "W"] as Position[] };
/** An Arsenal second striker, a position no slot prices yet (spec/14), who scored and assisted in gameweek 1. */
const SUPPORT = { ...MOVER, playerId: 1004, name: "Support", fullName: "Second Striker", clubId: ARSENAL.clubId, positions: ["SS"] as Position[] };

const NOW = Date.parse("2026-09-01T12:00:00Z");
const fixture = (code: number, gameweek: number | null, home: number, away: number, kickoff: number | null, dropped = false) => ({
  fixtureId: code,
  gameweek,
  homeClubId: home,
  awayClubId: away,
  kickoff,
  ...(dropped ? { droppedAt: NOW } : {}),
});
const ARS_COV = fixture(1, 1, ARSENAL.clubId, COVENTRY.clubId, Date.parse("2026-08-22T14:00:00Z"));
const CHE_ARS = fixture(2, 2, CHELSEA.clubId, ARSENAL.clubId, Date.parse("2026-08-29T14:00:00Z"));
/** Last season's, which the feed no longer sends. */
const LAST_SEASON = fixture(3, 30, ARSENAL.clubId, CHELSEA.clubId, Date.parse("2026-04-01T14:00:00Z"), true);
const COV_CHE = fixture(4, 3, COVENTRY.clubId, CHELSEA.clubId, NOW + 4 * DAY_MS);
/** Arsenal's next six, one more than the card shows. */
const ARSENAL_AHEAD = Array.from({ length: NEXT_FIXTURES_SHOWN + 1 }, (_, index) =>
  fixture(10 + index, 3 + index, ARSENAL.clubId, index % 2 === 0 ? CHELSEA.clubId : COVENTRY.clubId, NOW + (index + 1) * WEEK_MS),
);
const NO_KICKOFF_YET = fixture(20, null, ARSENAL.clubId, COVENTRY.clubId, null);

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA, COVENTRY]);
    await insertPlayers(ctx, [{ ...SAKA, clubNumber: 7 }, MOVER, FORWARD, SUPPORT]);
    await insertDroppedPlayer(ctx, GONE, NOW);
    for (const each of [ARS_COV, CHE_ARS, LAST_SEASON, COV_CHE, ...ARSENAL_AHEAD, NO_KICKOFF_YET]) await ctx.db.insert("fixtures", each);
    await holdExampleScoring(ctx);
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId: SAKA.playerId, number: 4 });
    for (const each of [
      completeRecord(SAKA.playerId, ARS_COV.fixtureId, GOAL_AND_ASSIST),
      completeRecord(FORWARD.playerId, ARS_COV.fixtureId, GOAL_AND_ASSIST),
      completeRecord(SUPPORT.playerId, ARS_COV.fixtureId, GOAL_AND_ASSIST),
      // Not arrived yet.
      completeRecord(SAKA.playerId, CHE_ARS.fixtureId, { minutes: 90 }, { arrived: false }),
      completeRecord(SAKA.playerId, LAST_SEASON.fixtureId, { minutes: 90, goals_scored: 3 }, { season: 2025 }),
      completeRecord(MOVER.playerId, ARS_COV.fixtureId, { minutes: 90, goals_conceded: 4 }),
      // An unused substitute.
      completeRecord(MOVER.playerId, CHE_ARS.fixtureId, {}, { played: false }),
    ]) {
      await ctx.db.insert("playerMatchStats", each);
    }
  });
});

const cardAs = async (email: string, playerId: number) => (await actingAs(t, email)).query(api.playerCard.playerCard.card, { leagueId, playerId, now: NOW });

test("the card names him, his club, his club number (never his owner's squad number, #1496), his positions, his owner in the league and why he is out", async () => {
  expect(await cardAs(BOB, SAKA.playerId)).toMatchObject({
    playerId: SAKA.playerId,
    name: "Saka",
    fullName: "Bukayo Saka",
    club: ARSENAL,
    clubNumber: 7,
    gone: false,
    positions: ["W"],
    ownerTeamName: await teamName(t, teams[0]),
    availability: "out",
    availabilityReason: SAKA.availabilityReason,
  });
});

test("S12.2: the card shows him doubtful once the admin sets it, over the feed's out", async () => {
  await t.run((ctx) => ctx.db.insert("availabilitySettings", { playerId: SAKA.playerId, availability: "doubtful" }));
  expect(await cardAs(BOB, SAKA.playerId)).toMatchObject({ availability: "doubtful", availabilityReason: SAKA.availabilityReason });
});

test("a free agent who is available has no owner, no reason and no number", async () => {
  expect(await cardAs(ANN, MOVER.playerId)).toMatchObject({ ownerTeamName: null, availability: "available", availabilityReason: null, clubNumber: null });
});

test("this season's matches are newest first, at his base points, by category", async () => {
  const { pricedAt, matches } = (await cardAs(ANN, SAKA.playerId))!;

  expect(pricedAt).toEqual(["W"]);
  expect(matches.map((match) => match.fixtureId)).toEqual([CHE_ARS.fixtureId, ARS_COV.fixtureId]);
  const [unarrived, priced] = matches;
  expect(priced).toMatchObject({ gameweek: 1, kickoff: ARS_COV.kickoff, home: ARSENAL, away: COVENTRY, minutes: 90 });
  // As a winger in attacking midfield: goal 5, assist 4, minutes 2.
  expect(priced.points).toHaveLength(1);
  expect(priced.points[0]).toMatchObject({ position: "W", total: 11 });
  // Each with why (spec/14, On screen): EXAMPLE_SET prices all three by area.
  const inArea = { by: "area", area: "attackingMidfield" } as const;
  expect(priced.points[0].categories.slice(0, 3)).toEqual([
    { stat: "goals_scored", name: "Goals", points: 5, why: { actions: 1, value: { shape: "perAction", points: 5 }, pricedBy: inArea, cut: null } },
    { stat: "assists", name: "Assists", points: 4, why: { actions: 1, value: { shape: "perAction", points: 4 }, pricedBy: inArea, cut: null } },
    { stat: "minutes", name: "Minutes", points: 2, why: { actions: 90, value: { shape: "bands", earned: [{ atLeast: 60, points: 2 }] }, pricedBy: inArea, cut: null } },
  ]);
  expect(priced.version).toBe("25_26.1");
  expect(priced.role).toBeUndefined();
  expect(unarrived).toMatchObject({ minutes: null, points: [{ position: "W", total: null }] });
});

test("each match carries its score and every stat his record holds, for the game log; neither while they haven't come (#1027)", async () => {
  await t.run((ctx) =>
    ctx.db.insert("matchScores", { fixtureId: ARS_COV.fixtureId, state: "fullTime", homeGoals: 2, awayGoals: 1, minutes: 90, readBy: "sixHourly", readAt: NOW }),
  );
  const [unarrived, priced] = (await cardAs(ANN, SAKA.playerId))!.matches;

  expect(priced.score).toEqual({ home: 2, away: 1 });
  expect(priced.stats).toMatchObject(GOAL_AND_ASSIST);
  expect(unarrived.score).toBeNull();
  expect(unarrived.stats).toBeNull();
});

test("the game log's columns are the site's categories but minutes, each saying whether it scores at each of his positions (#1027)", async () => {
  const { categories } = (await cardAs(ANN, FORWARD.playerId))!;

  // At W, then ST: a striker's and a winger's goals, assists and yellow cards score; saves, goals
  // conceded score only at the back, and defensive contribution everywhere outfield.
  expect(categories.map(({ stat, shortCode, name, scoresAt }) => [stat, shortCode, name, scoresAt])).toEqual([
    ["goals_scored", "G", "Goals", [true, true]],
    ["assists", "A", "Assists", [true, true]],
    ["saves", "Sv", "Saves", [false, false]],
    ["goals_conceded", "GC", "Goals conceded", [false, false]],
    ["defensive_contribution", "DC", "Defensive contribution", [true, true]],
    ["yellow_cards", "YC", "Yellow cards", [true, true]],
  ]);
  // A second striker, priced at no slot, has one column of his own: whether it scores anywhere.
  expect((await cardAs(ANN, SUPPORT.playerId))!.categories.find(({ stat }) => stat === "saves")!.scoresAt).toEqual([true]);
});

test("his club's matches postponed with no new date keep their rows in the game log; another club's don't (#1027)", async () => {
  expect((await cardAs(ANN, SAKA.playerId))!.postponed).toEqual([{ fixtureId: NO_KICKOFF_YET.fixtureId, gameweek: null, kickoff: null, home: ARSENAL, away: COVENTRY }]);
  expect((await cardAs(ANN, MOVER.playerId))!.postponed).toEqual([]);
});

test("each match names the version it was scored under: a later version reaches only the gameweeks after it (spec/14)", async () => {
  // Takes effect between gameweek 1's kickoff and gameweek 2's.
  const between = ARS_COV.kickoff! + DAY_MS;
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: structuredClone(EXAMPLE_SET) as StoredScoringSet, kind: "patch", at: between }));
  const { matches } = (await cardAs(ANN, SAKA.playerId))!;

  expect(matches.map(({ gameweek, version }) => [gameweek, version])).toEqual([
    [2, "26_27.1"],
    [1, "25_26.1"],
  ]);
});

test("before the site has any version, its matches were scored under the first set, which has no name", async () => {
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("siteScoring").collect()) await ctx.db.delete("siteScoring", row._id);
  });
  const { matches } = (await cardAs(ANN, SAKA.playerId))!;
  expect(matches.map((match) => match.version)).toEqual([null, null]);
});

test("a player with two positions is priced at each, back to front, whatever order they are held in", async () => {
  const { pricedAt, matches } = (await cardAs(ANN, FORWARD.playerId))!;

  expect(pricedAt).toEqual(["W", "ST"]);
  // A goal and an assist: 5 + 4 + 2 as a winger, 4 + 3 + 2 up front.
  expect(matches[0].points.map(({ position, total }) => [position, total])).toEqual([
    ["W", 11],
    ["ST", 9],
  ]);
});

test("a second striker, whose position no slot prices yet, is priced once at his best position", async () => {
  const { pricedAt, matches } = (await cardAs(ANN, SUPPORT.playerId))!;

  expect(pricedAt).toEqual([]);
  // His cells are attacking midfield's middle and the attack's: an attacking midfielder's 11 beats a striker's 9.
  expect(matches[0].points).toMatchObject([{ position: "CAM", total: 11 }]);
});

/** Gameweek 1 begun for the league, so its table scores it (#577), the set adjusting an inside
 *  forward +2 a goal, and Ann's lineup naming Saka, in a starter's slot or on the bench. */
async function annFieldsSaka(where: "started" | "benched") {
  await t.run(async (ctx) => {
    const madeAt = (await ctx.db.get("leagues", leagueId))!._creationTime;
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: 1, deadline: madeAt, recordedAt: madeAt });
    const row = (await ctx.db.query("siteScoring").first())!;
    const scoring = { ...row.scoring, roles: [pricedRole("insideForward", "goals_scored", 2)] };
    await ctx.db.patch("siteScoring", row._id, { scoring });
    const slot = { playerId: SAKA.playerId, area: "attackingMidfield" as const, lane: "left" as const, role: "insideForward" };
    await ctx.db.insert("lineups", {
      leagueId,
      teamId: teams[0],
      fromGameweek: 1,
      starters: where === "started" ? [slot] : [],
      bench: where === "benched" ? [SAKA.playerId] : [],
    });
  });
  return (await cardAs(ANN, SAKA.playerId))!.matches.find((match) => match.fixtureId === ARS_COV.fixtureId)!;
}

test("a match his team started him in shows his base points, and his role's line apart from them (#10)", async () => {
  const priced = await annFieldsSaka("started");

  // His base 11 as a winger; his role's +2 for the goal on its own line, not added in.
  expect(priced.points).toMatchObject([{ position: "W", total: 11 }]);
  expect(priced.role).toEqual({ name: "Inside forward", points: 2, sides: [{ points: 2, lines: [{ stat: "goals_scored", name: "Goal", actions: 1 }] }] });
});

test("S14.2: a match his team started him in carries what his team gets from him, his role's points in, for the override's form (#4443)", async () => {
  const priced = await annFieldsSaka("started");

  // His base 11 and his role's +2: what an override of the match replaces.
  expect(priced.forTeam).toBe(13);
});

test("S14.2: a match his team left him on the bench for carries nothing his team got from him (#4443)", async () => {
  expect((await annFieldsSaka("benched")).forTeam).toBeUndefined();
});

test("a match his team named him on the bench for shows his base points, with no role line", async () => {
  const priced = await annFieldsSaka("benched");

  expect(priced.points).toMatchObject([{ position: "W", total: 11 }]);
  expect(priced.role).toBeUndefined();
});

test("a free agent's matches show his base points, for a club he has left too, and an unused substitute's don't show", async () => {
  const { matches } = (await cardAs(ANN, MOVER.playerId))!;

  // For Arsenal in gameweek 1, as a centre-back: minutes 2, four conceded -2.
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({ fixtureId: ARS_COV.fixtureId, home: ARSENAL, points: [{ position: "CB", total: 0 }] });
});

test("his club's next fixtures after now, soonest first, are the few the card shows", async () => {
  const { nextFixtures } = (await cardAs(ANN, SAKA.playerId))!;

  expect(nextFixtures.map((each) => each.fixtureId)).toEqual(ARSENAL_AHEAD.slice(0, NEXT_FIXTURES_SHOWN).map((each) => each.fixtureId));
  expect(nextFixtures[0]).toEqual({ fixtureId: ARSENAL_AHEAD[0].fixtureId, gameweek: 3, kickoff: ARSENAL_AHEAD[0].kickoff, home: ARSENAL, away: CHELSEA });
});

test("a player who has left the Premier League still has a card, marked gone", async () => {
  expect(await cardAs(ANN, GONE.playerId)).toMatchObject({ gone: true, positions: [], matches: [], nextFixtures: expect.any(Array) });
});

test("a code the football sync doesn't hold has no card", async () => {
  expect(await cardAs(ANN, 999_999)).toBeNull();
});

test("someone not in the league is refused", async () => {
  await expectRefused(cardAs(OUTSIDER, SAKA.playerId), refusals.notInLeague);
});

/** Last season as its load leaves it (sportmonksReload.ts), whatever clubs he played for: Forward's
 *  two matches, and Support named in one he never came on in. Then its totals and points worked out. */
const SEASON_BEFORE = 2025;
const PAST_MATCHES = [801, 802];
async function holdLastSeason(forwards: readonly Record<string, number>[] = [GOAL_AND_ASSIST, { minutes: 30 }]) {
  await t.run(async (ctx) => {
    for (const [index, code] of PAST_MATCHES.entries()) {
      const kickoff = Date.UTC(SEASON_BEFORE, 8, 1 + index);
      await ctx.db.insert("fixtures", { fixtureId: code, gameweek: 1 + index, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff, droppedAt: kickoff });
      await ctx.db.insert("playerMatchStats", { ...completeRecord(FORWARD.playerId, code, { appearances: 1, ...forwards[index] }, { season: SEASON_BEFORE }), state: "locked" });
    }
    await ctx.db.insert("playerMatchStats", { ...completeRecord(SUPPORT.playerId, PAST_MATCHES[0], {}, { season: SEASON_BEFORE, started: false, played: false }), state: "locked" });
  });
  await t.mutation(internal.stats.seasonStats.rebuild, { cursor: null, season: SEASON_BEFORE });
  await priceLastSeason();
}
const priceLastSeason = () => t.mutation(internal.stats.seasonPoints.rebuildPast, { cursor: null, season: SEASON_BEFORE });

test("while no past season is held, the card has no last season", async () => {
  expect((await cardAs(ANN, FORWARD.playerId))!.lastSeason).toBeNull();
});

test("last season's line totals every match he played, at each of the card's positions, under the site's set as it stands", async () => {
  await holdLastSeason();
  // A goal and an assist in 90 minutes, 11 as a winger and 9 up front, then 1 for 30 minutes.
  expect((await cardAs(ANN, FORWARD.playerId))!.lastSeason).toEqual({ season: SEASON_BEFORE, played: { appearances: 2, minutes: 120, points: [12, 10] } });

  // A later version makes a goal worth 10: the line is priced again under it as it takes effect.
  const goalsAtTen = { ...EXAMPLE_SET, rules: EXAMPLE_SET.rules.map((rule) => (rule.stat === "goals_scored" ? { ...rule, values: { all: 10 } } : rule)) };
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: structuredClone(goalsAtTen) as StoredScoringSet, kind: "patch", at: NOW - DAY_MS }));
  await priceLastSeason();
  expect((await cardAs(ANN, FORWARD.playerId))!.lastSeason!.played!.points).toEqual([17, 16]);
});

test("last season's points are added in tenths, as this season's are: 0.1 and 0.2 come to 0.3", async () => {
  const goalsAtTenth = { ...EXAMPLE_SET, rules: EXAMPLE_SET.rules.map((rule) => (rule.stat === "goals_scored" ? { ...rule, values: { all: 0.1 } } : rule)) };
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: structuredClone(goalsAtTenth) as StoredScoringSet, kind: "patch", at: NOW - DAY_MS }));
  await holdLastSeason([{ goals_scored: 1 }, { goals_scored: 2 }]);
  expect((await cardAs(ANN, FORWARD.playerId))!.lastSeason!.played!.points).toEqual([0.3, 0.3]);
});

test("this season's own points are never last season's, and an older season is only where last season isn't held", async () => {
  const seasonHeld = (await t.run((ctx) => heldFixturesSeason(ctx)))!;
  await t.run((ctx) => insertSeasonPoints(ctx, seasonHeld, FORWARD.playerId, { W: 50 }));
  expect((await cardAs(ANN, FORWARD.playerId))!.lastSeason).toBeNull();
  await t.run((ctx) => insertSeasonPoints(ctx, seasonHeld - 2, FORWARD.playerId, { W: 40 }));
  expect((await cardAs(ANN, FORWARD.playerId))!.lastSeason!.season).toBe(seasonHeld - 2);
});

test("one named in last season's data who played no match is on 0; one not in it wasn't in the Premier League", async () => {
  await holdLastSeason();
  expect((await cardAs(ANN, SUPPORT.playerId))!.lastSeason).toEqual({ season: SEASON_BEFORE, played: { appearances: 0, minutes: 0, points: [0] } });
  expect((await cardAs(ANN, MOVER.playerId))!.lastSeason).toEqual({ season: SEASON_BEFORE, played: null });
});
