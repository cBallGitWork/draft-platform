// The scores league (gameweekScores.harness.ts) with its one match read from Sportmonks: Ann (Hull)
// plays Bob (Everton) in gameweek 6, the recorded Old Firm sent as Hull v Everton. For what the live
// tick and late stats do for the leagues.

import { vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { CRON_TRIGGER } from "../../../convex/heartbeats/heartbeat";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import type { RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import { MINUTE_MS } from "../../../convex/shared/time";
import { SM, sportmonksLiveRead } from "../recorded/sportmonks.payloads";
import { holdHullAndEverton, HULL_SCORER, LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "./gameweekScores.harness";
import { EVERTON, HULL, HULL_EVERTON } from "./matchStats.harness";
import { mcCowanSent, premierLeagueOn, stubSportmonks } from "./sportmonks.harness";
import { BELLOUMI, DEWSBURY_HALL, TZOLAKIS } from "./teamPoints.harness";
import { elapse, type TestConvex } from "./test.harness";

/** The recorded read's clock: 67 minutes played. */
export const LEAGUE_LIVE_READ = LEAGUE_KICKOFF + 82 * MINUTE_MS;

/** The recording's match, clubs and men, and whom each is sent as. */
const SENT_AS = new Map<unknown, number>([
  [SM.oldFirm, HULL_EVERTON],
  [SM.celtic, HULL],
  [SM.rangers, EVERTON],
  [SM.kyogo, HULL_SCORER],
  [SM.schmeichel, TZOLAKIS],
  [SM.mcCowan, BELLOUMI],
  [SM.tavernier, DEWSBURY_HALL],
]);
const ID_FIELDS = new Set(["id", "fixture_id", "participant_id", "team_id", "player_id", "related_player_id"]);
export const asHullEverton = (read: { data: RawFixture[] }): { data: RawFixture[] } =>
  JSON.parse(JSON.stringify(read), (field, value: unknown) => (ID_FIELDS.has(field) ? (SENT_AS.get(value) ?? value) : value));

/** The recorded read with every man who played sent, then changed by `change`. */
export function liveRead(change: (raw: RawFixture) => void = () => {}): { data: RawFixture[] } {
  const read = sportmonksLiveRead();
  mcCowanSent(read.data[0]);
  change(read.data[0]);
  return read;
}

/** Hull's scorer given `goals` where the recording has two. */
export const scorerWith = (goals: number) => (raw: RawFixture) =>
  void (raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details!.find((detail) => detail.type_id === 52)!.data!.value = goals);

/** The goal (`eventId`) sent with `assister` (a recorded man's id) as its assister, in its event and
 *  in his own stats, one assist more. */
export const assistedBy = (eventId: number, assister: number) => (raw: RawFixture) => {
  raw.events!.find(({ id }) => id === eventId)!.related_player_id = assister;
  const details = raw.lineups!.find((man) => man.player_id === assister)!.details!;
  const assists = details.find((detail) => detail.type_id === SPORTMONKS_STAT_IDS.assists);
  if (assists === undefined) details.push({ type_id: SPORTMONKS_STAT_IDS.assists, data: { value: 1 } });
  else assists.data!.value = Number(assists.data!.value ?? 0) + 1;
};

/** The scores league, both clubs held, its match one Sportmonks reads. */
export async function readLeague(): Promise<ScoresLeague> {
  const league = await scoresLeague();
  await holdHullAndEverton(league);
  await premierLeagueOn(league.t);
  await matchIs(league.t, { competition: PREMIER_LEAGUE });
  return league;
}
export const matchIs = (t: TestConvex, fields: { competition: number }) => t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, fields));

export const statusOfMatch = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").unique())?.state ?? null);
export const matchDelayedFrom = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("livePointsDelays").unique())?.delayedFrom ?? null);

type Read = { data: RawFixture[] } | null;
/** Sportmonks answering `read` as Hull v Everton, refusing with none. */
function sending(read: Read) {
  const fetch = vi.fn(async (_url: string) => (read === null ? new Response(null, { status: 503 }) : Response.json(asHullEverton(read))));
  stubSportmonks(fetch);
  return fetch;
}
/** One live tick at `at`, and what it asks for at once. */
export async function tickReads(t: TestConvex, at: number, read: Read) {
  vi.setSystemTime(at);
  sending(read);
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  await elapse(t, 0);
}
/** One late-stats run at `at`, by the cron, and what it asks for at once. */
export async function lateRunReads(t: TestConvex, at: number, read: Read, trigger: "cron" | "manual" = CRON_TRIGGER) {
  vi.setSystemTime(at);
  const fetch = sending(read);
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger });
  await elapse(t, 0);
  return fetch;
}
