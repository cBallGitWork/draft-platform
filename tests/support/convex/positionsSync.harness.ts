// The positions tests' shared setup: Sportmonks faked from the recorded payloads, one positions read
// run against them, a player's positions read back, and a deployment synced with Newcastle's men held.

import { vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { leagueSeasonsUrl, lineupsUrl, POSITIONS_SQUAD_INCLUDES, scheduleUrl, seasonTeamsUrl } from "../../../convex/football/feed/sportmonksUrls";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS } from "../../../convex/shared/time";
import { BRENTFORD_CODE, NEWCASTLE, PLAYER, recordedPositions, type PositionsPayloads } from "../recorded/positions.payloads";
import { ADMIN, actingAs } from "./leagues.harness";
import { premierLeagueAlone } from "./seasonSync.harness";
import { fakeFetch, freshConvex, type TestConvex } from "./test.harness";

/** Sportmonks answering with `payloads`, any lineups asked for the ones it holds. */
function fakePositions({ league, teams, schedules, matches }: PositionsPayloads) {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const bodies = new Map<string, unknown>([
    [leagueSeasonsUrl(PREMIER_LEAGUE), { data: league }],
    [seasonTeamsUrl(league.currentseason!.id, 1, POSITIONS_SQUAD_INCLUDES), { data: teams, pagination: { has_more: false } }],
    ...Object.entries(schedules).map(([season, stages]): [string, unknown] => [scheduleUrl(Number(season)), { data: stages }]),
  ]);
  const seasonReads = fakeFetch(bodies);
  return async (url: string) => {
    const ids = /multi\/([\d,]+)/.exec(url)?.[1].split(",").map(Number);
    if (ids === undefined || url !== lineupsUrl(ids)) return seasonReads(url);
    return Response.json({ data: ids.flatMap((id) => byId.get(id) ?? []) });
  };
}

/** One read against `payloads`, by hand, and the outcome it recorded. */
export async function syncPositionsWith(t: TestConvex, payloads: PositionsPayloads) {
  await premierLeagueAlone(t);
  vi.stubGlobal("fetch", fakePositions(payloads));
  await t.action(internal.football.feed.sportmonksPositionsSync.run, { trigger: "manual" });
  const [latest] = await t.query(internal.football.feed.sportmonksPositionsSync.latest, {});
  return latest.outcome;
}

/** The admin, signed in: every function in playerPositions.ts is his alone. */
export function asAdmin(t: TestConvex) {
  vi.stubEnv("ADMIN_EMAIL", ADMIN);
  return actingAs(t, ADMIN);
}

/** Positions from starts waiting for the admin's yes, as he can have them (spec/06 `S06.22` has them count at once). */
export const startsWaitForApproval = async (t: TestConvex) =>
  (await asAdmin(t)).mutation(api.positions.positionSettings.setApproveMode, { approveMode: "proposals" });

/** A player's positions, as `{position: source}` with "?" on each unconfirmed, e.g. `{W: "label?"}`. */
export async function heldPositions(t: TestConvex, code: number): Promise<Record<string, string>> {
  const { positions } = await (await asAdmin(t)).query(api.positions.playerPositions.ofPlayer, { playerId: code });
  return Object.fromEntries(positions.map((held) => [held.position, held.source + (held.confirmed ? "" : "?")]));
}

/** The men in Newcastle's recorded squad. */
export const newcastleMen = () => recordedPositions().teams.find(({ id }) => id === NEWCASTLE.code)!.players!;

/** The clubs `synced` holds, as the six-hourly read names them (#21). */
export const SYNCED_CLUBS = [
  { clubId: NEWCASTLE.code, name: "Newcastle", shortName: "NEW" },
  { clubId: BRENTFORD_CODE, name: "Brentford", shortName: "BRE" },
];

/** Synced from the recorded payloads, with Newcastle's men, Brentford's keeper and their clubs
 *  held as the six-hourly read holds them (#21). */
export async function synced(): Promise<TestConvex> {
  const t = freshConvex();
  await syncPositionsWith(t, recordedPositions());
  await t.run(async (ctx) => {
    for (const club of SYNCED_CLUBS) await ctx.db.insert("clubs", club);
    for (const { player_id, player } of newcastleMen()) {
      const name = player!.display_name!;
      await ctx.db.insert("players", { playerId: player_id, name, fullName: name, clubId: NEWCASTLE.code });
    }
    await ctx.db.insert("players", { playerId: PLAYER.kelleher, name: "Kelleher", fullName: "Caoimhín Kelleher", clubId: BRENTFORD_CODE });
  });
  return t;
}

/** A positions sync that read its starts, as its run records it. */
export const SYNC_READ = {
  ok: true as const,
  matchesRead: 1,
  matchesLeft: 0,
  startsAdded: 1,
  labelsReceived: 0,
  labelsChanged: 0,
  unknownFormations: [],
  unknownLabels: [],
};

/** Records a positions sync run on `day` (days since the epoch), read unless `outcome` says otherwise. */
export const positionsSyncRanOnDay = (t: TestConvex, day: number, outcome: Doc<"sportmonksPositionsSyncs">["outcome"] = SYNC_READ) =>
  t.run((ctx) => ctx.db.insert("sportmonksPositionsSyncs", { trigger: "manual", ranAt: day * DAY_MS, outcome }));
