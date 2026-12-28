// The mini beta's end-to-end setup (#36): a league of four, its players assigned rather than
// drafted, playing gameweek 6 as recorded, every step through the entry points the app and the
// crons call. Nothing here writes a table by hand but each eleven's shape (`standInShape`).
//
// The world it plays in is the recorded gameweek 6, cut so it can finish: the only match recorded
// whole is Hull v Everton, and a gameweek is final only once every match held in it has locked, so the
// season's schedule is cut to that one match. Its 40 men fill most of four squads, and four of the
// season's others the rest. Their clubs have no match held, so they blank. The clock starts the week
// before, so the league is made before gameweek 6 begins.

import { vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { positionOfSlot, type Cell } from "../../../convex/lineup/pitch";
import { ANTHROPIC_MESSAGES_URL } from "../../../convex/outbound/claude";
import { ANTHROPIC_KEY_SETTING } from "../../../convex/outbound/deploymentSettings";
import { RESEND_EMAILS_URL } from "../../../convex/outbound/email";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { MINUTE_MS } from "../../../convex/shared/time";
import { FULL_STATS, MATCH, seasonAsRead, type Gw6Payloads } from "../recorded/gw6.payloads";
import { matchIn, notStarted, seasonRounds } from "../recorded/season.payloads";
import { EVERTON_STARTERS, HULL_AFTER_SUB } from "./gameweekScores.harness";
import { actingAs, addManagers, adminCreatesLeague, ADMIN, COMMISSIONER, MANAGERS } from "./leagues.harness";
import { fakeFeeds, KICKOFF } from "./matchStats.harness";
import { newestTick } from "./liveStats.harness";
import { premierLeagueAlone, seasonRun } from "./seasonSync.harness";
import { RESEND_ACCEPTED, signInDeployment } from "./signIn.harness";
import type { TestConvex } from "./test.harness";

/** The league's four managers. */
const FOUR = MANAGERS.slice(0, 4);
export const [ANN, BOB, CAT, DAN] = FOUR;

/** The week before gameweek 6: the league is made, its squads assigned and its lineups saved. */
export const WEEK_BEFORE_GW6 = Date.parse("2026-10-05T09:00:00Z");
/** The league's deadline for gameweek 6 under the first rules: before Hull v Everton, its one match. */
export const DEADLINE = KICKOFF - FIRST_RULES.deadline.minutesBeforeFirstKickoff * MINUTE_MS;

/** A starter and the cell he stands in, as a lineup is saved. */
type Starter = Cell & { playerCode: number };
const at = (playerCode: number, area: Cell["area"], lane: Cell["lane"]): Starter => ({ playerCode, area, lane });

/** The season's others: Arsenal's Saliba, Saka and Ødegaard, and Man City's Haaland. */
const SALIBA = 462424;
const SAKA = 223340;
const ODEGAARD = 184029;
const HAALAND = 223094;

/** Each manager's eleven, assigned whole: no bench, so no auto-sub moves a score. Ann fields
 *  Hull's starting eleven and Bob Everton's, in the cells golden/hull-everton.scores.json prices
 *  them at; Cat Hull's substitutes and Dan Everton's, each with two lent men to make eleven. */
export const ELEVENS: Record<string, Starter[]> = {
  [ANN]: HULL_AFTER_SUB,
  [BOB]: EVERTON_STARTERS,
  [CAT]: [
    at(FULL_STATS.phillips.code, "goalkeeper", "centre"), // unused
    at(496181, "defence", "leftCentre"),
    at(160817, "defence", "centre"),
    at(597462, "defence", "rightCentre"),
    at(SALIBA, "defence", "right"),
    at(FULL_STATS.belloumi.code, "midfield", "left"), // on at 64 minutes
    at(608227, "midfield", "leftCentre"),
    at(445028, "midfield", "centre"),
    at(490094, "midfield", "rightCentre"),
    at(631000, "attack", "leftCentre"),
    at(HAALAND, "attack", "rightCentre"),
  ],
  [DAN]: [
    at(229600, "goalkeeper", "centre"),
    at(512462, "defence", "centre"),
    at(513466, "defensiveMidfield", "leftCentre"),
    at(128295, "defensiveMidfield", "rightCentre"),
    at(502697, "midfield", "left"),
    at(496661, "midfield", "leftCentre"),
    at(244860, "midfield", "centre"),
    at(629068, "midfield", "rightCentre"),
    at(550615, "midfield", "right"),
    at(SAKA, "attackingMidfield", "leftCentre"),
    at(ODEGAARD, "attackingMidfield", "rightCentre"),
  ],
};

/** The team's lineup rows stood in the eleven's shape, its men in their cells and nobody benched.
 *  The elevens stand as real sides lined up, in shapes no preset has, and a save keeps a shape
 *  only when it is a preset's or the one the lineup already stands in, as a man coming on for one
 *  who left can leave it (spec/05 `S05.38`, `S05.76`): what is scored is these tests', not how the
 *  shape came about. Its manager's save follows. */
export const standInShape = (t: TestConvex, teamId: Id<"teams">, starters: readonly Starter[]) =>
  t.run(async (ctx) => {
    for (const row of await ctx.db.query("lineups").collect()) {
      if (row.teamId === teamId) await ctx.db.patch("lineups", row._id, { starters: [...starters], bench: [] });
    }
  });

/** `payloads` as the league's world: the season's matches cut to Hull v Everton, its score there as its
 *  own read has it, and, `beforeKickoff`, that match as one not yet started. */
export function leagueWorld(payloads: Gw6Payloads, { beforeKickoff = false } = {}): Gw6Payloads {
  seasonAsRead(payloads);
  // Its other rounds stay, with no matches: a league draws its head to heads over all of them.
  for (const round of seasonRounds(payloads.season)) round.fixtures = round.fixtures?.filter(({ id }) => id === MATCH.hullEverton.code);
  if (beforeKickoff) notStarted(matchIn(payloads.season, MATCH.hullEverton.code));
  return payloads;
}

/** What Claude writes as the gameweek's recap (home/recaps.ts) once it is final. */
export const WORLD_RECAP = "Gameweek 6's recap.";

/** Every feed's read from `payloads`, Resend taking every email the league sends, and Claude
 *  writing the gameweek's recap. */
function worldFetch(payloads: Gw6Payloads) {
  const feeds = fakeFeeds(payloads);
  vi.stubEnv(ANTHROPIC_KEY_SETTING, "test-key");
  return vi.fn(async (url: string) =>
    url === RESEND_EMAILS_URL
      ? Response.json(RESEND_ACCEPTED)
      : url === ANTHROPIC_MESSAGES_URL
        ? Response.json({ content: [{ type: "text", text: WORLD_RECAP }] })
        : feeds(url),
  );
}

/** The six-hourly read at `time`, reading `payloads`, as its cron runs it. */
export async function seasonSyncAt(t: TestConvex, time: number, payloads: Gw6Payloads) {
  vi.setSystemTime(time);
  vi.stubGlobal("fetch", worldFetch(payloads));
  return await seasonRun(t, "cron");
}

/** The live tick at `time`, reading `payloads`, as its cron runs it. */
export async function liveTickAt(t: TestConvex, time: number, payloads: Gw6Payloads) {
  vi.setSystemTime(time);
  vi.stubGlobal("fetch", worldFetch(payloads));
  await premierLeagueAlone(t);
  await t.action(internal.football.feed.sportmonksLive.tick, {});
  return (await newestTick(t))!;
}

export interface MiniBeta {
  t: TestConvex;
  leagueId: Id<"leagues">;
  /** Each manager's team, by email. */
  teams: Map<string, Id<"teams">>;
  /** The gameweek each manager's save was from, in ELEVENS' order. */
  savedFrom: number[];
}

/** The week before gameweek 6, `payloads` read by the six-hourly sync: the admin makes a league of
 *  four, adds the four managers and gives each starter the position of his cell; the commissioner
 *  assigns each manager his eleven; and each manager saves his lineup. */
export async function miniBetaLeague(payloads: Gw6Payloads): Promise<MiniBeta> {
  const t = await signInDeployment(WEEK_BEFORE_GW6);
  const synced = await seasonSyncAt(t, WEEK_BEFORE_GW6, payloads);
  if (!synced.outcome.ok) throw new Error(`the season's read failed: ${synced.outcome.error}`);
  const leagueId = await adminCreatesLeague(t);
  const teamIds = await addManagers(t, leagueId, FOUR);
  const teams = new Map(FOUR.map((email, index) => [email, teamIds[index]]));
  const admin = await actingAs(t, ADMIN);
  const commissioner = await actingAs(t, COMMISSIONER);
  for (const [email, eleven] of Object.entries(ELEVENS)) {
    const teamId = teams.get(email)!;
    for (const starter of eleven) {
      await admin.mutation(api.positions.playerPositions.setPosition, { code: starter.playerCode, position: positionOfSlot(starter) });
      await commissioner.mutation(api.squads.squads.assign, { leagueId, playerCode: starter.playerCode, teamId });
    }
  }
  const savedFrom = [];
  for (const [email, starters] of Object.entries(ELEVENS)) {
    await standInShape(t, teams.get(email)!, starters);
    savedFrom.push(await (await actingAs(t, email)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters, bench: [] } }));
  }
  return { t, leagueId, teams, savedFrom };
}

/** The league's table, as Ann's screen reads it. */
export const tableOf = ({ t, leagueId }: Pick<MiniBeta, "t" | "leagueId">) => actingAs(t, ANN).then((ann) => ann.query(api.table.leagueTable.ofLeague, { leagueId }));
