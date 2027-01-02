import type { WithoutSystemFields } from "convex/server";
import { v, type Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../../_generated/server";
import { clubRow, fixtureRecord, playerRecord, roundRecord, sportmonksLineupMan } from "../../schema";
import { inPremierLeague, PREMIER_LEAGUE } from "../../shared/competitions";
import { heldById, upserted, upsertEach, type Upserted } from "./heldRows";
import { heldFixturesSeason } from "./fixtures";
import { leavingTestGameweeks } from "../../shared/testGameweeks";
import { isLikelierToMiss } from "../../shared/playerAvailability";
import { seedColours } from "../clubs/clubKits";
import { heldGameweeksSeason, heldRound } from "../../gameweeks/seasonGameweeks";
import { latestKickedOff } from "../../gameweeks/leagueDeadlines";
import { isCurrent } from "../clubs/players";
import { logFailure } from "../../shared/errors";
import { seasonStartYear } from "../../shared/time";
import { placeInWindows } from "../../gameweeks/roundStarts";
import {
  afterGameweeksSent,
  afterGameweeksSentAgain,
  afterKickoffsChanged,
  afterMatchesSent,
  afterPlayersSent,
  afterSeasonMoved,
  beforeMatchesWritten,
} from "./afterFootballSync";

// The one writer of the site's clubs, players, fixtures and rounds (#21, #3467, #3468): what the feed
// sent for a competition upserted in batches, then every row of that competition it did not send
// marked `droppedAt` (droppedRows.ts), never deleted, and only by a sync that read the whole list (#64). Rows are
// matched on their stable key, a player on his `playerId`, so one sent again is unmarked in his own
// row. Sportmonks' sync (feed/sportmonksSync.ts) sends all four, a competition at a time
// (S20.39); a past season's are added by hand (`addPast`). A sync only ever marks its own
// competition's rows. What follows the Premier League's, in the deadlines, stats, scoring, waivers
// and Scouting, runs from afterFootballSync.ts; another competition's rows are only written, as
// every league plays the Premier League's for now.

/** The competition a sync's rows are for, by Sportmonks' league id. */
const competition = v.number();

export const upsertClubs = internalMutation({
  args: { competition, rows: v.array(clubRow) },
  returns: upserted,
  handler: async (ctx, { competition, rows }): Promise<Upserted> => {
    const upserted = await upsertEach(ctx, "clubs", rows.map(withDetailsSent), competition, (row) => heldById(ctx, "clubs", row.clubId));
    // A club with no colours held gets its first from the file (clubKits.ts, #838).
    if (competition === PREMIER_LEAGUE) await seedColours(ctx, rows);
    return upserted;
  },
});

/** A club with its ground, capacity and manager each set, to undefined where the feed sent none,
 *  so a sync that no longer sends one clears the held one rather than keeping it (#1938): the
 *  compare sees the change and the patch removes the field (Convex drops a field patched to
 *  undefined). The read's own undefined never reaches a mutation, as Convex drops it in transit. */
function withDetailsSent(row: Infer<typeof clubRow>): Infer<typeof clubRow> {
  return { stadium: undefined, capacity: undefined, manager: undefined, ...row };
}

export const upsertPlayers = internalMutation({
  args: { competition, rows: v.array(playerRecord) },
  returns: upserted,
  handler: async (ctx, { competition, rows: sent }): Promise<Upserted> => {
    // A photo or club number set to undefined where none came, so one taken back, or left behind at
    // his old club, is cleared, as a club's details are; so is the mark of a man only a line-up had named,
    // and a whole name the feed no longer marks (S04.64). The admin's `nameByHand` is never sent, so it stays.
    const heldRows = new Map(await Promise.all(sent.map(async ({ playerId }) => [playerId, await heldById(ctx, "players", playerId)] as const)));
    const since = await clubSinceOf(ctx, competition, Date.now());
    const rows = sent.map((row) => ({
      photo: undefined,
      clubNumber: undefined,
      lineupSeason: undefined,
      wholeName: undefined,
      ...row,
      ...since(heldRows.get(row.playerId) ?? null, row.clubId),
    }));
    const newcomers: number[] = [];
    const written: number[] = [];
    const sidelined: number[] = [];
    const upserted = await upsertEach(ctx, "players", rows, competition, async (row) => {
      const held = heldRows.get(row.playerId) ?? null;
      if (arrivedOf(held)) newcomers.push(row.playerId);
      if (held === null) written.push(row.playerId);
      return held;
    }, (held, row) => {
      written.push(held.playerId);
      if (isLikelierToMiss(held.availability, row.availability)) sidelined.push(held.playerId);
    });
    // New, or sent again after a gap (#1489); only the rows written move Scouting's (#2010).
    if (competition === PREMIER_LEAGUE) await afterPlayersSent(ctx, newcomers, written, sidelined);
    return upserted;
  },
});

/** A Premier League man's `clubSince` (#4503): `now` where the feed sends a held man at another club,
 *  begun or not, so it is always his club's (#4638), or, once the season has begun, a man who arrived,
 *  who is given `arrivedAt` too, so only an arrival hides his weeks before he came (#4806). */
async function clubSinceOf(ctx: MutationCtx, competition: number, now: number) {
  const begun = competition === PREMIER_LEAGUE && (await latestKickedOff(ctx)) !== null;
  return (held: Doc<"players"> | null, clubId: number): { clubSince?: number; arrivedAt?: number } => {
    if (competition !== PREMIER_LEAGUE) return {};
    if (begun && arrivedOf(held)) return { clubSince: now, arrivedAt: now };
    return held !== null && held.clubId !== clubId ? { clubSince: now } : {};
  };
}

/** A man new to the Premier League's rows, or sent again after a gap (#1489). */
const arrivedOf = (held: Doc<"players"> | null) => held === null || held.droppedAt !== undefined || !inPremierLeague(held);

export const upsertFixtures = internalMutation({
  args: { competition, rows: v.array(fixtureRecord) },
  returns: upserted,
  handler: async (ctx, { competition, rows: sent }): Promise<Upserted> => {
    // Another competition's matches keep their feed's round: the windows are the Premier League's.
    if (competition !== PREMIER_LEAGUE) return await upsertEach(ctx, "fixtures", sent, competition, (row) => heldById(ctx, "fixtures", row.fixtureId));
    // In the same transaction as the kickoffs it may move (#150).
    await beforeMatchesWritten(ctx);
    const season = await heldFixturesSeason(ctx);
    // Each match is held in the gameweek its kickoff falls in, never the feed's round (#1416).
    // One in a gameweek test mode has finished stays as it is (S20.47).
    // Each keeps the feed's round, the held one while the feed gives none, as for a postponed
    // match waiting for a new date (#4164).
    const rounded = await Promise.all(sent.map(async (row) => ({ ...row, round: row.gameweek ?? (await heldById(ctx, "fixtures", row.fixtureId))?.round })));
    const rows = await leavingTestGameweeks(ctx, await placeInWindows(ctx, rounded, Date.now()));
    const moved: WithoutSystemFields<Doc<"fixtures">>[] = [];
    let kickoffsChanged = false;
    const touched: (number | null)[] = [];
    const held = async (row: WithoutSystemFields<Doc<"fixtures">>) => {
      const fixture = await heldById(ctx, "fixtures", row.fixtureId);
      kickoffsChanged ||= fixture === null || fixture.kickoff !== row.kickoff;
      // Where each match new, moved, re-timed or sent again was and now is.
      if (fixture?.kickoff !== row.kickoff || fixture.gameweek !== row.gameweek || fixture.droppedAt !== undefined) touched.push(fixture?.gameweek ?? null, row.gameweek);
      return fixture;
    };
    const upserted = await upsertEach(ctx, "fixtures", rows, competition, held, (fixture, row) => {
      if (fixture.gameweek !== row.gameweek || fixture.droppedAt !== undefined) moved.push(row);
    });
    await afterMatchesSent(ctx, moved, touched);
    if (kickoffsChanged && moved.length === 0) await afterKickoffsChanged(ctx);
    await afterSeasonMoved(ctx, season);
    return upserted;
  },
});

export const upsertRounds = internalMutation({
  args: { competition, rows: v.array(roundRecord) },
  returns: upserted,
  handler: async (ctx, { competition, rows: sent }): Promise<Upserted> => {
    const rows = sent.map((row) => ({ ...row, competition }));
    // Each season's are their own rows, never last season's overwritten (#66).
    const sentAgain: Doc<"rounds">[] = [];
    const upserted = await upsertEach(ctx, "rounds", rows, competition, (row) => heldRound(ctx, row), (held) => {
      if (held.droppedAt !== undefined) sentAgain.push(held);
    });
    if (competition !== PREMIER_LEAGUE) return upserted;
    // A gameweek of this season sent again after a read left it out lets go of the deadline it kept (#4426).
    const heldSeason = await heldGameweeksSeason(ctx);
    await afterGameweeksSentAgain(ctx, sentAgain.filter((held) => held.season === heldSeason).map(({ number }) => number));
    await afterGameweeksSent(ctx);
    return upserted;
  },
});

type LineupMan = Pick<Infer<typeof sportmonksLineupMan>, "playerId" | "teamId" | "name" | "number">;

/** The men a Premier League line-up names whom no squad has sent, an academy man on the bench say, held at
 *  the club they are named for (S20.52), and what follows a new player run for each. One the league has now
 *  is left at his club, kept for the season if the last read left him out; one who had left it, or was in another competition, is back in his own row. One sent
 *  with no name is logged and left out. Each is dated at his club as a squad's man is (`clubSinceOf`, #4806). */
export async function holdLineupMen(ctx: MutationCtx, fixtureId: number, men: readonly LineupMan[]): Promise<void> {
  const now = Date.now();
  const since = await clubSinceOf(ctx, PREMIER_LEAGUE, now);
  const added: number[] = [];
  for (const { playerId, teamId: clubId, name, number: clubNumber } of men) {
    const held = await heldById(ctx, "players", playerId);
    if (held !== null && isCurrent(held)) {
      // One the last read left out is kept for the season, as one who had gone (#4758).
      if (held.unsentAt !== undefined) await ctx.db.patch("players", held._id, { lineupSeason: seasonStartYear(now), unsentAt: undefined });
      continue;
    }
    const here = { clubId, clubNumber, competition: PREMIER_LEAGUE, lineupSeason: seasonStartYear(now), availability: "available" as const, availabilityReason: "", sidelineKind: undefined, ...since(held, clubId) };
    if (held !== null) await ctx.db.patch("players", held._id, { ...here, droppedAt: undefined });
    else if (name) await ctx.db.insert("players", { playerId, name, fullName: name, ...here });
    else {
      logFailure(`match ${fixtureId}'s line-ups`, `player ${playerId} was sent with no name, and isn't held`);
      continue;
    }
    added.push(playerId);
  }
  if (added.length > 0) await afterPlayersSent(ctx, added, added, []);
}

/** `holdLineupMen`, for the read of a match's team sheets. */
export const holdTeamSheetMen = internalMutation({
  args: { fixtureId: v.number(), men: v.array(sportmonksLineupMan.pick("playerId", "teamId", "name", "number")) },
  returns: v.null(),
  handler: async (ctx, { fixtureId, men }) => {
    await holdLineupMen(ctx, fixtureId, men);
    return null;
  },
});

/** A past season's clubs, men and matches (S20.40), each held as dropped from the start, so it is in
 *  no current list. A row already held, this season's or one written before, is left as it is, and
 *  nothing follows from any: no league's waivers, trades, deadlines or Scouting. */
export const addPast = internalMutation({
  args: { competition, addedAt: v.number(), clubs: v.optional(v.array(clubRow)), players: v.optional(v.array(playerRecord)), fixtures: v.optional(v.array(fixtureRecord)) },
  returns: v.null(),
  handler: async (ctx, { competition, addedAt, clubs = [], players = [], fixtures = [] }) => {
    const past = { competition, droppedAt: addedAt };
    for (const row of clubs) if ((await heldById(ctx, "clubs", row.clubId)) === null) await ctx.db.insert("clubs", { ...row, ...past });
    for (const row of players) if ((await heldById(ctx, "players", row.playerId)) === null) await ctx.db.insert("players", { ...row, ...past });
    for (const row of fixtures) if ((await heldById(ctx, "fixtures", row.fixtureId)) === null) await ctx.db.insert("fixtures", { ...row, ...past });
    return null;
  },
});
