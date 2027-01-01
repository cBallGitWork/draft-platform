import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { cardOpensAt } from "../playerCard/cardPoints";
import { draftRulesOf } from "../rules/firstRules";
import { latestRules } from "../rules/rulesHistory";
import { leaguePositions } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import { leaguePosition, tradedPick } from "../schema";
import { memberOf, ownTeamOrNone } from "../shared/leagueAccess";
import { clubsByCode, playerByCode, wholeNameOf } from "../football/clubs/players";
import type { Area } from "../lineup/pitch";
import { areaShape, slotPosition } from "../lineup/pitchShape";
import { areasShort, minimumAreas } from "../squads/areaMinimums";
import { draftsUnder } from "./draftLegal";
import { positionsShort } from "./fieldsEleven";
import { picksAtClockStart } from "./draftClock";
import { pickSecondsOf } from "./draftPickTime";
import { draftIsOver, draftOf, liveClockOf, turnAfter, turnNow } from "./draftRow";
import { fullClockToRun, isOnAutoPick, timeoutCountOf } from "./draftTimeouts";

// The draft room's reads (spec/04, The draft room; #1098), beside the draft's own (draftStart.ts
// `ofLeague`): the picks made, for the board, and whether the room is in the menu. The room is in
// the menu from the moment the league is set up (Craig, 4 Nov 2026), and leaves it once the draft
// is over: "no the room goes off the meny, results can be somehwere else for record" (Craig, 4 Nov
// 2026, on #1098).

/** A pick on the board: its number, the team that made it, whether the draft made it (auto-pick,
 *  marked "auto" for the whole league; Craig, 5 Nov 2026, on #1100), `missed` when it did so as
 *  its manager's clock ran out, for his missed-pick notice (S04.79), and the player it took, with
 *  `wholeName` where his name shows whole (S04.64), his club's short name and his main position
 *  when he was drafted (cardOpensAt; `S04.27`), or in a classic league his line now (`S22.22`), which a pick doesn't keep; `player` is null for one the football data no
 *  longer holds (#323). */
const boardPick = v.object({
  pick: v.number(),
  teamId: v.id("teams"),
  auto: v.boolean(),
  missed: v.optional(v.literal(true)),
  player: v.union(v.object({ code: v.number(), name: v.string(), wholeName: v.optional(v.literal(true)), clubShortName: v.string(), position: v.union(leaguePosition, v.null()) }), v.null()),
});
export type BoardPick = Infer<typeof boardPick>;

const draftBoard = v.object({
  picks: v.array(boardPick),
  /** The caller's team, null for a commissioner who runs none. */
  yourTeamId: v.union(v.id("teams"), v.null()),
  /** The draft's pick time, in seconds: its own once it has started, else the league's latest. */
  pickSeconds: v.number(),
  /** The caller's own team's auto-pick (#1100): whether it is on it, its timeouts so far, and how
   *  many put it on auto-pick (null: never, or a league with no rules), and `fullClock` while on it
   *  with its full clock still to run before its picks are made at once (S04.45); null for a caller
   *  who runs no team. */
  yourAutoPick: v.union(
    v.object({ on: v.boolean(), timeouts: v.number(), limit: v.union(v.number(), v.null()), fullClock: v.optional(v.literal(true)) }),
    v.null(),
  ),
  /** Each pick traded before the draft (#1096): `teamId`'s pick in `round`, which `ownerId` holds
   *  and makes now, so the board shows it under its owner, marked "via" `teamId` (spec/04, The
   *  picks). Empty until a pick is traded. */
  tradedPicks: v.array(tradedPick),
  /** The most players of one club a squad may hold under the rules the draft picks by: those it
   *  started under, or before it starts the league's latest, which it would start under; null for
   *  no limit. The selected player's panel counts the reader's squad against it. It is here, not in
   *  draftPlayers.ts `figures`, as this already reads the draft's row, which every pick writes
   *  (#1537). */
  maxPerClub: v.union(v.number(), v.null()),
  /** When the last pick was made, for a slow draft's "Last pick" line; null before the first. */
  lastPickAt: v.union(v.number(), v.null()),
  /** While the draft is live, each area the caller's own team is still short of its minimum in,
   *  back to front, and by how many (S04.48): under the squad rules the draft started under, each
   *  pick at the positions he had when drafted (S04.27), one who plays two areas in whichever
   *  helps. Empty once every minimum is met, before the start, once it is over, for a caller who
   *  runs no team and in a league with no minimums. */
  stillNeed: v.array(v.object({ area: areaShape, count: v.number() })),
  /** Each position the caller's own team lacks to field eleven, back to front, and how many, in the
   *  formation it is nearest to filling, the league's first on a tie (S04.76), from the first round
   *  (S04.82). Empty once it can field eleven, before the start, once it is over, for a caller who
   *  runs no team and in a classic league. */
  stillNeedForEleven: v.array(v.object({ position: slotPosition, count: v.number() })),
  /** What `stillNeed` still needs once `stillNeedForEleven` is filled, each place the eleven lacks
   *  taken by a man of its position, so none is counted twice (S04.82); `stillNeed` itself with
   *  nothing short for eleven. */
  stillNeedBeyondEleven: v.array(v.object({ area: areaShape, count: v.number() })),
});
export type DraftBoard = Infer<typeof draftBoard>;

/** The board as everyone in the league reads it: every pick made, first first, the caller's team,
 *  the draft's pick time and timeout limit, the league's latest (#1439), the picks traded, the
 *  club maximum and when the last pick was made.
 *  It takes no minute, so the draft room doesn't blank as the minute turns (#1531). */
export const ofLeague = query({
  args: { leagueId: v.id("leagues") },
  returns: draftBoard,
  handler: async (ctx, { leagueId }) => {
    const { team } = await memberOf(ctx, leagueId);
    const rows = await ctx.db
      .query("draftPicks")
      .withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId))
      .collect();
    const clubs = clubsByCode(ctx);
    const lineOf = await cardLinesIn(ctx, leagueId);
    const picks = await Promise.all(
      rows.map(async ({ pick, teamId, playerCode, auto, timeout, positions }) => {
        const made = { pick, teamId, auto: auto === true, ...(timeout !== undefined && { missed: true as const }) };
        const player = await playerByCode(ctx, playerCode);
        if (player === null) return { ...made, player: null };
        const club = await clubs(player.clubCode);
        return { ...made, player: { code: player.code, name: player.name, ...wholeNameOf(player), clubShortName: club.shortName, position: cardOpensAt(leaguePositions(positions, await lineOf(playerCode))) } };
      }),
    );
    // The draft's rules, the league's latest (#1439), and its own pick time once it has one.
    const latest = await latestRules(ctx, leagueId);
    const draftRules = draftRulesOf(latest);
    const draft = await draftOf(ctx, leagueId);
    const started = draft?.started;
    const squad = started === undefined ? latest.squad : started.squad;
    let yourAutoPick: DraftBoard["yourAutoPick"] = null;
    if (team) {
      const timeouts = draft?.timeouts;
      yourAutoPick = {
        on: isOnAutoPick(timeouts, team._id),
        timeouts: timeoutCountOf(timeouts, team._id),
        limit: draftRules.timeoutsBeforeAutoPick,
        ...(fullClockToRun(timeouts, team._id) && { fullClock: true as const }),
      };
    }
    // What he still needs, from his picks' own saved positions: a drafted man always has one
    // (S04.34), so today's positions aren't read, as every pick reruns this for everyone.
    // None before the start or once every pick is made.
    const live = started !== undefined && draft !== null && turnAfter(draft, rows.length) !== null;
    const under = live && team ? draftsUnder(latest, started) : null;
    const yours = rows.filter(({ teamId }) => teamId === team?._id);
    const minimums = under?.squad.minimumByArea ?? null;
    const yourAreas = yours.map(({ positions }) => minimumAreas(positions, null));
    const shortOf = (playersAreas: readonly (readonly Area[])[]) =>
      minimums === null ? [] : areasShort(playersAreas, minimums).map(({ area, players, minimum }) => ({ area, count: minimum - players }));
    const stillNeed = shortOf(yourAreas);
    // What it lacks for eleven, from the first round (S04.76, S04.82), then the minimums left once
    // a man of each missing position is in.
    const stillNeedForEleven = under === null ? [] : positionsShort(yours, under.formations);
    const elevenAreas = stillNeedForEleven.flatMap(({ position, count }) => Array.from({ length: count }, () => minimumAreas([position], null)));
    const stillNeedBeyondEleven = elevenAreas.length === 0 ? stillNeed : shortOf([...yourAreas, ...elevenAreas]);
    return {
      picks,
      yourTeamId: team?._id ?? null,
      pickSeconds: pickSecondsOf(draft, draftRules),
      yourAutoPick,
      tradedPicks: draft?.tradedPicks ?? [],
      maxPerClub: squad?.maxPerClub ?? null,
      lastPickAt: rows.at(-1)?.at ?? null,
      stillNeed,
      stillNeedForEleven,
      stillNeedBeyondEleven,
    };
  },
});

/** Whether the draft room is in the league's menu: until the draft is over, its last pick made. */
export const inMenu = query({
  args: { leagueId: v.id("leagues") },
  returns: v.boolean(),
  handler: async (ctx, { leagueId }) => {
    await memberOf(ctx, leagueId);
    return !(await draftIsOver(ctx, leagueId));
  },
});

/** Whether the caller's own team's pick is on the clock now, the seconds before its clock starts
 *  included, for the top bar's "Make your pick" (S12.67). No while the draft is paused, when
 *  auto-pick picks for him as his clock starts, before the start, once it is over, and for anyone
 *  who runs no team there: never a refusal, as every page asks it. It takes no minute and reads no
 *  board. */
export const yourPickNow = query({
  args: { leagueId: v.id("leagues") },
  returns: v.boolean(),
  handler: async (ctx, { leagueId }) => {
    const own = await ownTeamOrNone(ctx, leagueId);
    if (own === null) return false;
    const draft = await draftOf(ctx, leagueId);
    if (draft === null) return false;
    const turn = await turnNow(ctx, draft);
    if (turn?.team !== own.team._id) return false;
    const clock = liveClockOf(draft);
    return clock.paused === undefined && !picksAtClockStart(draft, clock, own.team);
  },
});
