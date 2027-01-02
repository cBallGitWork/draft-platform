import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { GAMEWEEKS_MOST } from "../gameweeks/usedGameweeks";
import { takeAllOrThrow } from "./cappedRead";
import { inPremierLeague } from "./competitions";
import { testModeOn } from "./e2eGate";
import { fixtureById, heldFixturesSeason } from "../football/matches/fixtures";
import { refuse } from "./leagueAccess";
import { seasonStartYear } from "./time";

// The gameweeks test mode has played or ended on staging (spec/20 S20.47): from the moment one is
// started, no real read changes its matches, their score, stats, kickoffs, gameweek or abandoned
// marks, and nor does the admin by hand. Every writer asks here. On the live site test mode is off,
// so each answers at once and reads nothing.

/** This season's gameweeks test mode has played or ended, by number. */
export type TestGameweeks = ReadonlyMap<number, Doc<"testGameweeks">>;
const NONE: TestGameweeks = new Map();

/** This season's: none, and nothing read, unless test mode is on. */
export async function testGameweeksHeld(ctx: QueryCtx): Promise<TestGameweeks> {
  if (!testModeOn()) return NONE;
  const season = await heldFixturesSeason(ctx);
  if (season === null) return NONE;
  const rows = await takeAllOrThrow(
    ctx.db.query("testGameweeks").withIndex("by_season_and_gameweek", (q) => q.eq("season", season)),
    GAMEWEEKS_MOST,
    `More than ${GAMEWEEKS_MOST} gameweeks are held as played in test mode, so the real feed could change some`,
  );
  return new Map(rows.map((row) => [row.gameweek, row]));
}

/** Whether test mode has played or ended the gameweek. */
export const isTestGameweek = async (ctx: QueryCtx, gameweek: number): Promise<boolean> => (await testGameweeksHeld(ctx)).has(gameweek);

type Match = Pick<Doc<"fixtures">, "gameweek" | "kickoff" | "droppedAt" | "competition">;

/** Whether the match is in one of the gameweeks `held`. Last season's, and another competition's,
 *  are numbered from 1 too, so neither is. Pure. */
export function inOneOf(held: TestGameweeks, match: Match): boolean {
  const row = match.gameweek === null ? undefined : held.get(match.gameweek);
  if (row === undefined || match.droppedAt !== undefined || !inPremierLeague(match)) return false;
  return match.kickoff === null || seasonStartYear(match.kickoff) === row.season;
}

/** Whether the match is in a gameweek test mode has played or ended. */
export async function inTestGameweek(ctx: QueryCtx, fixtureId: number): Promise<boolean> {
  const held = await testGameweeksHeld(ctx);
  if (held.size === 0) return false;
  const match = await fixtureById(ctx, fixtureId);
  return match !== null && inOneOf(held, match);
}

/** A sync's Premier League `rows` with those gameweeks left as they are: a match in one keeps its
 *  kickoff, gameweek and round, and one the feed would put into one is in no gameweek. */
export async function leavingTestGameweeks<Row extends Pick<Doc<"fixtures">, "fixtureId" | "gameweek" | "kickoff" | "round">>(ctx: QueryCtx, rows: Row[]): Promise<Row[]> {
  const held = await testGameweeksHeld(ctx);
  if (held.size === 0) return rows;
  return Promise.all(
    rows.map(async (row) => {
      const match = await fixtureById(ctx, row.fixtureId);
      if (match !== null && inOneOf(held, match)) return { ...row, kickoff: match.kickoff, gameweek: match.gameweek, round: match.round };
      return inOneOf(held, row) ? { ...row, gameweek: null } : row;
    }),
  );
}

/** Why a change to the gameweek by hand is refused. */
export const testGameweekRefusal = (gameweek: number) => `Gameweek ${gameweek} was finished in test mode, so it can't change.`;

/** Refuses the admin's change to any of `gameweeks` test mode has played or ended. */
export async function refuseTestGameweeks(ctx: QueryCtx, gameweeks: readonly (number | null | undefined)[]): Promise<void> {
  const held = await testGameweeksHeld(ctx);
  for (const gameweek of gameweeks) if (typeof gameweek === "number" && held.has(gameweek)) refuse(testGameweekRefusal(gameweek));
}
