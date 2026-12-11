import { v } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "../../_generated/server";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { logFailure } from "../../shared/errors";
import { linkOf, noteFplCode, pastFplMan } from "./fplLinksSync";
import { getData, playerSearchUrl, sportmonksToken } from "./sportmonks";
import { SPORTMONKS, type RawPlayer } from "./sportmonksRaw";

// The link run's look-up of each saved man no Premier League squad holds (S20.36; Craig, 11 Dec
// 2026, on #3426: "Look them up"): after the link run, each FPL code still on the unlinked saved
// list (savedPlayerCodes.ts) is searched in Sportmonks' player search by his name, and the one man
// it finds born the day he was is linked to him, at whatever club he is at now. None found, or two,
// leaves him unlinked for the admin; a man with no saved date of birth is never searched, as
// nothing could confirm him. A failed search is logged and never stops the run.
// From the CLI: `npx convex run football/sportmonks/fplLinksLookup:lookUp '{}'`.

/** The most unlinked saved men read for the look-up: the unlinked list's own cap. */
const TO_LOOK_UP_MOST = 8000;

/** Each unlinked saved man the look-up can confirm: his FPL code, name and date of birth, from FPL's
 *  player list, else the latest past season's, the name else as kept on the list. */
export const toLookUp = internalQuery({
  args: {},
  returns: v.array(v.object({ fplCode: v.number(), name: v.string(), birthDate: v.string() })),
  handler: async (ctx) => {
    const rows = await takeAllOrThrow(ctx.db.query("unlinkedSavedPlayers").withIndex("by_since"), TO_LOOK_UP_MOST, `More than ${TO_LOOK_UP_MOST} unlinked saved players are held`);
    const men = [];
    for (const { fplCode, name: kept } of rows) {
      const player = await ctx.db
        .query("players")
        .withIndex("by_code", (q) => q.eq("code", fplCode))
        .first();
      const past = await pastFplMan(ctx, fplCode);
      const name = player?.fullName ?? past?.fullName ?? kept;
      const birthDate = player?.birthDate ?? past?.birthDate;
      if (name !== undefined && birthDate !== undefined) men.push({ fplCode, name, birthDate });
    }
    return men;
  },
});

/** Sportmonks' man `code` linked to FPL's `fplCode`, as the link run links one, and FPL's code noted
 *  on his player row where FPL still lists him. Nothing changes where a link already holds either:
 *  no FPL code is ever two men's, and a link once made stands. Says whether it linked. */
export const linkLookedUp = internalMutation({
  args: { code: v.number(), fplCode: v.number(), ranAt: v.number() },
  returns: v.boolean(),
  handler: async (ctx, { code, fplCode, ranAt }) => {
    const taken = await ctx.db
      .query("sportmonksFplLinks")
      .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "player").eq("fplCode", fplCode))
      .first();
    const held = await linkOf(ctx, "player", code);
    if (taken !== null || (held !== null && held.fplCode !== null)) return false;
    if (held === null) await ctx.db.insert("sportmonksFplLinks", { kind: "player", code, fplCode, candidates: [], since: ranAt });
    else await ctx.db.patch("sportmonksFplLinks", held._id, { fplCode, candidates: [] });
    const player = await ctx.db
      .query("players")
      .withIndex("by_code", (q) => q.eq("code", fplCode))
      .first();
    if (player !== null) await noteFplCode(ctx, player);
    return true;
  },
});

/** Every man Sportmonks' player search finds by `name`, every page. Throws on a failed read. */
async function searchPlayers(name: string, token: string): Promise<RawPlayer[]> {
  const found: RawPlayer[] = [];
  for (let page = 1, more = true; more; page += 1) {
    const read = await getData<RawPlayer[]>(playerSearchUrl(name, page), token);
    found.push(...read.data);
    more = read.hasMore;
  }
  return found;
}

/** Looks up each unlinked saved man and links the one the search finds born his day; returns how
 *  many it linked. Each failed search is logged, that man left unlinked, and the rest go ahead. */
export async function lookUpSavedMen(ctx: ActionCtx, token: string, ranAt: number): Promise<number> {
  let linked = 0;
  for (const { fplCode, name, birthDate } of await ctx.runQuery(internal.football.sportmonks.fplLinksLookup.toLookUp, {})) {
    let found: RawPlayer[];
    try {
      found = await searchPlayers(name, token);
    } catch (error) {
      logFailure(`${SPORTMONKS}'s player search for ${name} (FPL ${fplCode}) failed`, error);
      continue;
    }
    const born = new Set(found.filter(({ date_of_birth }) => date_of_birth === birthDate).map(({ id }) => id));
    const [only] = born;
    if (born.size !== 1 || only === undefined) continue;
    if (await ctx.runMutation(internal.football.sportmonks.fplLinksLookup.linkLookedUp, { code: only, fplCode, ranAt })) linked += 1;
  }
  return linked;
}

/** The look-up on its own, at `ranAt` or now, where Sportmonks is read; returns how many it linked. */
export const lookUp = internalAction({
  args: { ranAt: v.optional(v.number()) },
  returns: v.number(),
  handler: async (ctx, { ranAt = Date.now() }) => {
    const token = sportmonksToken();
    return token === null ? 0 : await lookUpSavedMen(ctx, token, ranAt);
  },
});
