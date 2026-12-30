// One wrong read of a match being played (#4825): a full time read sooner than any match can reach it,
// one believed that a later read says is still on, and an abandoned the feed takes back. Each match
// plays out to the same points as one read only right. The league and its match are
// sportmonksLeague.harness.ts's: Ann (Hull) plays Bob (Everton) in gameweek 6's one match.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { gameweekEnd } from "../../../../convex/gameweeks/gameweekEnd";
import { heldFixtures } from "../../../../convex/gameweekScorer/heldMatches";
import { matchWords, unabandonedSubject } from "../../../../convex/mail/letterWords";
import { HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { GAMEWEEK, LEAGUE_KICKOFF, type ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { finalRows } from "../../../support/convex/gameweekScoresMatch.harness";
import { actingAs, ADMIN } from "../../../support/convex/leagues.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../../support/convex/sportmonks.harness";
import { lateRunReads, liveRead, readLeague, statusOfMatch, tickReads } from "../../../support/convex/sportmonksLeague.harness";
import { clockRunsTo, elapse, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  // The gameweek going final asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
});

type Read = { data: RawFixture[] };
const minutesIn = (minutes: number) => LEAGUE_KICKOFF + minutes * MINUTE_MS;
const abandoned = (raw: RawFixture) => void (raw.state_id = SM_STATE.abandoned);

const scoreOf = (t: TestConvex) => t.run((ctx) => ctx.db.query("matchScores").unique());
const marksOf = (t: TestConvex) => t.run((ctx) => ctx.db.query("abandonedMatches").collect());
const recordsOf = (t: TestConvex) => t.run((ctx) => ctx.db.query("playerMatchStats").collect());
const underWay = async (t: TestConvex) => (await t.run((ctx) => gameweekEnd(ctx, (gameweek) => heldFixtures(ctx, gameweek), GAMEWEEK))).underWay;

/** The match read right: live at 20 and 40 minutes, at full time at 110. */
const RIGHT_READS: [number, Read][] = [
  [20, liveRead()],
  [40, liveRead()],
  [110, fullTimeRead()],
];

/** The match played to its lock, then each team's final points, Ann's first. */
async function lockedPoints(league: ScoresLeague): Promise<number[]> {
  const { t, annsTeam, bobsTeam } = league;
  // Its two dubious goals wait for the admin first (S24.22).
  await elapse(t, 3 * HOUR_MS);
  expect(await statusOfMatch(t)).toBe("locked");
  await clockRunsTo(t, Date.now());
  const stored = await finalRows(league);
  return [annsTeam, bobsTeam].map((teamId) => stored.find((row) => row.teamId === teamId)!.points);
}

/** The match read only right, to its final points. */
async function rightPoints(): Promise<number[]> {
  const league = await readLeague();
  for (const [minutes, read] of RIGHT_READS) await tickReads(league.t, minutesIn(minutes), read);
  return lockedPoints(league);
}

test.each([31, 47])("S07.2: one full time read at %i minutes is not believed: the match is read on live, no lock is booked and the gameweek stays open", async (wrongAt) => {
  const right = await rightPoints();
  const league = await readLeague();
  const { t } = league;
  await tickReads(t, minutesIn(20), liveRead());
  await tickReads(t, minutesIn(wrongAt), fullTimeRead());
  expect(await scoreOf(t)).toMatchObject({ state: "live" });
  expect(await statusOfMatch(t)).toBeNull();
  // spec/08: no drops or signings until the gameweek's last match is over.
  expect(await underWay(t)).toBe(true);

  await tickReads(t, minutesIn(40), liveRead());
  await elapse(t, HOUR_MS);
  expect(await statusOfMatch(t)).toBeNull();
  expect(await finalRows(league)).toEqual([]);
  expect(await underWay(t)).toBe(true);

  await tickReads(t, minutesIn(110), fullTimeRead());
  expect(await statusOfMatch(t)).toBe("complete");
  expect(await underWay(t)).toBe(false);
  expect(await lockedPoints(league)).toEqual(right);
});

test("S07.2: a match held at full time that a later read says is still being played loses its full time and its booked lock, and is read live again", async () => {
  const right = await rightPoints();
  const league = await readLeague();
  const { t } = league;
  await tickReads(t, minutesIn(20), liveRead());
  await tickReads(t, minutesIn(106), fullTimeRead());
  expect(await statusOfMatch(t)).toBe("complete");

  await lateRunReads(t, minutesIn(116), liveRead());
  expect(await scoreOf(t)).toMatchObject({ state: "live" });
  expect(await statusOfMatch(t)).toBeNull();
  expect(await underWay(t)).toBe(true);
  await tickReads(t, minutesIn(117), liveRead());
  expect(await recordsOf(t)).not.toEqual([]);
  // Past when the wrong full time would have locked it, nothing is final.
  await elapse(t, minutesIn(170) - Date.now());
  expect(await statusOfMatch(t)).toBeNull();
  expect(await finalRows(league)).toEqual([]);

  await tickReads(t, minutesIn(171), fullTimeRead());
  expect(await statusOfMatch(t)).toBe("complete");
  expect(await lockedPoints(league)).toEqual(right);
});

test("S05.6 S05.46: an abandoned the feed reads at 31 minutes comes off at its next read of the match being played, as the admin's undo takes it off, and the points come out as a match read only right", async () => {
  const right = await rightPoints();
  const league = await readLeague();
  const { t } = league;
  await tickReads(t, minutesIn(20), liveRead());
  await tickReads(t, minutesIn(31), liveRead(abandoned));
  expect(await marksOf(t)).toHaveLength(1);
  expect(await recordsOf(t)).toEqual([]);

  await tickReads(t, minutesIn(40), liveRead());
  expect(await marksOf(t)).toEqual([]);
  expect(await recordsOf(t)).not.toEqual([]);
  expect(await statusOfMatch(t)).toBeNull();
  // The letter the admin's undo sends goes, to say it counts again.
  const undone = await t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter((letter) => letter.subject === unabandonedSubject(matchWords(HULL_CITY.name, EVERTON_CLUB.name))));
  expect(undone).not.toEqual([]);

  await tickReads(t, minutesIn(110), fullTimeRead());
  expect(await lockedPoints(league)).toEqual(right);
});

test("S05.46: a match the admin marks abandoned himself stays marked, however the feed reads it after", async () => {
  const { t } = await readLeague();
  await tickReads(t, minutesIn(20), liveRead());
  vi.setSystemTime(minutesIn(31));
  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await elapse(t, 0);

  await tickReads(t, minutesIn(40), liveRead());
  await tickReads(t, minutesIn(110), fullTimeRead());
  expect(await marksOf(t)).toHaveLength(1);
  expect(await recordsOf(t)).toEqual([]);
  expect(await statusOfMatch(t)).toBe("locked");
});
