// The live tick's tests' shared setup: Hull v Everton, recorded finished, replayed as if live. Each
// stage is cut from the finished read: a man's every stat grows with his share of his minutes on the
// pitch, his goals, assists and yellow cards land with the match's events, and the score, events and
// commentary are those so far. As Sportmonks sends it, a stat at nought is left out. The last stage is
// the recording itself, at full time.

import type { Infer } from "convex/values";
import { vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { commentLines } from "../../../convex/football/feed/sportmonksCommentLines";
import { sportmonksCommentaryRead } from "../../../convex/football/feed/sportmonksCommentary";
import { LINEUP_STARTER, SM_EVENT_TYPE, SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import { mapSportmonksMatch } from "../../../convex/football/feed/sportmonksMatch";
import type { RawEvent, RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import type { matchStatsState } from "../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { MINUTE_MS, seasonStartYear } from "../../../convex/shared/time";
import { recordedGw6, recordedMatch, type Gw6Payloads } from "../recorded/gw6.payloads";
import { withScore } from "../recorded/season.payloads";
import { fakeFeeds, heldMatch, KICKOFF, mergedHullEverton } from "./matchStats.harness";
import { TOKEN } from "./sportmonks.harness";
import type { TestConvex } from "./test.harness";

const HALF_TIME_MINUTE = 45;
const secondHalfOf = (match: RawFixture) => match.periods!.find(({ description }) => description === "2nd-half")!;

/** The minute the match ran to, its last stage before full time. */
export const REPLAY_MINUTES = secondHalfOf(recordedGw6().match).minutes!;

/** Each event-timed stat's type, and whose event it is. */
const EVENT_STATS: ReadonlyMap<number, (event: RawEvent, man: number) => boolean> = new Map([
  [SPORTMONKS_STAT_IDS.goals_scored, (event, man) => event.type_id === SM_EVENT_TYPE.goal && event.player_id === man],
  [SPORTMONKS_STAT_IDS.assists, (event, man) => event.type_id === SM_EVENT_TYPE.goal && event.related_player_id === man],
  [SPORTMONKS_STAT_IDS.yellow_cards, (event, man) => event.type_id === SM_EVENT_TYPE.yellowCard && event.player_id === man],
]);

/** A count so far: this share of the final one, a decimal (0.62) keeping its places. */
function shareOf(final: number, share: number): number {
  const places = Number.isInteger(final) ? 1 : 100;
  return Math.floor(final * share * places) / places;
}

/** Gameweek 6 as Sportmonks would send it `minute` minutes into Hull v Everton. */
export function stagedGw6(minute: number): Gw6Payloads {
  const payloads = recordedGw6();
  const { match } = payloads;
  const subs = match.events!.filter(({ type_id }) => type_id === SM_EVENT_TYPE.substitution);
  match.events = match.events!.filter((event) => event.minute! <= minute);
  match.comments = match.comments!.filter((line) => (line.minute ?? 0) <= minute);
  for (const man of match.lineups!) {
    const on = man.type_id === LINEUP_STARTER ? 0 : subs.find(({ player_id }) => player_id === man.player_id)?.minute;
    const off = subs.find(({ related_player_id }) => related_player_id === man.player_id)?.minute ?? REPLAY_MINUTES;
    const share = on === undefined ? 0 : Math.min(1, Math.max(0, (minute - on!) / (off - on!)));
    man.details = man.details!
      .map(({ type_id, data }) => {
        const his = EVENT_STATS.get(type_id);
        const value = his === undefined ? shareOf(data!.value as number, share) : match.events!.filter((event) => his(event, man.player_id!)).length;
        return { type_id, data: { value } };
      })
      .filter(({ data }) => data.value !== 0);
  }
  for (const stat of match.statistics!) stat.data = { value: shareOf(stat.data!.value as number, minute / REPLAY_MINUTES) };
  const last = match.events.filter(({ type_id }) => type_id === SM_EVENT_TYPE.goal).at(-1);
  const [home, away] = (last?.result ?? "0-0").split("-").map(Number);
  const inFirstHalf = minute <= HALF_TIME_MINUTE;
  withScore(match, inFirstHalf ? SM_STATE.firstHalf : SM_STATE.secondHalf, home, away);
  const [first, second] = match.periods!;
  match.periods = inFirstHalf ? [{ ...first, ticking: true, minutes: minute }] : [first, { ...second, ticking: true, minutes: minute }];
  return payloads;
}

/** When the tick for a stage runs: a minute of play a minute of the clock, with fifteen for half-time
 *  after the 45th, so full time comes no sooner than a real one can (#4825). */
export const stageTime = (minute: number) => KICKOFF + (minute > 45 ? minute + HALF_TIME_MINUTES : minute) * MINUTE_MS;
const HALF_TIME_MINUTES = 15;

/** One tick at `time` against `payloads`, its fake fetch, and the newest tick row then. */
export async function tickAt(t: TestConvex, time: number, payloads: Gw6Payloads, refuse?: string) {
  vi.setSystemTime(time);
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  const fetch = fakeFeeds(payloads, refuse);
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  return { fetch, latest: await newestTick(t) };
}

/** The live tick's newest row; undefined before one is written. */
export const newestTick = async (t: TestConvex) => (await t.run((ctx) => ctx.db.query("sportmonksLiveTicks").order("desc").first())) ?? undefined;

/** Hull v Everton's held records by player code, without Convex's own fields. */
export async function heldRecords(t: TestConvex) {
  const { records } = await heldMatch(t);
  return new Map([...records].map(([code, { _id, _creationTime, ...record }]) => [code, record]));
}

/** Hull v Everton's records as the mapper gives them from `payloads`, held in `state`, each the
 *  Premier League's (S20.39). */
export function recordsIn(payloads: Gw6Payloads, state: Infer<typeof matchStatsState>) {
  return new Map(mergedHullEverton(payloads).map((record) => [record.playerCode, { ...record, state, competition: PREMIER_LEAGUE, season: seasonStartYear(KICKOFF) }]));
}

/** Hull v Everton's commentary as the tick writes it from `match`, by default the full-time read. */
export function commentaryRead(match: RawFixture = recordedMatch()) {
  const { events, comments, score, nameById } = mapSportmonksMatch(match);
  const clubs = { home: "HUL", away: "EVE" };
  return sportmonksCommentaryRead({ events, comments: commentLines(comments, nameById).lines, score, clubs, nameById, ruledAssists: [] });
}
