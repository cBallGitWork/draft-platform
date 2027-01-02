import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { slotLabelOf } from "../../../convex/lineup/pitch";
import { roleIn } from "../../../convex/lineup/roles";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { addManagers, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { holdPlayers, holdSquad, NEXT, SQUAD_CLUB, STARTERS } from "../../support/convex/lineupSquad.harness";
import { HULL_SCORER } from "../../support/convex/gameweekScores.harness";
import { pointsOnCard, scorerFreeLeague, scorerWithNoPosition } from "../../support/convex/matchPage.harness";
import { CENTRE_BACK, played } from "../../support/convex/positionStarts.harness";
import { ARSENAL, CHELSEA, COVENTRY, RICE, SAKA, completeRecord, insertLockedStatus } from "../../support/convex/footballRows.harness";
import { PLAYED_FROM, playGameweeks, scoutingLeague } from "../../support/convex/scouting.harness";
import { missedWords, NO_MINUTES_WORDS } from "../../../convex/scouting/scoutWords";
import { MINUTES_STAT, STARTS_STAT } from "../../../convex/stats/matchRecords";

// The manager's formation a scout's report is written from (spec/19, The report; #1738): the
// lineup every other screen reads, through lineups.ts, so a slot whose starter has left the squad
// is still part of it (spec/05: the bench fills it), and once the season is over it is the
// lineup of the league's last gameweek.

/** The free agent the scout is sent to watch. */
const SCOUTED = 999;
/** The other club in holdGameweeks' matches. */
const OPPONENT = { clubId: 2, name: "Chelsea", shortName: "CHE" };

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
    return ctx.db.insert("scouts", { leagueId, teamId, playerId: SCOUTED, sentAt: Date.now(), dueAt: Date.now(), state: "out" });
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
    await ctx.db.delete("squadPlayers", held.find(({ playerId }) => playerId === dropped)!._id);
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
    ctx.db.insert("scouts", { leagueId: league.leagueId, teamId: league.annsTeam, playerId: HULL_SCORER, sentAt: Date.now(), dueAt: Date.now(), state: "out" }),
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
  const sides = Object.fromEntries([1, 2, 3, 4, 5].map((gameweek) => [gameweek, [ARSENAL.clubId, CHELSEA.clubId]])) as Record<number, [number, number]>;
  const league = await scoutingLeague([SAKA]);
  await playGameweeks(league.t, sides, 5, { [SAKA.playerId]: [1, 2] });
  const scout = await league.t.run(async (ctx) => {
    for (const gameweek of [3, 4, 5]) await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, gameweek, {}, { started: false, played: false }));
    return ctx.db.insert("scouts", { leagueId: league.leagueId, teamId: league.teams[0], playerId: SAKA.playerId, sentAt: Date.now(), dueAt: Date.now(), state: "out" });
  });
  const brief = await league.t.query(internal.scouting.scoutReports.brief, { scoutId: scout, now: PLAYED_FROM + 5 * WEEK_MS });
  if (brief?.kind !== "brief") throw new Error(`No brief: ${JSON.stringify(brief)}`);
  expect(brief.prompt).toContain("- GW2 v Chelsea (home): started, 90 minutes");
  expect(brief.prompt).toContain(missedWords(3));
});

/** Ann's scout on `playerId` in the league, and the prompt of his brief at `now`. */
const briefPrompt = async (league: Awaited<ReturnType<typeof scoutingLeague>>, playerId: number, now: number) => {
  const scout = await league.t.run((ctx) => ctx.db.insert("scouts", { leagueId: league.leagueId, teamId: league.teams[0], playerId, sentAt: now, dueAt: now, state: "out" }));
  const brief = await league.t.query(internal.scouting.scoutReports.brief, { scoutId: scout, now });
  if (brief?.kind !== "brief") throw new Error(`No brief: ${JSON.stringify(brief)}`);
  return brief.prompt;
};

/** Arsenal v Chelsea in each of gameweeks 1 to 6. */
const ARSENAL_CHELSEA = Object.fromEntries([1, 2, 3, 4, 5, 6].map((gameweek) => [gameweek, [ARSENAL.clubId, CHELSEA.clubId]])) as Record<number, [number, number]>;

// #4584: his club's match counts once it is read at full time, though its gameweek's last match,
// a day later, isn't yet, and that gameweek's start isn't recorded yet either.
test("S19.9: mid-gameweek, a scout's brief counts his club's match read at full time, played in or left out of", async () => {
  vi.useRealTimers();
  const league = await scoutingLeague([SAKA, RICE]);
  await playGameweeks(league.t, ARSENAL_CHELSEA, 6, { [SAKA.playerId]: [1, 2, 3, 4, 5, 6], [RICE.playerId]: [1] });
  const gameweek7 = PLAYED_FROM + 6 * WEEK_MS;
  await league.t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { fixtureId: 7, gameweek: 7, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: gameweek7 });
    await insertLockedStatus(ctx, 7, gameweek7);
    await ctx.db.insert("fixtures", { fixtureId: 70, gameweek: 7, homeClubId: COVENTRY.clubId, awayClubId: 20, kickoff: gameweek7 + DAY_MS });
    await ctx.db.insert("playerMatchStats", completeRecord(RICE.playerId, 7, { [MINUTES_STAT]: 90, [STARTS_STAT]: 1 }));
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, 7, {}, { started: false, played: false }));
  });
  const sunday = gameweek7 + DAY_MS / 2;
  expect(await briefPrompt(league, RICE.playerId, sunday)).toContain(missedWords(0));
  expect(await briefPrompt(league, SAKA.playerId, sunday)).toContain(missedWords(1));
});

// #5045: the report names him as the lists do, never by the legal name Sportmonks sends beside it.
test("S19.9: a scout's brief names the man by the name he goes by, never his legal name", async () => {
  vi.useRealTimers();
  const league = await scoutingLeague([SAKA]);
  const prompt = await briefPrompt(league, SAKA.playerId, PLAYED_FROM);
  expect(SAKA.fullName).not.toBe(SAKA.name);
  expect(prompt).toContain(`Player: ${SAKA.name}, ${ARSENAL.name}.`);
  expect(prompt).not.toContain(SAKA.fullName);
});

// #4584: a man with no minutes this season may have joined since his club's matches, so they
// aren't counted against him; one who played and then sat out still has his run counted.
test("S19.9: a scout's brief on a man with no minutes this season says so, with no count of his club's matches", async () => {
  vi.useRealTimers();
  const league = await scoutingLeague([SAKA, RICE]);
  await playGameweeks(league.t, ARSENAL_CHELSEA, 5, { [SAKA.playerId]: [1, 2] });
  const after = PLAYED_FROM + 5 * WEEK_MS;
  const signing = await briefPrompt(league, RICE.playerId, after);
  expect(signing).toContain(NO_MINUTES_WORDS);
  expect(signing).not.toContain(missedWords(5));
  expect(await briefPrompt(league, SAKA.playerId, after)).toContain(missedWords(3));
});
