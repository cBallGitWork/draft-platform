import { v } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc, TableNames } from "../../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type QueryCtx } from "../../_generated/server";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { londonHour } from "../../shared/moments";
import { DAILY_RUN_UK_HOUR } from "../../positions/positionsSync";
import { readFplBootstrap } from "../fpl/fpl";
import { linkedMen, pastFplMan } from "./fplLinksSync";
import { sportmonksToken } from "./sportmonks";

// Every FPL player code saved league data still holds that no Sportmonks man is linked to (#3016),
// and, once players are on Sportmonks' ids, each man FPL lists whom no link places, hidden till
// linked (#3017), and how long each has waited: what the players switch waits on (Craig, 12 Nov 2026, on #1423:
// "Wait for every link"; any player the conversion can't place goes on the admin's list). Searched
// a page at a time, once a day at 06:00 UK rather than after each six-hourly link run, as it reads
// every row of about 20 tables (Craig, 8 Dec 2026, on #3024), and on demand:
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
type Codes = readonly (number | null)[];

/** Every `playerCode` anywhere in a value: events, lineups and stars nest them. */
function playerCodesIn(value: unknown): number[] {
  if (Array.isArray(value)) return value.flatMap(playerCodesIn);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, held]) => (key === "playerCode" && typeof held === "number" ? [held] : playerCodesIn(held)));
}

/** A table read whole, a page at a time, each row's player codes taken by `codesOf`. */
function everyRow<Table extends TableNames>(table: Table, codesOf: (row: Doc<Table>) => Codes = playerCodesIn) {
  return async (ctx: QueryCtx, cursor: string | null): Promise<Page> => {
    const page = await ctx.db.query(table).paginate({ numItems: ROWS_A_PAGE, cursor });
    const codes = page.page.flatMap((row) => codesOf(row)).filter((code) => code !== null);
    return { codes, cursor: page.continueCursor, isDone: page.isDone };
  };
}

/** A table read one row a player through an index led by his code, so a table of many rows a man
 *  (a season's match stats) costs a read a man. `next` is the first row past `after`. */
function eachPlayer(next: (ctx: QueryCtx, after: number | null) => Promise<{ playerCode: number } | null>) {
  return async (ctx: QueryCtx, cursor: string | null): Promise<Page> => {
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

/** Each place saved league data holds a player by FPL's code: squads, picks, lineups, waivers,
 *  trades, shortlists, stars, scouting, match stats, scores and past seasons (#3016). Past seasons'
 *  match rows are left out: `pastSeasonPoints` holds a row for every man in them. */
const SOURCES = {
  squadPlayers: everyRow("squadPlayers"),
  shortlistPlayers: everyRow("shortlistPlayers"),
  leagueEvents: everyRow("leagueEvents"),
  draftPicks: everyRow("draftPicks"),
  draftLists: everyRow("draftLists", ({ queue, doNotDraft }) => [...queue, ...doNotDraft]),
  lineups: everyRow("lineups", (row) => [...playerCodesIn(row.starters), ...row.bench, ...(row.keptOutOfPosition ?? [])]),
  waiverPlayers: everyRow("waiverPlayers"),
  waiverClaims: everyRow("waiverClaims", ({ playerCode, dropCode }) => [playerCode, dropCode]),
  tradeOffers: everyRow("tradeOffers", ({ gives, gets }) => [...gives, ...gets]),
  closedTradeOffers: everyRow("closedTradeOffers", ({ gives, gets }) => [...gives, ...gets]),
  scouts: everyRow("scouts"),
  deadlineStars: everyRow("deadlineStars"),
  playerRoleStars: everyRow("playerRoleStars"),
  pointsOverrides: everyRow("pointsOverrides"),
  awards: everyRow("awards"),
  lateStatCorrections: everyRow("lateStatCorrections"),
  playerSeasonPoints: everyRow("playerSeasonPoints"),
  pastSeasonPoints: everyRow("pastSeasonPoints"),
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
} satisfies Record<string, (ctx: QueryCtx, cursor: string | null) => Promise<Page>>;

type Source = keyof typeof SOURCES;
const SOURCE_NAMES = Object.keys(SOURCES) as Source[];

/** One page of one place's player codes. */
export const codesPage = internalQuery({
  args: { source: v.union(...SOURCE_NAMES.map((name) => v.literal(name))), cursor: v.union(v.string(), v.null()) },
  returns: v.object({ codes: v.array(v.number()), cursor: v.string(), isDone: v.boolean() }),
  handler: (ctx, { source, cursor }) => SOURCES[source](ctx, cursor),
});

/** The FPL codes of every man linked to Sportmonks'. */
export const linkedFplCodes = internalQuery({
  args: {},
  returns: v.array(v.number()),
  handler: async (ctx) => (await linkedMen(ctx)).map(({ fplCode }) => fplCode),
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
    const held = new Set<number>();
    for (const source of SOURCE_NAMES) {
      let cursor: string | null = null;
      for (let done = false; !done; ) {
        const page: Page = await ctx.runQuery(internal.football.sportmonks.savedPlayerCodes.codesPage, { source, cursor });
        for (const code of page.codes) held.add(code);
        ({ cursor, isDone: done } = page);
      }
    }
    // While players are on Sportmonks' ids, a man FPL lists whom no link places is hidden, and waits
    // here for the admin's link too (Craig, 12 Nov 2026, on #1423: "Hidden until linked").
    if ((await ctx.runQuery(internal.football.sportmonks.fplLinksSync.playerKeys, {})) !== null) {
      for (const { code } of (await readFplBootstrap()).elements) held.add(code);
    }
    for (const code of await ctx.runQuery(internal.football.sportmonks.savedPlayerCodes.linkedFplCodes, {})) held.delete(code);
    await ctx.runMutation(internal.football.sportmonks.savedPlayerCodes.noteUnlinked, { fplCodes: [...held], ranAt });
    return null;
  },
});

/** The unlinked codes held, longest waiting first. */
function heldUnlinked(ctx: QueryCtx) {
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
    for (const row of rows) if (!now.has(row.fplCode)) await ctx.db.delete("unlinkedSavedPlayers", row._id);
    for (const fplCode of now) if (!held.has(fplCode)) await ctx.db.insert("unlinkedSavedPlayers", { fplCode, since: ranAt });
    return null;
  },
});

/** What the admin links before the switch: each unlinked FPL code saved league data holds, his name
 *  where FPL's player list has him, or else a past season's (S14.16), and since when he has waited,
 *  longest first. */
export const unlinkedSaved = internalQuery({
  args: {},
  returns: v.array(v.object({ fplCode: v.number(), name: v.union(v.string(), v.null()), since: v.number() })),
  handler: async (ctx) => {
    const rows = await heldUnlinked(ctx);
    return await Promise.all(
      rows.map(async ({ fplCode, since }) => {
        const player = await ctx.db
          .query("players")
          .withIndex("by_code", (q) => q.eq("code", fplCode))
          .first();
        const name = player?.fullName ?? (await pastFplMan(ctx, fplCode))?.fullName ?? null;
        return { fplCode, name, since };
      }),
    );
  },
});
