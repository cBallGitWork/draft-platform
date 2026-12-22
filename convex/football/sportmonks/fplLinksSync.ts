import { v, type Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "../../_generated/server";
import { keepScoutingPlayer } from "../../scouting/scoutingPlayers";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { savedSetting } from "../../shared/platformSettingRows";
import { sportmonksLinkKind } from "../../schema";
import { firstMinuteOf } from "./firstMinutes";
import { linkAll, type Found, type HeldLinks, type LinkKind, type LinkRows, type PastSeason } from "./fplLinks";
import { PREMIER_LEAGUE, premierLeagueOnly } from "../../shared/competitions";

// The links to FPL's codes stored (#1421): after each six-hourly read of the Premier League, every
// club, man and match Sportmonks holds for it, past seasons' matches too (#3162), and each man of a
// past season's squad (#3092), with no link yet is linked by fplLinks.ts, and each one that links
// to nothing or to two is held unlinked, never dropped or guessed. The admin
// links those by hand, a link that stands. Until the admin dashboard has a picture with a place
// for them, the lists and the hand link run from the CLI:
// `npx convex run football/sportmonks/fplLinksSync:unlinked`,
// `npx convex run football/sportmonks/savedMatchCodes:unlinkedMatches`, and
// `npx convex run football/sportmonks/fplLinksSync:linkByHand '{"kind":"player","code":…,"fplCode":…}'`.

/** The most rows of each kind read whole: a season's 20 clubs, their squads' several hundred men
 *  and 380 matches (every season's held, past ones too), with room for clubs relegated and men gone. */
const CLUBS_MOST = 200;
export const PLAYERS_MOST = 5000;
export const MATCHES_MOST = 2000;
const LINKS_MOST = CLUBS_MOST + PLAYERS_MOST + MATCHES_MOST;

const kindCount = v.object({ linked: v.number(), unlinked: v.number() });
const linkCounts = v.object({ club: kindCount, player: kindCount, match: kindCount });

/** Links every Premier League club, man and match held with none yet, notes FPL's code on each
 *  linked man's player row (S14.16), and says how many of each are linked and unlinked now. */
export const link = internalMutation({
  args: { ranAt: v.number() },
  returns: linkCounts,
  handler: async (ctx, { ranAt }) => {
    const rows = await heldLinks(ctx);
    const held = { club: new Map<number, number>(), player: new Map<number, number>(), match: new Map<number, number>() } satisfies HeldLinks;
    for (const row of rows) if (row.fplCode !== null) held[row.kind].set(row.code, row.fplCode);
    const { sportmonks, fpl } = await rowsByFeed(ctx);
    const found = linkAll(sportmonks, fpl, held, await pastSeasons(ctx));
    const byKey = new Map(rows.map((row) => [keyOf(row.kind, row.code), row]));
    for (const kind of KINDS) for (const each of found[kind]) await write(ctx, kind, each, byKey.get(keyOf(kind, each.code)), ranAt);
    const linkedMen = new Set([...held.player.values(), ...found.player.flatMap(({ fplCode }) => (fplCode === null ? [] : [fplCode]))]);
    for (const player of fpl.players) if (linkedMen.has(player.code)) await noteFplCode(ctx, player);
    return countsOf(await heldLinks(ctx));
  },
});

/** FPL's code noted on his player row where it isn't yet: the widen-and-fill step before players
 *  move to Sportmonks' ids (spec/20; Craig, 12 Nov 2026, on #1423: "FPL's old code stays only as a
 *  note on the player"). Until that move a row's `code` is FPL's. */
export async function noteFplCode(ctx: MutationCtx, player: Doc<"players">) {
  if (player.fplCode === player.code) return;
  await ctx.db.patch("players", player._id, { fplCode: player.code });
  await keepScoutingPlayer(ctx, player.code);
}

const KINDS: readonly LinkKind[] = ["club", "player", "match"];
const keyOf = (kind: LinkKind, code: number) => `${kind}:${code}`;

function heldLinks(ctx: QueryCtx): Promise<Doc<"sportmonksFplLinks">[]> {
  return takeAllOrThrow(ctx.db.query("sportmonksFplLinks"), LINKS_MOST, `More than ${LINKS_MOST} links to FPL's codes are held`);
}

/** One row's link written: a new row, or a held unlinked one whose link or candidates changed. */
async function write(ctx: MutationCtx, kind: LinkKind, { code, fplCode, candidates }: Found, held: Doc<"sportmonksFplLinks"> | undefined, ranAt: number) {
  if (held === undefined) {
    await ctx.db.insert("sportmonksFplLinks", { kind, code, fplCode, candidates, since: ranAt });
    return;
  }
  if (held.fplCode === fplCode && held.candidates.join() === candidates.join()) return;
  await ctx.db.patch("sportmonksFplLinks", held._id, { fplCode, candidates });
}

/** How many of each kind are linked and unlinked. */
function countsOf(rows: readonly Doc<"sportmonksFplLinks">[]): Infer<typeof linkCounts> {
  const counts = { club: { linked: 0, unlinked: 0 }, player: { linked: 0, unlinked: 0 }, match: { linked: 0, unlinked: 0 } };
  for (const { kind, fplCode } of rows) counts[kind][fplCode === null ? "unlinked" : "linked"] += 1;
  return counts;
}

/** The Premier League's clubs, men and matches held, each feed's its own: the two share their tables
 *  (#3467), and FPL's `code` is not Sportmonks'. FPL's are the rows Sportmonks' read, which runs just
 *  before, marked dropped, or held from before rows named a competition. A past season's match is
 *  dropped whichever feed sent it (#3162), so it is FPL's where both its clubs are. */
async function rowsByFeed(ctx: QueryCtx): Promise<{ sportmonks: LinkRows; fpl: { clubs: Doc<"clubs">[]; players: Doc<"players">[]; matches: Doc<"fixtures">[] } }> {
  const tooMany = (what: string, most: number) => `More than ${most} Premier League ${what} are held`;
  const clubs = await takeAllOrThrow(ctx.db.query("clubs").filter(premierLeagueOnly), CLUBS_MOST, tooMany("clubs", CLUBS_MOST));
  const players = await takeAllOrThrow(ctx.db.query("players").filter(premierLeagueOnly), PLAYERS_MOST, tooMany("players", PLAYERS_MOST));
  const matches = await takeAllOrThrow(ctx.db.query("fixtures").withIndex("by_kickoff").filter(premierLeagueOnly), MATCHES_MOST, tooMany("matches", MATCHES_MOST));
  const isFpls = (row: { competition?: number; droppedAt?: number }) => row.competition === undefined || row.droppedAt !== undefined;
  const fplClubs = new Set(clubs.filter(isFpls).map(({ code }) => code));
  const isFplsMatch = (match: Doc<"fixtures">) => isFpls(match) && fplClubs.has(match.homeClubCode) && fplClubs.has(match.awayClubCode);
  return {
    sportmonks: { clubs: clubs.filter((row) => !isFpls(row)), players: players.filter((row) => !isFpls(row)), matches: matches.filter((match) => !isFplsMatch(match)) },
    fpl: { clubs: clubs.filter(isFpls), players: players.filter(isFpls), matches: matches.filter(isFplsMatch) },
  };
}

/** Every match FPL's reads have held, past seasons' too, those waiting for a date first, then by
 *  kickoff: every match held, but Sportmonks' own where its Premier League is read. */
export async function everyFplMatch(ctx: QueryCtx): Promise<readonly Doc<"fixtures">[]> {
  const read = await ctx.db
    .query("sportmonksCompetitions")
    .withIndex("by_competition", (q) => q.eq("competition", PREMIER_LEAGUE))
    .first();
  if (read?.on) return (await rowsByFeed(ctx)).fpl.matches;
  return takeAllOrThrow(ctx.db.query("fixtures").withIndex("by_kickoff").filter(premierLeagueOnly), MATCHES_MOST, `More than ${MATCHES_MOST} FPL matches are held`);
}

/** Each past season's men, Sportmonks' squads (sportmonksPastSquads.ts) and FPL's list (#3090),
 *  newest season first, so a man is linked by his latest names: one index step a season. */
async function pastSeasons(ctx: QueryCtx): Promise<PastSeason[]> {
  const seasons: PastSeason[] = [];
  const squads = () => ctx.db.query("sportmonksPastSquadMen");
  let row = await squads().withIndex("by_season_and_playerCode").order("desc").first();
  while (row !== null) {
    const { season } = row;
    const tooMany = (what: string) => `More than ${PLAYERS_MOST} ${what} are held for ${season}`;
    const men = squads().withIndex("by_season_and_playerCode", (q) => q.eq("season", season));
    const fplMen = ctx.db.query("pastSeasonPlayers").withIndex("by_season_and_playerCode", (q) => q.eq("season", season));
    seasons.push({
      men: (await takeAllOrThrow(men, PLAYERS_MOST, tooMany("Sportmonks past squad men"))).map((man) => ({ ...asPastMan(man), clubCode: man.clubCode })),
      fplMen: (await takeAllOrThrow(fplMen, PLAYERS_MOST, tooMany("past FPL men"))).map(asPastMan),
    });
    row = await squads()
      .withIndex("by_season_and_playerCode", (q) => q.lt("season", season))
      .order("desc")
      .first();
  }
  return seasons;
}

/** A past season's man, Sportmonks' or FPL's, as the linking reads him. */
function asPastMan({ playerCode, shortName, fullName, club, birthDate }: { playerCode: number; shortName: string; fullName: string; club: string; birthDate?: string }) {
  return { code: playerCode, name: shortName, fullName, club, ...(birthDate !== undefined && { birthDate }) };
}

/** One row's link, null for one the link run hasn't held yet. */
export function linkOf(ctx: QueryCtx, kind: LinkKind, code: number) {
  return ctx.db
    .query("sportmonksFplLinks")
    .withIndex("by_kind_and_code", (q) => q.eq("kind", kind).eq("code", code))
    .unique();
}

/** The admin's link of one Sportmonks row to FPL's code for it, over whatever the link run found:
 *  his standing override. A man a past season's squad holds can be linked before the link run has
 *  held him, and to a code only a past season's FPL list holds (S14.16). An FPL code another row of
 *  its kind holds is refused, as is a row or a code neither feed holds. */
export const linkByHand = internalMutation({
  args: { kind: sportmonksLinkKind, code: v.number(), fplCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { kind, code, fplCode }) => {
    const held = await linkOf(ctx, kind, code);
    if (held === null && !(kind === "player" && (await pastSquadMan(ctx, code)) !== null)) throw new Error(`No Sportmonks ${kind} ${code} is held for linking`);
    if (!(await fplHolds(ctx, kind, fplCode))) throw new Error(`FPL holds no ${kind} with code ${fplCode}`);
    const other = await ctx.db
      .query("sportmonksFplLinks")
      .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", kind).eq("fplCode", fplCode))
      .first();
    if (other !== null && other.code !== code) throw new Error(`FPL's ${kind} ${fplCode} is already Sportmonks' ${other.code}`);
    if (held === null) await ctx.db.insert("sportmonksFplLinks", { kind, code, fplCode, candidates: [], byHand: true, since: Date.now() });
    else await ctx.db.patch("sportmonksFplLinks", held._id, { fplCode, candidates: [], byHand: true });
    if (kind === "player") await notePlayerLink(ctx, held?.fplCode ?? null, fplCode);
    return null;
  },
});

/** A past season's squad's row for a man, null where no past squad holds him. */
function pastSquadMan(ctx: QueryCtx, playerCode: number) {
  return ctx.db
    .query("sportmonksPastSquadMen")
    .withIndex("by_playerCode", (q) => q.eq("playerCode", playerCode))
    .first();
}

/** A man linked by hand: FPL's code noted on his row, and taken off the row he was linked to before. */
async function notePlayerLink(ctx: MutationCtx, was: number | null, fplCode: number) {
  const rowOf = (code: number) => ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).first();
  const before = was === null || was === fplCode ? null : await rowOf(was);
  if (before !== null) {
    await ctx.db.patch("players", before._id, { fplCode: undefined });
    await keepScoutingPlayer(ctx, before.code);
  }
  const now = await rowOf(fplCode);
  if (now !== null) await noteFplCode(ctx, now);
}

async function fplHolds(ctx: QueryCtx, kind: LinkKind, fplCode: number): Promise<boolean> {
  const table = ({ club: "clubs", player: "players", match: "fixtures" } as const)[kind];
  const row = await ctx.db
    .query(table)
    .withIndex("by_code", (q) => q.eq("code", fplCode))
    .first();
  if (row !== null || kind !== "player") return row !== null;
  return (await pastFplMan(ctx, fplCode)) !== null;
}

/** Every man linked to FPL's code for him: his Sportmonks id and that code. */
export function linkedMen(ctx: QueryCtx): Promise<{ code: number; fplCode: number }[]> {
  return linkedOf(ctx, "player", PLAYERS_MOST, "men");
}

/** Every `kind` linked to FPL's code for it: its Sportmonks id and that code. */
export async function linkedOf(ctx: QueryCtx, kind: LinkKind, most: number, what: string): Promise<{ code: number; fplCode: number }[]> {
  const linked = ctx.db.query("sportmonksFplLinks").withIndex("by_kind_and_fplCode", (q) => q.eq("kind", kind).gt("fplCode", null));
  const rows = await takeAllOrThrow(linked, most, `More than ${most} ${what} are linked to FPL's codes`);
  return rows.flatMap(({ code, fplCode }) => (fplCode === null ? [] : [{ code, fplCode }]));
}

const keyLinks = v.union(v.null(), v.array(v.object({ code: v.number(), fplCode: v.number() })));

/** What FPL's reads (S20.34, `keyedPlayers` in feedIds.ts) and a past season's load hand players
 *  over on: null while the `playerKey` setting is FPL's code, until the players switch (#3018)
 *  sets it, otherwise every man's link. */
export const playerKeyLinks = async (ctx: QueryCtx) => ((await savedSetting(ctx, "playerKey")) === "sportmonksId" ? await linkedMen(ctx) : null);
export const playerKeys = internalQuery({ args: {}, returns: keyLinks, handler: (ctx) => playerKeyLinks(ctx) });

/** What FPL's reads hand clubs over on (S20.34, `keyedClubs` in feedIds.ts): null while the
 *  `clubKey` setting is FPL's code, as it is until the clubs switch (#3019) sets it, otherwise every
 *  club's link. */
export const clubKeys = internalQuery({
  args: {},
  returns: keyLinks,
  handler: async (ctx) => ((await savedSetting(ctx, "clubKey")) === "sportmonksId" ? await linkedClubs(ctx) : null),
});

/** What FPL's and the Premier League's reads hand matches over on (S20.34, `keyedMatches` and
 *  `fixtureCodeIn` in feedIds.ts): null while the `matchKey` setting is FPL's code, as it is until
 *  the matches switch (#3020) sets it, otherwise every match's link. */
export const matchKeys = internalQuery({
  args: {},
  returns: keyLinks,
  handler: async (ctx) => ((await savedSetting(ctx, "matchKey")) === "sportmonksId" ? await linkedOf(ctx, "match", MATCHES_MOST, "matches") : null),
});

/** Every club linked to FPL's code for it: its Sportmonks id and that code. */
export function linkedClubs(ctx: QueryCtx): Promise<{ code: number; fplCode: number }[]> {
  return linkedOf(ctx, "club", CLUBS_MOST, "clubs");
}

/** A man in a past season's FPL list by his code, the latest season's where several hold him. */
export function pastFplMan(ctx: QueryCtx, playerCode: number) {
  return ctx.db
    .query("pastSeasonPlayers")
    .withIndex("by_playerCode_and_season", (q) => q.eq("playerCode", playerCode))
    .order("desc")
    .first();
}

const unlinkedRow = v.object({
  kind: sportmonksLinkKind,
  code: v.number(),
  /** The FPL codes it might be: none when nothing fits. */
  candidates: v.array(v.number()),
  since: v.number(),
  /** A man's first Premier League minute: what put him on the list. */
  firstPlayedAt: v.optional(v.number()),
  /** For a man yet to play, a past season whose squad holds him: what put him on the list. */
  pastSeason: v.optional(v.number()),
});

/** What the admin links by hand: every unlinked club and match, and every unlinked man once he has
 *  played a Premier League minute (Craig, 12 Nov 2026: "Once he plays") or a past season's squad
 *  holds him, so he is linked before the players switch (S14.38); the rest stay unlinked quietly.
 *  Clubs, then men, then matches, each oldest first. */
export const unlinked = internalQuery({
  args: {},
  returns: v.array(unlinkedRow),
  handler: async (ctx) => {
    const listed: Infer<typeof unlinkedRow>[] = [];
    for (const kind of KINDS) {
      const rows = ctx.db.query("sportmonksFplLinks").withIndex("by_kind_and_fplCode", (q) => q.eq("kind", kind).eq("fplCode", null));
      for (const { code, candidates, since } of await takeAllOrThrow(rows, LINKS_MOST, `More than ${LINKS_MOST} unlinked ${kind}s are held`)) {
        if (kind !== "player") {
          listed.push({ kind, code, candidates, since });
          continue;
        }
        const played = await firstMinuteOf(ctx, code);
        if (played !== null) {
          listed.push({ kind, code, candidates, since, firstPlayedAt: played.at });
          continue;
        }
        const pastMan = await pastSquadMan(ctx, code);
        if (pastMan !== null) listed.push({ kind, code, candidates, since, pastSeason: pastMan.season });
      }
    }
    return listed;
  },
});

