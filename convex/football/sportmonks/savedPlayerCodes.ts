import { v } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "../../_generated/server";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { londonHour } from "../../shared/moments";
import { DAILY_RUN_UK_HOUR } from "../../positions/positionsSync";
import { readFplBootstrap } from "../fpl/fpl";
import { linkedMen, pastFplMan, playerKeyLinks } from "./fplLinksSync";
import { PLAYER_CODE_TABLES, playerCodesOf, rowOnSportmonksIds, type PlayerCodeTable } from "./playerSwitchRows";
import { sportmonksToken } from "./sportmonks";

// While players are on FPL's codes, every FPL player code saved league data still holds that no
// Sportmonks man is linked to (#3016); once they are on Sportmonks' ids, only each man FPL lists
// whom no link places, hidden till linked (#3017, #3433), and how long each has waited: the admin's
// list (S14.38). The players switch no longer waits on it: a man still on it moves onto a stand-in
// key (S20.37). Searched
// a page at a time, once a day at 06:00 UK rather than after each six-hourly link run, as it reads
// every row of about 30 tables (Craig, 8 Dec 2026, on #3024), and on demand:
// `npx convex run football/sportmonks/savedPlayerCodes:findUnlinked '{}'`. Until the admin
// dashboard has a picture with a place for it (#3011), the list runs from the CLI:
// `npx convex run football/sportmonks/savedPlayerCodes:unlinkedSaved`.

/** Rows read a page. */
const ROWS_A_PAGE = 500;
/** Players a page of a search by player, one read each. */
const PLAYERS_A_PAGE = 400;
/** The most unlinked codes held: past seasons' men no longer in the Premier League, with room. */
const UNLINKED_MOST = 8000;

type Page = { codes: number[]; cursor: string; isDone: boolean };
type Search = (ctx: QueryCtx, cursor: string | null) => Promise<Page>;

/** A table read whole, a page at a time, each row's player codes where the switch's list places them. */
function everyRow(table: PlayerCodeTable): Search {
  return async (ctx, cursor) => {
    const page = await ctx.db.query(table).paginate({ numItems: ROWS_A_PAGE, cursor });
    return { codes: page.page.flatMap((row) => playerCodesOf(table, row)), cursor: page.continueCursor, isDone: page.isDone };
  };
}

/** A table read one row a player through an index led by his code, so a table of many rows a man
 *  (a season's match stats) costs a read a man. `next` is the first row past `after`. */
function eachPlayer(next: (ctx: QueryCtx, after: number | null) => Promise<{ playerCode: number } | null>): Search {
  return async (ctx, cursor) => {
    let after = cursor === null ? null : Number(cursor);
    const codes: number[] = [];
    while (codes.length < PLAYERS_A_PAGE) {
      const row = await next(ctx, after);
      if (row === null) return { codes, cursor: String(after), isDone: true };
      codes.push(row.playerCode);
      after = row.playerCode;
    }
    return { codes, cursor: String(after), isDone: false };
  };
}

/** Tables of many rows a match, not searched as another place holds every man in them: a match's
 *  records name each man its sheets, steps and commentary name, and `pastSeasonPoints` holds a row
 *  for every man in a past season's matches. Should a man slip through, the switch throws on him. */
const SEARCHED_THROUGH = {
  thresholdStepReads: "playerMatchStats",
  thresholdSteps: "playerMatchStats",
  matchTeamSheets: "playerMatchStats",
  matchCommentary: "playerMatchStats",
  commentaryChunks: "playerMatchStats",
  pastPlayerMatchStats: "pastSeasonPoints",
} as const satisfies Partial<Record<PlayerCodeTable, PlayerCodeTable>>;

/** Tables of many rows a man, read a man at a time. */
const BY_PLAYER: Partial<Record<PlayerCodeTable, Search>> = {
  playerMatchStats: eachPlayer((ctx, after) =>
    ctx.db
      .query("playerMatchStats")
      .withIndex("by_playerCode", (q) => (after === null ? q : q.gt("playerCode", after)))
      .first(),
  ),
  playerSeasonStats: eachPlayer((ctx, after) =>
    ctx.db
      .query("playerSeasonStats")
      .withIndex("by_playerCode_and_season", (q) => (after === null ? q : q.gt("playerCode", after)))
      .first(),
  ),
  pastSeasonPlayers: eachPlayer((ctx, after) =>
    ctx.db
      .query("pastSeasonPlayers")
      .withIndex("by_playerCode_and_season", (q) => (after === null ? q : q.gt("playerCode", after)))
      .first(),
  ),
};

type Source = Exclude<PlayerCodeTable, keyof typeof SEARCHED_THROUGH>;
/** Each place the switch rewrites (playerSwitchRows.ts) but those another covers (#3016). */
const SOURCE_NAMES = PLAYER_CODE_TABLES.filter((table): table is Source => !(table in SEARCHED_THROUGH));
const SOURCES = Object.fromEntries(SOURCE_NAMES.map((table) => [table, BY_PLAYER[table] ?? everyRow(table)])) as Record<Source, Search>;

/** One page of one place's player codes. */
export const codesPage = internalQuery({
  args: { source: v.union(...SOURCE_NAMES.map((name) => v.literal(name))), cursor: v.union(v.string(), v.null()) },
  returns: v.object({ codes: v.array(v.number()), cursor: v.string(), isDone: v.boolean() }),
  handler: (ctx, { source, cursor }) => SOURCES[source](ctx, cursor),
});

/** Every man linked to Sportmonks': his Sportmonks id and FPL's code for him. */
export const linkedPlayers = internalQuery({
  args: {},
  returns: v.array(v.object({ code: v.number(), fplCode: v.number() })),
  handler: (ctx) => linkedMen(ctx),
});

/** The cron's: starts a search at `DAILY_RUN_UK_HOUR` in the UK, only where Sportmonks is read, as
 *  the links it checks against come from there. */
export const daily = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    if (sportmonksToken() !== null && londonHour(now) === DAILY_RUN_UK_HOUR) {
      await ctx.scheduler.runAfter(0, internal.football.sportmonks.savedPlayerCodes.findUnlinked, { ranAt: now });
    }
    return null;
  },
});

/** Every place searched, and the codes in them no link holds noted at `ranAt`, or now. */
export const findUnlinked = internalAction({
  args: { ranAt: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { ranAt = Date.now() }) => {
    await searchUnlinked(ctx, ranAt);
    return null;
  },
});

/** `findUnlinked`'s search, which the players switch runs afresh before it starts. */
export async function searchUnlinked(ctx: ActionCtx, ranAt: number): Promise<void> {
  const held = new Set<number>();
  if ((await ctx.runQuery(internal.football.sportmonks.fplLinksSync.playerKeys, {})) === null) {
    for (const source of SOURCE_NAMES) {
      let cursor: string | null = null;
      for (let done = false; !done; ) {
        const page: Page = await ctx.runQuery(internal.football.sportmonks.savedPlayerCodes.codesPage, { source, cursor });
        for (const code of page.codes) held.add(code);
        ({ cursor, isDone: done } = page);
      }
    }
  } else {
    // Once players are on Sportmonks' ids, saved rows hold Sportmonks ids and stand-ins, never FPL
    // codes, so only a man FPL lists whom no link places is searched: he is hidden, and waits here
    // for the admin's link (Craig, 12 Nov 2026, on #1423: "Hidden until linked").
    for (const { code } of (await readFplBootstrap()).elements) held.add(code);
  }
  for (const { fplCode } of await ctx.runQuery(internal.football.sportmonks.savedPlayerCodes.linkedPlayers, {})) held.delete(fplCode);
  await ctx.runMutation(internal.football.sportmonks.savedPlayerCodes.noteUnlinked, { fplCodes: [...held], ranAt });
}

/** The unlinked codes held, longest waiting first. */
export function heldUnlinked(ctx: QueryCtx) {
  return takeAllOrThrow(ctx.db.query("unlinkedSavedPlayers").withIndex("by_since"), UNLINKED_MOST, `More than ${UNLINKED_MOST} unlinked saved players are held`);
}

/** The unlinked codes now: a new one waits from `ranAt`, one still unlinked keeps when it was first
 *  found, and one linked or no longer held comes off. */
export const noteUnlinked = internalMutation({
  args: { fplCodes: v.array(v.number()), ranAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { fplCodes, ranAt }) => {
    if (fplCodes.length > UNLINKED_MOST) throw new Error(`More than ${UNLINKED_MOST} FPL player codes in saved league data are unlinked`);
    const now = new Set(fplCodes);
    const rows = await heldUnlinked(ctx);
    const held = new Set(rows.map(({ fplCode }) => fplCode));
    for (const row of rows) {
      const stays = now.has(row.fplCode) || (row.standIn !== undefined && !(await isLinked(ctx, row.fplCode)));
      if (!stays) await ctx.db.delete("unlinkedSavedPlayers", row._id);
    }
    for (const fplCode of now) if (!held.has(fplCode)) await ctx.db.insert("unlinkedSavedPlayers", { fplCode, since: ranAt });
    return null;
  },
});

/** Whether a Sportmonks man is linked to FPL's `fplCode`. */
async function isLinked(ctx: QueryCtx, fplCode: number): Promise<boolean> {
  const link = await ctx.db
    .query("sportmonksFplLinks")
    .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "player").eq("fplCode", fplCode))
    .first();
  return link !== null;
}

/** The key each of `unplaced`'s FPL codes moves onto when players go onto Sportmonks' ids with no
 *  link for him (S20.37: "stop worrying about fpl codes"): the stand-in kept on his row of the
 *  admin's list, or the next below the lowest given, his row made or given it, and his name kept
 *  there where `unplaced` has one. Every saved row of his moves onto the same one. */
export async function standInKeys(ctx: MutationCtx, unplaced: ReadonlyMap<number, string | undefined>): Promise<Map<number, number>> {
  const keys = new Map<number, number>();
  for (const [fplCode, name] of unplaced) {
    const held = await ctx.db
      .query("unlinkedSavedPlayers")
      .withIndex("by_fplCode", (q) => q.eq("fplCode", fplCode))
      .first();
    const named = name === undefined || held?.name === name ? {} : { name };
    if (held?.standIn !== undefined) {
      keys.set(fplCode, held.standIn);
      if ("name" in named) await ctx.db.patch("unlinkedSavedPlayers", held._id, named);
      continue;
    }
    const lowest = await ctx.db
      .query("unlinkedSavedPlayers")
      .withIndex("by_standIn", (q) => q.gte("standIn", -Infinity).lt("standIn", 0))
      .first();
    const standIn = (lowest?.standIn ?? 0) - 1;
    if (held === null) await ctx.db.insert("unlinkedSavedPlayers", { fplCode, since: Date.now(), standIn, ...named });
    else await ctx.db.patch("unlinkedSavedPlayers", held._id, { standIn, ...named });
    keys.set(fplCode, standIn);
  }
  return keys;
}

/** Each FPL code `row` holds that `sportmonksIds` doesn't, with his name where the row gives one (a
 *  past season's FPL player list, or `players`), added to `unplaced`. */
export function noteUnplaced(table: PlayerCodeTable | "players", row: Record<string, unknown>, sportmonksIds: ReadonlyMap<number, number>, unplaced: Map<number, string | undefined>): void {
  const codes = table === "players" ? [row.code as number] : playerCodesOf(table, row);
  const name = typeof row.fullName === "string" ? row.fullName : undefined;
  for (const code of codes) if (!sportmonksIds.has(code)) unplaced.set(code, name ?? unplaced.get(code));
}

/** A past season's `rows` (pastSeasonLoad.ts) as `table` saves them: as they come while players are
 *  on FPL's codes; otherwise each on Sportmonks' ids (S20.34), a man no link places on his stand-in
 *  and on the admin's list till linked (S20.37). */
export async function onPlayerKey<Row extends Record<string, unknown>>(ctx: MutationCtx, table: PlayerCodeTable, rows: readonly Row[]): Promise<readonly Row[]> {
  const links = await playerKeyLinks(ctx);
  if (links === null) return rows;
  const keys = new Map(links.map(({ code, fplCode }) => [fplCode, code]));
  const unplaced = new Map<number, string | undefined>();
  for (const row of rows) noteUnplaced(table, row, keys, unplaced);
  for (const [fplCode, standIn] of await standInKeys(ctx, unplaced)) keys.set(fplCode, standIn);
  return rows.map((row) => rowOnSportmonksIds(table, row, keys));
}

/** What the admin links before the switch: each unlinked FPL code saved league data holds, his name
 *  where FPL's player list has him, or else a past season's (S14.16): its saved row's, or, for a man
 *  on a stand-in since the switch (S20.37), the name kept with him on the list; and since when he
 *  has waited, longest first. */
export const unlinkedSaved = internalQuery({
  args: {},
  returns: v.array(v.object({ fplCode: v.number(), name: v.union(v.string(), v.null()), since: v.number() })),
  handler: async (ctx) => {
    const rows = await heldUnlinked(ctx);
    return await Promise.all(
      rows.map(async ({ fplCode, since, name: kept }) => {
        const player = await ctx.db
          .query("players")
          .withIndex("by_code", (q) => q.eq("code", fplCode))
          .first();
        const name = player?.fullName ?? (await pastFplMan(ctx, fplCode))?.fullName ?? kept ?? null;
        return { fplCode, name, since };
      }),
    );
  },
});
