import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Cell } from "../../../convex/lineup/pitch";
import { ROLE_CARD_MATCHES } from "../../../convex/lineup/roleCardShape";
import { roleIn, rolesOfSlot } from "../../../convex/lineup/roles";
import { roleStatName } from "../../../convex/lineup/roleStatWords";
import { scoreMatch } from "../../../convex/scoring/scoring";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, MINUTE_MS } from "../../../convex/shared/time";
import { ARSENAL, CHELSEA, COVENTRY, completeRecord, insertClubs, insertPlayers, insertSeasonPoints } from "../../support/convex/footballRows.harness";
import { OUTSIDER, actingAs, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { EXAMPLE_SET, GOAL_AND_ASSIST, pricedRole } from "../../support/convex/scoring.example";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { ATTACK } from "../../support/convex/teamPoints.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A player's role card for a slot (#848; spec/05 Roles): the slot's roles, what each scores more
// and less for in the site's set, and his last 5 matches played priced under each, against his
// base points (Craig, 6 Nov 2026, on #848). The site plays EXAMPLE_SET with two roles scored.

const NOW = Date.parse("2026-10-01T12:00:00Z");
const CENTRE_BACK: Cell = { area: "defence", lane: "centre" };
/** A back four's two centre-backs, then a back three's three. */
const BACK_FOUR: Cell[] = [ATTACK, { area: "defence", lane: "leftCentre" }, { area: "defence", lane: "rightCentre" }];
const BACK_THREE: Cell[] = [ATTACK, { area: "defence", lane: "leftCentre" }, CENTRE_BACK, { area: "defence", lane: "rightCentre" }];

/** A poacher earns +1 a goal, a false 9 +2 an assist. */
const SET = { ...structuredClone(EXAMPLE_SET), roles: [pricedRole("poacher", "goals_scored", 1), pricedRole("falseNine", "assists", 2)] } as StoredScoringSet;

/** An Arsenal striker who joined from Chelsea: his first match was Chelsea's. */
const FORWARD = { playerId: 1003, name: "Forward", fullName: "Forward", clubId: ARSENAL.clubId, positions: ["ST" as const] };

/** Seven matches a week apart, gameweeks 1 to 7, the newest last: Arsenal at home to Coventry but
 *  the first, Chelsea at home to Coventry. */
const MATCHES = Array.from({ length: 7 }, (_, index) => ({
  fixtureId: 100 + index,
  gameweek: index + 1,
  homeClubId: index === 0 ? CHELSEA.clubId : ARSENAL.clubId,
  awayClubId: COVENTRY.clubId,
  kickoff: NOW - (7 - index) * 7 * DAY_MS,
}));

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA, COVENTRY]);
    await insertPlayers(ctx, [FORWARD]);
    for (const each of MATCHES) await ctx.db.insert("fixtures", each);
    await holdSiteScoring(ctx, { scoring: SET, kind: "fix" });
  });
});

const hold = (...records: (Omit<ReturnType<typeof completeRecord>, "state"> & { state: "provisional" | "complete" })[]) =>
  t.run(async (ctx) => {
    for (const record of records) await ctx.db.insert("playerMatchStats", record);
  });

/** The hour's cards: one from its start, then one from each scoring version taking effect in it. */
const hourAs = async (email: string, cell = ATTACK, formation = BACK_FOUR) =>
  (await actingAs(t, email)).query(api.lineup.roleCard.forSlot, { leagueId, playerId: FORWARD.playerId, cell, formation, hour: NOW });

/** The card from the hour's start. */
const cardAs = async (email: string, cell = ATTACK, formation = BACK_FOUR) => (await hourAs(email, cell, formation))[0].card;

test("the card lists exactly the slot's roles, in its order, with their descriptions", async () => {
  const { roles } = await cardAs(ANN);
  expect(roles.map(({ key }) => key)).toEqual(rolesOfSlot(ATTACK, BACK_FOUR).map(({ key }) => key));
  expect(roles[0].description).toBe(roleIn(ATTACK, roles[0].key).description);
});

test("a centre-back's card offers sweeper and libero only in a back three", async () => {
  expect((await cardAs(ANN, CENTRE_BACK, BACK_FOUR)).roles.map(({ key }) => key)).toEqual(rolesOfSlot(CENTRE_BACK, BACK_FOUR).map(({ key }) => key));
  expect((await cardAs(ANN, CENTRE_BACK, BACK_THREE)).roles.map(({ key }) => key)).toContain("libero");
});

test("each role's more and less come from its adjustments in the site's set, else the role's own words", async () => {
  const { roles } = await cardAs(ANN);
  const role = (key: string) => roles.find((each) => each.key === key)!;
  expect(role("poacher")).toMatchObject({ rewards: [roleStatName("goals_scored")], punishes: [roleStatName("hand_ball")] });
  expect(role("falseNine")).toMatchObject({ rewards: [roleStatName("assists")], punishes: [roleStatName("hand_ball")] });
  // The set scores no target man: his own words.
  expect(role("targetMan")).toMatchObject({ rewards: roleIn(ATTACK, "targetMan").rewards, punishes: roleIn(ATTACK, "targetMan").costs });
});

test("with no match played the card has none", async () => {
  expect((await cardAs(ANN)).matches).toEqual([]);
});

test("a match priced under two roles gives the two totals the scoring gives, against his base points", async () => {
  await hold(completeRecord(FORWARD.playerId, MATCHES[6].fixtureId, GOAL_AND_ASSIST));
  const [match] = (await cardAs(ANN)).matches;
  const under = (role: string) => match.roles.find((each) => each.role === role)!;

  expect(match).toMatchObject({ gameweek: 7, pastSeason: null, opponent: { club: COVENTRY, home: true }, minutes: 90, base: scoreMatch(GOAL_AND_ASSIST, SET, ATTACK).total });
  expect(under("poacher")).toMatchObject({ points: 1, total: scoreMatch(GOAL_AND_ASSIST, SET, ATTACK, "poacher").total });
  expect(under("falseNine")).toMatchObject({ points: 2, total: scoreMatch(GOAL_AND_ASSIST, SET, ATTACK, "falseNine").total });
  expect(under("poacher").line).toMatchObject({ name: "Poacher", points: 1 });
  // A role the set doesn't score adds nothing and has no line.
  expect(under("targetMan")).toEqual({ role: "targetMan", points: 0, total: match.base, line: null });
});

test("only his last 5 matches played count, cameos included, newest first, at whichever club", async () => {
  // S05.1: a cameo counts as a match, as the role's bars do.
  await hold(
    completeRecord(FORWARD.playerId, MATCHES[0].fixtureId, { minutes: 90 }),
    completeRecord(FORWARD.playerId, MATCHES[1].fixtureId, { minutes: 90 }),
    completeRecord(FORWARD.playerId, MATCHES[2].fixtureId, { minutes: 3 }),
    // An unused substitute, and a match still live, aren't played.
    completeRecord(FORWARD.playerId, MATCHES[3].fixtureId, {}, { played: false }),
    { ...completeRecord(FORWARD.playerId, MATCHES[4].fixtureId, { minutes: 90 }), state: "provisional" as const },
    completeRecord(FORWARD.playerId, MATCHES[5].fixtureId, { minutes: 90 }),
    completeRecord(FORWARD.playerId, MATCHES[6].fixtureId, { minutes: 90 }),
  );
  await t.run(async (ctx) => {
    const first = await ctx.db.query("playerMatchStats").withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", MATCHES[0].fixtureId)).unique();
    await ctx.db.patch("playerMatchStats", first!._id, { clubId: CHELSEA.clubId });
  });
  const { matches } = await cardAs(ANN);

  expect(matches.map(({ gameweek }) => gameweek)).toEqual([7, 6, 3, 2, 1]);
  expect(matches).toHaveLength(ROLE_CARD_MATCHES);
  expect(matches[2].minutes).toBe(3);
  // Gameweek 1, for Chelsea at home to Coventry.
  expect(matches[4].opponent).toEqual({ club: COVENTRY, home: true });
});

test("last season's matches played fill in behind this season's", async () => {
  await hold(completeRecord(FORWARD.playerId, MATCHES[6].fixtureId, GOAL_AND_ASSIST));
  await t.run(async (ctx) => {
    const past = async (code: number, stats: Record<string, number>, parts = {}) => {
      const kickoff = Date.UTC(2025, 8, code - 800);
      await ctx.db.insert("fixtures", { fixtureId: code, gameweek: 1, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff, droppedAt: kickoff });
      await ctx.db.insert("playerMatchStats", { ...completeRecord(FORWARD.playerId, code, stats, { season: 2025, ...parts }), state: "locked" });
    };
    // Held newest first, as a past season's load writes them.
    await past(804, { minutes: 20 });
    await past(803, {}, { started: false, played: false });
    await past(802, { minutes: 0 });
    await past(801, { minutes: 90, goals_scored: 2 });
    await insertSeasonPoints(ctx, 2025, FORWARD.playerId, {});
  });
  const { matches } = await cardAs(ANN);

  expect(matches.map(({ gameweek, pastSeason, minutes }) => ({ gameweek, pastSeason, minutes }))).toEqual([
    { gameweek: 7, pastSeason: null, minutes: 90 },
    { gameweek: null, pastSeason: 2025, minutes: 20 },
    { gameweek: null, pastSeason: 2025, minutes: 90 },
  ]);
  expect(matches[2]).toMatchObject({ opponent: null, base: scoreMatch({ minutes: 90, goals_scored: 2 }, SET, ATTACK).total });
});

test("S14.1: a patch taking effect inside the hour turns the card's roles from its moment, and the hour's start keeps the set before it", async () => {
  const patchAt = NOW + 20 * MINUTE_MS;
  const patched = { ...structuredClone(SET), roles: [pricedRole("poacher", "assists", 3)] } as StoredScoringSet;
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: patched, kind: "patch", number: 2, at: patchAt }));
  const [before, after, ...rest] = await hourAs(ANN);
  const poacher = ({ card }: typeof before) => card.roles.find(({ key }) => key === "poacher")!;

  expect(rest).toEqual([]);
  expect({ from: before.from, rewards: poacher(before).rewards }).toEqual({ from: NOW, rewards: [roleStatName("goals_scored")] });
  expect({ from: after.from, rewards: poacher(after).rewards }).toEqual({ from: patchAt, rewards: [roleStatName("assists")] });
});

test("someone with no team in the league is refused", async () => {
  await expectRefused(cardAs(OUTSIDER), refusals.runsNoTeam);
});
