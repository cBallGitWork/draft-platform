import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { adminOf } from "../shared/leagueAccess";
import { fixtureById } from "../football/matches/fixtures";
import { currentClubs, currentPlayersAt, playerById, playersNamed } from "../football/clubs/players";
import { EVERY_LEAGUE, howPositionsCount, type HowPositionsCount, type PositionsFor } from "./positionSettings";
import { positionsFromStarts, positionsOf, startsByPosition, type Start, type WorkedOutPositions } from "./positions";
import type { Position } from "./positionTables";
import { internal } from "../_generated/api";
import { approveMode, changeThresholds, clubColoursRecord, nameByHand, position } from "../schema";
import { heldColours } from "../football/clubs/clubKits";
import { keepScoutingPlayer } from "../scouting/scoutingPlayers";
import type { Area } from "../lineup/pitch";
import { areaShape } from "../lineup/pitchShape";
import { minimumAreas } from "../squads/areaMinimums";
import { keptWithStart, lineFrom, type LineNow } from "./lines";
import type { ChangeThresholds } from "./positionChanges";

// Each player's positions (#22): his row holds what the feeds gave (his starts, his label) and the
// admin's say, and `positionsOf` works his positions out from it on every read, so a change to
// either, or to the approve mode, needs no recount. Every function here is the admin's alone
// (spec/06, The admin oversees them; #87), checked on the server by his email.

type Row = Doc<"playerPositions">;
/** What a row holds about a player, without what identifies it. */
type RowFields = Omit<Row, "_id" | "_creationTime" | "playerId">;

/** A player's row before any feed or the admin has written to it. */
const EMPTY_ROW: RowFields = { starts: [], approved: [], set: [], removed: [] };

const heldPosition = v.object({
  position,
  source: v.union(v.literal("starts"), v.literal("label"), v.literal("admin")),
  confirmed: v.boolean(),
  flaggedElsewhere: v.union(v.number(), v.null()),
});
const playerPositions = v.object({
  positions: v.array(heldPosition),
  proposals: v.array(position),
  removed: v.array(position),
  unknownFormations: v.array(v.string()),
  unknownLabel: v.union(v.string(), v.null()),
});

const playerForAdmin = playerPositions.extend({
  /** Sportmonks' label for him, null until a squad names him. */
  label: v.union(v.string(), v.null()),
  /** The area the admin set while no feed places him (unplacedAreas.ts), or null for none. */
  unplacedArea: v.union(areaShape, v.null()),
  /** Whether Sportmonks marks him as going by his whole name, and the admin's setting over it, null
   *  for none (wholeNames.ts, S04.64); the feed's false for one no squad has named. */
  wholeName: v.object({ feed: v.boolean(), byHand: v.union(nameByHand, v.null()) }),
  /** Where his newest starts put him, the most first, and the newest match there: its gameweek is
   *  null when it has none or the match isn't held. */
  starts: v.array(v.object({ position, starts: v.number(), last: v.object({ kickoff: v.number(), gameweek: v.union(v.number(), v.null()) }) })),
});
export type PlayerForAdmin = Infer<typeof playerForAdmin>;

/** His positions, worked out now, and what they come from, for the admin's panel on him; a player
 *  no feed has named yet has none. */
export const ofPlayer = query({
  args: { playerId: v.number() },
  returns: playerForAdmin,
  handler: async (ctx, { playerId }): Promise<PlayerForAdmin> => {
    await adminOf(ctx);
    const row = (await findRow(ctx, playerId)) ?? EMPTY_ROW;
    const player = await playerById(ctx, playerId);
    const starts = startsByPosition(row.starts).map(async ({ position: startedAt, starts: count, newest }) => {
      const fixture = await fixtureById(ctx, newest.fixtureId);
      return { position: startedAt, starts: count, last: { kickoff: newest.kickoff, gameweek: fixture?.gameweek ?? null } };
    });
    return {
      ...positionsFrom(row, await howPositionsCount(ctx, EVERY_LEAGUE)),
      label: row.plLabel ?? null,
      unplacedArea: row.unplacedArea ?? null,
      wholeName: { feed: player?.wholeName === true, byHand: player?.nameByHand ?? null },
      starts: await Promise.all(starts),
    };
  },
});

/** His positions now, from his row and how positions count. */
export function positionsFrom(row: RowFields, how: HowPositionsCount): WorkedOutPositions {
  return positionsOf({
    starts: row.starts,
    plLabel: row.plLabel ?? null,
    admin: { approved: row.approved, confirmedLabel: row.confirmedLabel ?? null, set: row.set, removed: row.removed },
    ...how,
  });
}

/** His positions worked out from `row` (`positionsFrom`), the positions alone. */
export function positionListFrom(row: RowFields, how: HowPositionsCount): Position[] {
  return positionsFrom(row, how).positions.map(({ position }) => position);
}

/** Approves the positions his starts have waiting in the queue, and his label as it stands. */
export const approvePlayer = mutation({
  args: { playerId: v.number() },
  returns: v.null(),
  handler: async (ctx, { playerId }) => {
    await adminOf(ctx);
    await approve(ctx, await heldRow(ctx, playerId));
    await ctx.runMutation(internal.positions.positionWarnings.warnEveryLeagueSoon, {});
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshThese, { playerIds: [playerId] });
    return null;
  },
});

/** Approves every player at the club now, as `approvePlayer` does, and says how many. One who
 *  has left the Premier League is not approved, nor given a row. */
export const approveClub = mutation({
  args: { clubId: v.number() },
  returns: v.number(),
  handler: async (ctx, { clubId }): Promise<number> => {
    await adminOf(ctx);
    const players = await currentPlayersAt(ctx, clubId);
    for (const player of players) await approve(ctx, await heldRow(ctx, player.playerId));
    await ctx.runMutation(internal.positions.positionWarnings.warnEveryLeagueSoon, {});
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshMoved, { cursor: null });
    return players.length;
  },
});

/** Gives him `position` until the admin removes it: support striker is set this way (spec/06). */
export const setPosition = mutation({
  args: { playerId: v.number(), position },
  returns: v.null(),
  handler: async (ctx, { playerId, position: given }) => {
    await adminOf(ctx);
    const row = await heldRow(ctx, playerId);
    await patchRow(ctx, row, { set: withOne(row.set, given), removed: withoutOne(row.removed, given) });
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshThese, { playerIds: [playerId] });
    return null;
  },
});

/** Takes `position` from him, wherever it came from, and keeps it off through every recount. */
export const removePosition = mutation({
  args: { playerId: v.number(), position },
  returns: v.null(),
  handler: async (ctx, { playerId, position: taken }) => {
    await adminOf(ctx);
    const row = await heldRow(ctx, playerId);
    await ctx.runMutation(internal.positions.positionWarnings.warnOfAdminRemovalNow, { playerId, position: taken });
    await patchRow(ctx, row, { set: withoutOne(row.set, taken), removed: withOne(row.removed, taken) });
    await ctx.runMutation(internal.positions.positionWarnings.warnEveryLeagueSoon, {});
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshThese, { playerIds: [playerId] });
    return null;
  },
});

/** A player as the dashboard names him (spec/06): his full name for the links it gives. */
const queuedPlayer = { playerId: v.number(), name: v.string(), fullName: v.string(), clubId: v.number() };

/** A player in the queue, with the positions he has now. */
const waitingPlayer = { ...queuedPlayer, positions: v.array(position) };

const positionsQueue = v.object({
  newSignings: v.array(v.object({ ...waitingPlayer, label: v.string() })),
  /** Players with no position, nor one waiting or taken away, and no area set for them (`S06.1`). */
  unplaced: v.array(v.object(waitingPlayer)),
  waiting: v.array(v.object({ ...waitingPlayer, proposals: v.array(v.object({ position, starts: v.number() })) })),
  /** Positions from starts a run elsewhere has flagged, then removed (spec/06, When positions change). */
  flagged: v.array(v.object({ ...waitingPlayer, position, startsElsewhere: v.number() })),
  removed: v.array(v.object({ ...waitingPlayer, position })),
  /** The clubs, by name, for approving one whole and setting its colours (spec/15): null for a club
   *  with none held, which waits in the queue (#838). */
  clubs: v.array(v.object({ clubId: v.number(), name: v.string(), colours: v.union(clubColoursRecord, v.null()) })),
  approveMode,
  thresholds: changeThresholds,
});
export type PositionsQueue = Infer<typeof positionsQueue>;

/** The admin's queue (spec/06; spec/15): new signings, whose starts give no position yet (fewer than
 *  3 at a place) and who play on their label until he confirms it, the men with no position at all
 *  until he sets their area (`S06.1`), the men whose starts give
 *  positions waiting for his approval (none while they count at once: only changes come to him,
 *  `S06.14`), positions flagged or removed, and each club's colours. By name. It reads the rows of
 *  today's players only, within players.ts's caps, which throw past them rather than lose the
 *  newest, who are the new signings (#214). */
export const queue = query({
  args: {},
  returns: positionsQueue,
  handler: async (ctx) => {
    await adminOf(ctx);
    const how = await howPositionsCount(ctx, EVERY_LEAGUE);
    const newSignings = [];
    const unplaced = [];
    const waiting = [];
    const flagged = [];
    const removed = [];
    const currentClubsHeld = await currentClubs(ctx);
    const currentPlayers = (await Promise.all(currentClubsHeld.map((club) => currentPlayersAt(ctx, club.clubId)))).flat();
    for (const player of currentPlayers) {
      const row = (await findRow(ctx, player.playerId)) ?? EMPTY_ROW;
      const positionsNow = positionsFrom(row, how);
      const who = {
        playerId: player.playerId,
        name: player.name,
        fullName: player.fullName,
        clubId: player.clubId,
        positions: positionsNow.positions.map((each) => each.position),
      };
      if ([who.positions, positionsNow.proposals, positionsNow.removed].every((none) => none.length === 0) && row.unplacedArea === undefined) {
        unplaced.push(who);
      }
      const onLabel = positionsFromStarts(row.starts).positions.length === 0;
      if (onLabel && row.plLabel !== undefined && row.confirmedLabel !== row.plLabel) {
        newSignings.push({ ...who, label: row.plLabel });
      }
      if (how.approveMode === "proposals" && positionsNow.proposals.length > 0) {
        const startsAt = startsByPosition(row.starts);
        const proposals = startsAt.filter((each) => positionsNow.proposals.includes(each.position));
        waiting.push({ ...who, proposals: proposals.map(({ position: proposed, starts }) => ({ position: proposed, starts })) });
      }
      for (const { position: held, flaggedElsewhere } of positionsNow.positions) {
        if (flaggedElsewhere !== null) flagged.push({ ...who, position: held, startsElsewhere: flaggedElsewhere });
      }
      for (const lost of positionsNow.removed) removed.push({ ...who, position: lost });
    }
    const byName = (one: { name: string }, other: { name: string }) => one.name.localeCompare(other.name);
    const colours = new Map((await heldColours(ctx)).map(({ clubId, ...held }) => [clubId, held]));
    const clubs = currentClubsHeld
      .map(({ clubId, name }) => ({ clubId, name, colours: colours.get(clubId) ?? null }))
      .sort(byName);
    return {
      newSignings: newSignings.sort(byName),
      unplaced: unplaced.sort(byName),
      waiting: waiting.sort(byName),
      flagged: flagged.sort(byName),
      removed: removed.sort(byName),
      clubs,
      approveMode: how.approveMode,
      thresholds: how.thresholds,
    };
  },
});

const foundPlayer = v.object({
  ...queuedPlayer,
  positions: v.array(heldPosition),
  /** The area the admin set while no feed places him (unplacedAreas.ts), or null for none. */
  unplacedArea: v.union(areaShape, v.null()),
});
export type FoundPlayerPositions = Infer<typeof foundPlayer>;

/** Players whose name matches, with their positions now and any area the admin set for him while
 *  he has none, for the admin to correct any of them (spec/06). Never those who have left the
 *  Premier League. */
export const find = query({
  args: { text: v.string() },
  returns: v.array(foundPlayer),
  handler: async (ctx, { text }) => {
    await adminOf(ctx);
    if (!text.trim()) return [];
    const how = await howPositionsCount(ctx, EVERY_LEAGUE);
    const found = await playersNamed(ctx, text);
    return Promise.all(
      found.map(async (player) => {
        const row = (await findRow(ctx, player.playerId)) ?? EMPTY_ROW;
        return {
          playerId: player.playerId,
          name: player.name,
          fullName: player.fullName,
          clubId: player.clubId,
          positions: positionsFrom(row, how).positions,
          unplacedArea: row.unplacedArea ?? null,
        };
      }),
    );
  },
});

/** A player's positions now, by his id. */
export type PositionsNow = (code: number) => Promise<Position[]>;

/** The areas whose squad minimums a player can fill now, by his id (areaMinimums.ts's
 *  `minimumAreas`): `positionsThen` counts him at positions he had before (a drafted player's,
 *  #1484) in place of his positions now; one who had none then counts as he stands now. */
export type MinimumAreasNow = (code: number, positionsThen?: readonly Position[]) => Promise<Area[]>;

/** Each player's positions now, as `playerPositionsNow` reads them, for anyone's screen. */
export async function positionsNow(ctx: QueryCtx, positionsFor: PositionsFor): Promise<PositionsNow> {
  return (await playerPositionsNow(ctx, positionsFor)).positionsOf;
}

/** Each player's positions now, as the league's own deadlines have them (#895; EVERY_LEAGUE for
 *  what no one league owns), none for a player no feed has named yet, and the areas whose squad
 *  minimums he can fill (#317), which the admin's area gives an unplaced player (spec/06 `S06.1`).
 *  How positions count is read once, here, and each player's row once per lookup, for both (#1532):
 *  a draft pick asks after the same players several times over, near Convex's read limit. A caller
 *  that writes a player's positions takes a new lookup to read them again. His line in a classic
 *  league (spec/22, Lines) is read from the same row. */
export async function playerPositionsNow(ctx: QueryCtx, positionsFor: PositionsFor): Promise<{ positionsOf: PositionsNow; minimumAreasOf: MinimumAreasNow; lineOf: LineNow }> {
  const how = await howPositionsCount(ctx, positionsFor);
  const rows = new Map<number, Promise<RowFields>>();
  const rowOf = (code: number): Promise<RowFields> => {
    const known = rows.get(code);
    if (known !== undefined) return known;
    const row = findRow(ctx, code).then((found) => found ?? EMPTY_ROW);
    rows.set(code, row);
    return row;
  };
  const positionsOf: PositionsNow = async (code) => positionListFrom(await rowOf(code), how);
  const minimumAreasOf: MinimumAreasNow = async (code, positionsThen) =>
    minimumAreas(positionsThen?.length ? positionsThen : await positionsOf(code), (await rowOf(code)).unplacedArea ?? null);
  const lineOf: LineNow = async (code) => lineFrom(await rowOf(code), how).line;
  return { positionsOf, minimumAreasOf, lineOf };
}

/** Everything `positionsOf` works out for him now, flags and removals with his positions. */
export async function workedOutNow(ctx: QueryCtx, code: number, how: HowPositionsCount): Promise<WorkedOutPositions> {
  return positionsFrom((await findRow(ctx, code)) ?? EMPTY_ROW, how);
}

/** His row, made empty if he has none yet. */
export async function heldRow(ctx: MutationCtx, code: number): Promise<Row> {
  const row = await findRow(ctx, code);
  if (row !== null) return row;
  const id = await ctx.db.insert("playerPositions", { playerId: code, ...EMPTY_ROW });
  await keepScoutingPlayer(ctx, code);
  return (await ctx.db.get("playerPositions", id))!;
}

export function findRow(ctx: QueryCtx, code: number): Promise<Row | null> {
  return ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique();
}

/** Adds the positions waiting in the admin's queue to what he approved before, and confirms his
 *  label: never one a run elsewhere has already taken, which the queue doesn't show him and whose
 *  approval would tell a manager he lost it (`S06.12`). */
async function approve(ctx: MutationCtx, row: Row): Promise<void> {
  const { proposals } = positionsFrom(row, await howPositionsCount(ctx, EVERY_LEAGUE));
  const approved = proposals.reduce(withOne, row.approved);
  await patchRow(ctx, row, { approved, confirmedLabel: row.plLabel });
}

/** Writes `fields` to his row, and his Scouting row's copy of it (scoutingPlayers.ts, #1559): every
 *  write to a positions row is made here. */
export async function patchRow(ctx: MutationCtx, row: Row, fields: Partial<RowFields>): Promise<void> {
  await ctx.db.patch("playerPositions", row._id, fields);
  await keepScoutingPlayer(ctx, row.playerId);
}

/** `patchRow` with `start` filed among his starts, keeping where his line stood after any it drops
 *  from his window (lines.ts `keptWithStart`). */
export async function patchRowWithStart(ctx: MutationCtx, row: Row, start: Start, thresholds: ChangeThresholds, fields: Partial<RowFields>): Promise<void> {
  await patchRow(ctx, row, { ...keptWithStart(row, start, thresholds), ...fields });
}

function withOne(positions: Position[], added: Position): Position[] {
  return positions.includes(added) ? positions : [...positions, added];
}

function withoutOne(positions: Position[], dropped: Position): Position[] {
  return positions.filter((each) => each !== dropped);
}
