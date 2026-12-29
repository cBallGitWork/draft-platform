import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { slotLabelOf } from "../../../convex/lineup/pitch";
import { roleIn } from "../../../convex/lineup/roles";
import { WEEK_MS } from "../../../convex/shared/time";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { addManagers, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { holdPlayers, holdSquad, NEXT, SQUAD_CLUB, STARTERS } from "../../support/convex/lineupSquad.harness";
import { HULL_SCORER } from "../../support/convex/gameweekScores.harness";
import { pointsOnCard, scorerFreeLeague, scorerWithNoPosition } from "../../support/convex/matchPage.harness";
import { CENTRE_BACK, played } from "../../support/convex/positionStarts.harness";
import { ARSENAL, CHELSEA, SAKA, completeRecord } from "../../support/convex/footballRows.harness";
import { PLAYED_FROM, playGameweeks, scoutingLeague } from "../../support/convex/scouting.harness";
import { missedWords } from "../../../convex/scouting/scoutWords";

// The manager's formation a scout's report is written from (spec/19, The report; #1738): the
// lineup every other screen reads, through lineups.ts, so a slot whose starter has left the squad
// is still part of it (spec/05: the bench fills it), and once the season is over it is the
// lineup of the league's last gameweek.

/** The free agent the scout is sent to watch. */
const SCOUTED = 999;
/** The other club in holdGameweeks' matches. */
const OPPONENT = { code: 2, name: "Chelsea", shortName: "CHE" };

let t: TestConvex;
let leagueId: Id<"leagues">;
let teamId: Id<"teams">;
let scoutId: Id<"scouts">;
beforeEach(async () => {
  vi.useFakeTimers();
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) }));
  [teamId] = (await addManagers(t, leagueId, [ANN])) as [Id<"teams">];
  await holdSquad(t, leagueId, teamId);
  await holdPlayers(t, [SCOUTED]);
  scoutId = await t.run(async (ctx) => {
    for (const club of [SQUAD_CLUB, OPPONENT]) await ctx.db.insert("clubs", club);
    return ctx.db.insert("scouts", { leagueId, teamId, playerCode: SCOUTED, sentAt: Date.now(), dueAt: Date.now(), state: "out" });
  });
});

/** The "Manager's formation" line of the brief's prompt at `now`. */
const formationLine = async () => {
  const brief = await t.query(internal.scouting.scoutReports.brief, { scoutId, now: Date.now() });
  if (brief?.kind !== "brief") throw new Error(`No brief: ${JSON.stringify(brief)}`);
  return brief.prompt.split("\n").find((line) => line.startsWith("Manager's formation:"));
};

/** The line as the team's stored lineup gives it, every starter in his slot and role. */
const storedFormationLine = async () => {
  const row = await t.run((ctx) => ctx.db.query("lineups").withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", teamId)).first());
  return `Manager's formation: ${row!.starters.map((starter) => `${slotLabelOf(starter, roleIn(starter, starter.role).key)} as ${roleIn(starter, starter.role).name}`).join(", ")}.`;
};

/** The line's slots, in pitch-free order, to compare with another's. */
const slotsOf = (line: string | undefined) => line?.replace(/^Manager's formation: |\.$/g, "").split(", ").sort();

test("a starter who has left the squad still has his slot and role in the formation", async () => {
  const expected = await storedFormationLine();
  const [dropped] = STARTERS;
  await t.run(async (ctx) => {
    const held = await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect();
    await ctx.db.delete("squadPlayers", held.find(({ playerCode }) => playerCode === dropped)!._id);
  });
  // His slot is listed after those still filled, as lineups.ts gives it in `vacated`.
  expect(slotsOf(await formationLine())).toEqual(slotsOf(expected));
});

// #4306: the brief prices his matches as his card does, where his starts put him most.
test("S19.6: a scout's brief on a free agent with no position carries his points where his starts put him, as his card does", async () => {
  vi.useRealTimers();
  const league = await scorerFreeLeague();
  await scorerWithNoPosition(league, played(CENTRE_BACK, CENTRE_BACK));
  const card = await pointsOnCard(league, HULL_SCORER);
  expect(card.total).toEqual(expect.any(Number));
  const scout = await league.t.run((ctx) =>
    ctx.db.insert("scouts", { leagueId: league.leagueId, teamId: league.annsTeam, playerCode: HULL_SCORER, sentAt: Date.now(), dueAt: Date.now(), state: "out" }),
  );
  const brief = await league.t.query(internal.scouting.scoutReports.brief, { scoutId: scout, now: Date.now() });
  if (brief?.kind !== "brief") throw new Error(`No brief: ${JSON.stringify(brief)}`);
  expect(brief.prompt).toContain(`Positions: none yet.`);
  expect(brief.prompt).toContain(`minutes, ${card.total} at CB`);
});

test("once the season is over, the formation is still the newest lineup's", async () => {
  const expected = await storedFormationLine();
  vi.advanceTimersByTime((PL_GAMEWEEKS - NEXT + 1) * WEEK_MS);
  expect(await formationLine()).toBe(expected);
});

// #4447: the brief names each match's gameweek and whether he started, and how many of his club's
// finished matches in a row he has had no minutes in, so a man dropped weeks ago doesn't read as an
// ever-present (spec/19 `S19.9`: Form; Job security, will he keep starting).
test("S19.9: a scout's brief on a man unused since gameweek 2 says he had no minutes in his club's last three", async () => {
  vi.useRealTimers();
  const sides = Object.fromEntries([1, 2, 3, 4, 5].map((gameweek) => [gameweek, [ARSENAL.code, CHELSEA.code]])) as Record<number, [number, number]>;
  const league = await scoutingLeague([SAKA]);
  await playGameweeks(league.t, sides, 5, { [SAKA.code]: [1, 2] });
  const scout = await league.t.run(async (ctx) => {
    for (const gameweek of [3, 4, 5]) await ctx.db.insert("playerMatchStats", completeRecord(SAKA.code, gameweek, {}, { started: false, played: false }));
    return ctx.db.insert("scouts", { leagueId: league.leagueId, teamId: league.teams[0], playerCode: SAKA.code, sentAt: Date.now(), dueAt: Date.now(), state: "out" });
  });
  const brief = await league.t.query(internal.scouting.scoutReports.brief, { scoutId: scout, now: PLAYED_FROM + 5 * WEEK_MS });
  if (brief?.kind !== "brief") throw new Error(`No brief: ${JSON.stringify(brief)}`);
  expect(brief.prompt).toContain("- GW2 v Chelsea (home): started, 90 minutes");
  expect(brief.prompt).toContain(missedWords(3));
});
