import { expect, test, vi } from "vitest";
import { COMMENTARY_BEHIND_MINUTES } from "../../../convex/football/matches/matchCommentary";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { MINUTE_MS } from "../../../convex/shared/time";
import { setLines } from "../../support/convex/footballRows.harness";
import {
  annsScoredGame,
  EVERTON_STARTERS,
  GAMEWEEK,
  HULL_BENCH,
  HULL_KEEPER,
  HULL_SCORER,
  keepDeadline,
  lineupOf,
  nameOf,
  PHILLIPS,
  scoresLeague,
  slotOf,
  type ScoresLeague,
} from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, liveRecords, scoreRead } from "../../support/convex/gameweekScoresMatch.harness";
import { MIDFIELD_GOAL } from "../../support/convex/gameweekScoresFixes.harness";
import { ANN } from "../../support/convex/leagues.harness";
import { holdLines, matchAs, matchLeague, storedLine, STREAM_BEHIND_SINCE_KICKOFF } from "../../support/convex/matchPage.harness";
import { HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";

// The matchup's commentary (#434; spec/10, The matchup): Hull v Everton's stored lines as Ann's
// matchup reads them, Ann fielding Hull and Bob Everton, each line priced for the men it names.

test("the commentary is the match's stored lines, the goal priced for its scorer, the full-time line listing both lineups' men's points, and says when delayed", async () => {
  const league = await scoresLeague();
  expect((await annsScoredGame(league, GAMEWEEK)).commentary).toEqual({ kind: "read", lines: [], delayed: false });

  await fullTimeRecords(league);
  const scorer = await nameOf(league, HULL_SCORER);
  await holdLines(
    league,
    [storedLine(3, "FT HUL 1–2 EVE", 1, "end 14"), storedLine(2, `64' GOAL ${scorer}`, 64, "goal", [HULL_SCORER]), storedLine(1, "KO HUL v EVE", 0, "start")],
    STREAM_BEHIND_SINCE_KICKOFF,
  );

  const { commentary, team, opponent } = await annsScoredGame(league, GAMEWEEK);
  if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
  const scorerSlot = slotOf(team, HULL_SCORER);
  expect(commentary.delayed).toBe(true);
  expect(commentary.lines[1].text).toBe(`64' GOAL ${scorer}`);
  // The kick-off line names both lineups' men in the match, the scorer among them.
  expect(commentary.lines[2].text).toMatch(/^KO HUL v EVE: /);
  expect(commentary.lines[2].text).toContain(scorer);
  expect(commentary.lines[2].about).toEqual(expect.arrayContaining([HULL_SCORER, EVERTON_STARTERS[0].playerId]));
  expect(commentary.lines[1].points).toBe(`+${MIDFIELD_GOAL}`);
  expect(commentary.lines[0].text).toMatch(/^FT HUL 1–2 EVE: /);
  expect(commentary.lines[0].text).toContain(`${scorer} ${scorerSlot.points}`);
  const evertonKeeper = EVERTON_STARTERS[0].playerId;
  expect(commentary.lines[0].text).toContain(`${await nameOf(league, evertonKeeper)} ${slotOf(opponent, evertonKeeper).points}`);
  // Phillips, Hull's unused keeper, didn't play, so isn't listed.
  expect(commentary.lines[0].text).not.toContain(await nameOf(league, PHILLIPS));
});

// "If the commentary stream falls behind or stops, the matchup and the match page say so" (spec/10,
// The commentary; #917): with the live tick stopped, nothing reads the stream to mark it, so the
// read judges it, the match clock run on from the held score's read.
test("with the tick stopped mid-match, the commentary says delayed once its newest line trails the clock by over 10 minutes", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  const readAt = Date.now();
  await scoreRead(league, "live", 60);
  await holdLines(league, [storedLine(2, "58' YELLOW Bench", 58, "yellow card"), storedLine(1, "KO HUL v EVE", 0, "start")]); // one-home-ok: the feed's event type, not words on screen
  const delayedAt = async (minutesLater: number) => {
    vi.setSystemTime(readAt + minutesLater * MINUTE_MS);
    const { commentary } = await annsScoredGame(league, GAMEWEEK);
    if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
    return commentary.delayed;
  };

  expect(await delayedAt(0)).toBe(false);
  // The clock at 68', ten behind the newest line: not over.
  expect(await delayedAt(COMMENTARY_BEHIND_MINUTES - 2)).toBe(false);
  expect(await delayedAt(COMMENTARY_BEHIND_MINUTES - 1)).toBe(true);

  // At half-time and at full time the clock stops, so nothing trails it.
  await scoreRead(league, "halfTime", 60);
  expect(await delayedAt(COMMENTARY_BEHIND_MINUTES + 5)).toBe(false);
  await scoreRead(league, "fullTime", 90);
  expect(await delayedAt(COMMENTARY_BEHIND_MINUTES + 30)).toBe(false);
});

// Craig, 2 Jan 2027, which replaces his 1 Dec 2026 answer on #2856: the column holds only what moves
// the team's score, and the line still shows a bench man's points, marked as the bench's.
test("S10.38 a line naming a man on a lineup's bench shows his points, says he is on the bench, and leaves his team's column empty", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  const benchMan = HULL_BENCH.find((code) => code !== HULL_KEEPER)!;
  const booked = storedLine(1, "80' YELLOW Bench", 80, "yellow card", [benchMan]); // one-home-ok: the feed's event type, not words on screen
  await holdLines(league, [booked]);
  const { commentary, team } = await annsScoredGame(league, GAMEWEEK);
  expect(lineupOf(team).bench.map((slot) => slot.playerId)).toContain(benchMan);
  const line = { key: `${HULL_EVERTON}:1`, text: booked.text, points: "−1", about: [benchMan], columns: [null, null], score: null, bench: [await nameOf(league, benchMan)] };
  expect(commentary).toEqual({ kind: "read", lines: [line], delayed: false });
  // Hull's score still counts only the men whose points count: the booking takes nothing off it.
  expect(slotOf(team, benchMan).counts).toBe(false);
});

// spec/05, Team instructions: they score every starter and every bench man who comes on, so a bench
// man not on is priced without them in the commentary, as his greyed slot is (S10.3).
test("S10.3 a booked bench man who hasn't come on shows no team instruction line, and one who came on does, on the matchup and the match page", async () => {
  const league = await matchLeague();
  // Ann picked none, so her lineup plays its formation's default pair, this one among them.
  const bookingCostsTwo = { instruction: "playOutFromTheBack", lines: [{ stats: [{ stat: "yellow_cards", weight: 1 }], every: 1, points: -2 }] };
  await league.t.run((ctx) => holdSiteScoring(ctx, { scoring: { ...FIRST_SCORING, instructions: [bookingCostsTwo] }, kind: "fix" }));
  await fullTimeRecords(league);
  // Phillips didn't play, so Hull's keeper came on for him; Belloumi stays on the bench.
  const benchMan = HULL_BENCH.find((code) => code !== HULL_KEEPER)!;
  await holdLines(league, [storedLine(2, "80' YELLOW Keeper", 80, "yellow card", [HULL_KEEPER]), storedLine(1, "70' YELLOW Bench", 70, "yellow card", [benchMan])]); // one-home-ok: the feed's event type, not words on screen
  const screens = [(await annsScoredGame(league, GAMEWEEK)).commentary, (await matchAs(league, ANN))!.commentary].map((commentary) => {
    if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
    return commentary.lines.map(({ text, points }) => [text, points]);
  });
  const lines = [
    [`80' ${await nameOf(league, HULL_KEEPER)}: Play out from the back`, "−2"],
    ["80' YELLOW Keeper", "−1"],
    ["70' YELLOW Bench", "−1"],
  ];
  expect(screens).toEqual([lines, lines]);
  const { team } = await annsScoredGame(league, GAMEWEEK);
  expect([slotOf(team, benchMan).counts, slotOf(team, HULL_KEEPER).counts]).toEqual([false, true]);
});

/** Hull's scorer's goal, as the live tick stores its line. */
const SCORERS_GOAL = "64' GOAL Scorer";

/** Each line's words and worth once the scorer's goal is stored, on Ann's matchup and on the match page. */
async function goalOnBothScreens(league: ScoresLeague) {
  await fullTimeRecords(league);
  await holdLines(league, [storedLine(1, SCORERS_GOAL, 64, "goal", [HULL_SCORER])]);
  return [(await annsScoredGame(league, GAMEWEEK)).commentary, (await matchAs(league, ANN))!.commentary].map((commentary) => {
    if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
    return commentary.lines.map(({ text, points }) => [text, points]);
  });
}

// spec/10, The commentary (S10.3): a move of a man's team instructions has its own line, on both screens.
test("S10.3 a goal that moves the scorer's team instruction shows the instruction's own line above it, on the matchup and the match page", async () => {
  const league = await matchLeague();
  // Ann picked none, so her lineup plays its formation's default pair, this one among them.
  const goalAPoint = { instruction: "playOutFromTheBack", lines: [{ stats: [{ stat: "goals_scored", weight: 1 }], every: 1, points: 1 }] };
  await league.t.run((ctx) => holdSiteScoring(ctx, { scoring: { ...FIRST_SCORING, instructions: [goalAPoint] }, kind: "fix" }));
  const lines = [
    [`64' ${await nameOf(league, HULL_SCORER)}: Play out from the back`, "+1"],
    [SCORERS_GOAL, `+${MIDFIELD_GOAL}`],
  ];
  expect(await goalOnBothScreens(league)).toEqual([lines, lines]);
});

test("S22.19 in a classic league a goal is priced by the scorer's line, not the midfield slot he fills, on the matchup and the match page", async () => {
  const league = await matchLeague(true);
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "FWD"]])));
  await keepDeadline(league);
  // A goal is 4 to a forward in classic's set (`S22.13`).
  const lines = [[SCORERS_GOAL, "+4"]];
  expect(await goalOnBothScreens(league)).toEqual([lines, lines]);
});

/** Hull v Everton's merged records, Hull's scorer having played `minutes`. */
const scorerAt = (minutes: number) =>
  mergedHullEverton().map((record) => (record.playerId === HULL_SCORER ? { ...record, stats: { ...record.stats, minutes } } : record));

/** The matchup's commentary lines, each with its points where it has any. */
async function commentaryLines(league: ScoresLeague) {
  const { commentary } = await annsScoredGame(league, GAMEWEEK);
  if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
  return commentary.lines.map(({ text, points }) => (points === null ? text : `${text} | ${points}`));
}

// The issue's case (#4141): the live reads last showed him on 59 minutes and only the full-time
// read takes him past 60, so the step is the full-time read's, at the end of the match.
test("S10.24 a total that first moves his points in the full-time read gets its line, at the end of the match", async () => {
  const league = await scoresLeague();
  await liveRecords(league, scorerAt(59), 59);
  await fullTimeRecords(league, scorerAt(61));
  await holdLines(league, [storedLine(2, "FT HUL 1–2 EVE", 1, "end 14"), storedLine(1, "KO HUL v EVE", 0, "start")]);

  const lines = await commentaryLines(league);
  const scorer = await nameOf(league, HULL_SCORER);
  // Untimed, as the clock had stopped, and the match's newest line, above even the live reads' steps.
  expect(lines[0]).toBe(`${scorer}: 61 minutes | +1`);
  expect(lines.filter((line) => line.startsWith(`${scorer}:`) || line.startsWith(`~59' ${scorer}:`))).toEqual([lines[0]]);
});

test("S10.24 a correction before the lock that moves his points is a step; a full-time read moving nothing stores none", async () => {
  const league = await scoresLeague();
  await liveRecords(league, scorerAt(61), 61);
  const live = await league.t.run((ctx) => ctx.db.query("thresholdStepReads").collect());
  await fullTimeRecords(league, scorerAt(61));
  expect(await league.t.run((ctx) => ctx.db.query("thresholdStepReads").collect())).toEqual(live);

  await fullTimeRecords(league, scorerAt(59));
  const rows = await league.t.run((ctx) => ctx.db.query("thresholdStepReads").collect());
  expect(rows.at(-1)).toMatchObject({ minute: null, fullTime: true });
  expect(rows.at(-1)?.steps).toContainEqual({ playerId: HULL_SCORER, stat: "minutes", from: 61, to: 59, minutes: 59, minutesBefore: 61 });
});

// A full-time read cut off for him, or leaving him out, keeps his last read (S10.12), so it moves
// nothing and stores no step: never a false "59 minutes, −1".
test("S10.12 a full-time read cut off for him, or leaving him out, stores no threshold step", async () => {
  const league = await scoresLeague();
  await liveRecords(league, scorerAt(61), 61);
  const stepReads = () => league.t.run((ctx) => ctx.db.query("thresholdStepReads").collect());
  const live = await stepReads();
  const cutOff = scorerAt(61).map((record) => (record.playerId === HULL_SCORER ? { ...record, arrived: false, stats: {} } : record));
  await fullTimeRecords(league, cutOff);
  await fullTimeRecords(league, scorerAt(61).filter(({ playerId }) => playerId !== HULL_SCORER));
  expect(await stepReads()).toEqual(live);
});
