import type { Infer } from "convex/values";
import { expect, test } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import type { ScoreRead } from "../../../../convex/football/matches/scoreReads";
import { PREMIER_LEAGUE } from "../../../../convex/shared/competitions";
import type { scoreReader } from "../../../../convex/schema";
import { refusals } from "../../../../convex/shared/leagueAccess";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { actingAs } from "../../../support/convex/leagues.harness";
import { syncRun, syncWith } from "../../../support/convex/seasonSync.harness";
import { expectRefused, freshConvex, type TestConvex } from "../../../support/convex/test.harness";
import { CLUB_CODE, FIXTURE_CODE, matchIn, recordedOpening } from "../../../support/recorded/season.payloads";

// Each match's score and clock, stored (#49): written by the six-hourly sync,
// kept fresh by the live tick (tests/convex/stats/liveStats.scores.test.ts), and read a gameweek
// at a time. Where two reads disagree, the newest wins, unless it moves the other read's state back.

const FINISHED = FIXTURE_CODE.arsenalVCoventry;
const LIVE = FIXTURE_CODE.spursVCoventry;
const UPCOMING = FIXTURE_CODE.ipswichVForest;
const SPURS = { code: 6, name: "Spurs", shortName: "TOT" };
const COVENTRY = { code: CLUB_CODE.coventry, name: "Coventry City", shortName: "COV" };

const MANAGER = "manager@example.com";

async function heldScores(t: TestConvex) {
  const rows = await t.run((ctx) => ctx.db.query("matchScores").collect());
  return new Map(rows.map(({ _id, _creationTime, competition, ...row }) => [row.fixtureCode, row]));
}

test("S20.39 every score the sync writes, and every one a later read writes over, is the Premier League's", async () => {
  const t = freshConvex();
  await write(t, "live", AT, live(1, 1, 72));
  await write(t, "sixHourly", AT + MINUTE_MS, live(2, 1, 73));

  expect((await t.run((ctx) => ctx.db.query("matchScores").collect())).map(({ competition }) => competition)).toEqual([PREMIER_LEAGUE]);
});

test("the six-hourly sync stores each match's score, with no minute as it reads no clock", async () => {
  const t = freshConvex();

  const run = await syncRun(t, recordedOpening());

  const read = { readBy: "sixHourly", readAt: run.ranAt };
  expect(await heldScores(t)).toEqual(
    new Map([
      [FINISHED, { fixtureCode: FINISHED, state: "fullTime", homeGoals: 3, awayGoals: 0, minutes: null, ...read }],
      [LIVE, { fixtureCode: LIVE, state: "live", homeGoals: 2, awayGoals: 1, minutes: null, ...read }],
      [UPCOMING, { fixtureCode: UPCOMING, state: "upcoming", homeGoals: null, awayGoals: null, minutes: null, ...read }],
    ]),
  );
});

test("a sync that reads the same scores again writes none", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const before = await heldScores(t);

  const outcome = await syncWith(t, recordedOpening());

  expect(outcome).toMatchObject({ ok: true, scores: { received: 3, written: 0, problems: [] } });
  expect(await heldScores(t)).toEqual(before);
});

test("a finished match Sportmonks sends no score for is on the run row, and the score held for it stands", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const before = await heldScores(t);
  const payloads = recordedOpening();
  const finished = matchIn(payloads, FINISHED);
  finished.scores = finished.scores!.filter(({ score }) => score.participant === "home");
  matchIn(payloads, LIVE).scores!.find(({ score }) => score.participant === "home")!.score.goals = 3;

  const outcome = await syncWith(t, payloads);

  expect(outcome).toMatchObject({
    ok: true,
    scores: { received: 3, written: 1, problems: [{ fixtureCode: FINISHED, problem: `Sportmonks sent no away score for match ${FINISHED} at fullTime` }] },
  });
  const after = await heldScores(t);
  expect(after.get(FINISHED)).toEqual(before.get(FINISHED));
  expect(after.get(LIVE)).toMatchObject({ homeGoals: 3 });
});

// The rule where two reads meet, at the mutation both write through.

const AT = Date.parse("2026-10-19T20:15:00Z");
const live = (homeGoals: number, awayGoals: number, minutes: number): ScoreRead => ({
  fixtureCode: LIVE,
  state: "live",
  homeGoals,
  awayGoals,
  minutes,
});
const fullTime: ScoreRead = { ...live(2, 1, 96), state: "fullTime" };
const upcoming: ScoreRead = { fixtureCode: LIVE, state: "upcoming", homeGoals: null, awayGoals: null, minutes: null };

function write(t: TestConvex, readBy: Infer<typeof scoreReader>, readAt: number, read: ScoreRead) {
  return t.mutation(internal.football.matches.matchScores.upsertScores, { readBy, competition: PREMIER_LEAGUE, readAt, reads: [read] });
}

async function heldLive(t: TestConvex) {
  return (await heldScores(t)).get(LIVE);
}

test("a read older than the held one is not written", async () => {
  const t = freshConvex();
  await write(t, "live", AT, live(2, 1, 72));

  expect(await write(t, "sixHourly", AT - MINUTE_MS, live(1, 1, 71))).toBe(0);
  expect(await heldLive(t)).toEqual({ ...live(2, 1, 72), readBy: "live", readAt: AT });
});

test("a newer one from the other read wins at the same state", async () => {
  const t = freshConvex();
  await write(t, "live", AT, live(1, 1, 72));

  expect(await write(t, "sixHourly", AT + MINUTE_MS, live(2, 1, 73))).toBe(1);
  expect(await heldLive(t)).toEqual({ ...live(2, 1, 73), readBy: "sixHourly", readAt: AT + MINUTE_MS });
});

test("S10.21 stoppage time is held with its minute through a read with no clock, and gone once the second half starts", async () => {
  const t = freshConvex();
  const stoppage = { ...live(1, 1, 47), stoppage: 2 };
  await write(t, "live", AT, stoppage);

  await write(t, "sixHourly", AT + MINUTE_MS, { ...live(2, 1, 47), minutes: null });
  expect(await heldLive(t)).toMatchObject({ homeGoals: 2, minutes: 47, stoppage: 2 });

  // The second half's 47th minute, the same minute as sent: only the half tells them apart.
  expect(await write(t, "live", AT + 2 * MINUTE_MS, live(2, 1, 47))).toBe(1);
  expect(await heldLive(t)).toEqual({ ...live(2, 1, 47), readBy: "live", readAt: AT + 2 * MINUTE_MS });
});

test("a read lagging behind never moves the other's full time back to live", async () => {
  const t = freshConvex();
  await write(t, "live", AT, fullTime);

  expect(await write(t, "sixHourly", AT + MINUTE_MS, live(2, 1, 90))).toBe(0);
  expect(await heldLive(t)).toEqual({ ...fullTime, readBy: "live", readAt: AT, fullTimeAt: AT });
});

test("a read may move its own state back: a match abandoned and reset", async () => {
  const t = freshConvex();
  await write(t, "live", AT, live(0, 0, 20));

  expect(await write(t, "live", AT + MINUTE_MS, upcoming)).toBe(1);
  expect(await heldLive(t)).toEqual({ ...upcoming, readBy: "live", readAt: AT + MINUTE_MS });
});

test("keeps when a match was first read at full time while it stays there, and drops it once a read moves it back (#1470)", async () => {
  const t = freshConvex();
  await write(t, "live", AT, live(2, 1, 90));
  await write(t, "live", AT + MINUTE_MS, fullTime);
  await write(t, "sixHourly", AT + 5 * MINUTE_MS, { ...fullTime, homeGoals: 3 });
  expect(await heldLive(t)).toMatchObject({ readBy: "sixHourly", readAt: AT + 5 * MINUTE_MS, fullTimeAt: AT + MINUTE_MS });

  await write(t, "sixHourly", AT + 6 * MINUTE_MS, live(2, 1, 91));
  expect((await heldLive(t))?.fullTimeAt).toBeUndefined();
  await write(t, "sixHourly", AT + 9 * MINUTE_MS, fullTime);
  expect(await heldLive(t)).toMatchObject({ fullTimeAt: AT + 9 * MINUTE_MS });
});

// The read a screen makes.

test("a gameweek's matches come in kickoff order with their clubs and scores, a match with none read holding null", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const later = Date.parse("2026-10-20T19:00:00Z");
  await t.run((ctx) =>
    ctx.db.insert("fixtures", { code: 1, gameweek: 7, homeClubCode: COVENTRY.code, awayClubCode: SPURS.code, kickoff: later }),
  );

  const matches = await (await actingAs(t, MANAGER)).query(api.football.matches.matchScores.ofGameweek, { gameweek: 7 });

  expect(matches).toEqual([
    {
      fixtureCode: LIVE,
      kickoff: Date.parse("2026-10-19T19:00:00Z"),
      home: SPURS,
      away: COVENTRY,
      score: { state: "live", homeGoals: 2, awayGoals: 1, minutes: null },
    },
    { fixtureCode: 1, kickoff: later, home: COVENTRY, away: SPURS, score: null },
  ]);
});

test("a match the feed has dropped is left out of its gameweek", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", LIVE)).unique())!;
    await ctx.db.patch("fixtures", fixture._id, { droppedAt: AT });
  });

  expect(await (await actingAs(t, MANAGER)).query(api.football.matches.matchScores.ofGameweek, { gameweek: 7 })).toEqual([]);
});

test("someone signed out is refused a gameweek's matches", async () => {
  const t = freshConvex();

  await expectRefused(t.query(api.football.matches.matchScores.ofGameweek, { gameweek: 7 }), refusals.signedOut);
});
