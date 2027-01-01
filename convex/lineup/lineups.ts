import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { stillToDraft } from "../draft/draftRow";
import { managerOf, refuse } from "../shared/leagueAccess";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { saveGameweekOf, type SaveGameweek } from "../gameweeks/saveGameweek";
import { passedDeadlineOf } from "../gameweeks/passedDeadlines";
import { GAMEWEEKS_MOST } from "../gameweeks/usedGameweeks";
import { squadAt, squadCodes, squadMovesSince, type MovesSinceOf, type SquadMovesSince } from "../squads/squadPlace";
import { placementShape } from "../schema";
import { namedCodes, reconciled } from "./lineup";
import { cellsOnPitch, gapsSaved } from "./emptySlots";
import { linesAsLeft, withLinesSet } from "./standing";
import { firstLineup, keptOnBenchOf, withDroppedRoles } from "./firstLineup";
import { lineupPlayersIn } from "../shared/lineupPlayers";
import { gameModeOf } from "../rules/gameMode";
import { starsLookupIn } from "../stars/playerStars";
import { heldCell, type Cell } from "./pitch";
import { inLawfulShape } from "./presets";
import { lineupRefusals } from "./lineupWords";
import { instructionPairShape } from "./instructionsShape";
import { checkClassic, checkedPositions, checkedSquad, checkInstructions, sentLineup, withRolesFixed } from "./lineupChecks";
import { basedOnShape, changedSince, heldShapesOf, isTabsEdit, rowInForce, subsShapeAfter, writeRowFor } from "./lineupRows";

// Each team's lineup, stored (spec/05, The pitch; #8). A save is a row from the next gameweek
// whose league deadline hasn't passed, and the lineup in a gameweek is the newest row from it or
// before: "a lineup rolls over to the next gameweek if the manager doesn't touch it", with no cron.
// It is read against the squad: as it is now for a gameweek not yet begun, and as it stood at the
// deadline for one begun, so a move after the lock never reaches a locked lineup (spec/05, The
// deadline: "it locks the whole lineup"; #415), by lineup.ts's `reconciled`, which the Tactics
// screen reads an edit by too. Whether a lineup may stand is lineup.ts's; the screen,
// auto-subs and scoring are not here.
//
// A team always has a lineup (spec/05, spec/07; #637): "you don't save to create, you save to
// edit". Until its manager saves one, its row is its first lineup (firstLineup.ts), marked so and
// picked again from the squad each time the squad changes, so a squad built one player at a time
// ends on the whole 4-4-2, or the first preset it fills. Once the manager saves, or the draft ends
// (`saveFirstLineup`; #1040), it is saved, and the squad changes it only as `reconciled` says.

/** A team's lineup in a gameweek: the newest row from that gameweek or before, as the squad has it
 *  (now, or at the deadline once the gameweek has begun). `leftSquad` names who dropped out of it
 *  for leaving the squad, `joinedBench` who joined the squad since and was put at the end of the
 *  bench, so a screen can say so, and `vacated` each starter who left in the slot he left empty,
 *  for auto-subs to fill. `fromGameweek` is null only for a team with no row in force: in a
 *  gameweek begun before #637 stored every team a lineup, or in a league with no rules to date a
 *  row by. It holds its squad on the bench, so such a gameweek stays as it was scored (#1040). */
export const heldLineupShape = v.object({
  fromGameweek: v.union(v.number(), v.null()),
  starters: v.array(placementShape),
  bench: v.array(v.number()),
  leftSquad: v.array(v.number()),
  joinedBench: v.array(v.number()),
  vacated: v.array(placementShape),
  /** The classic formation its manager picked, by name, until he picks another formation (#991). */
  classic: v.optional(v.string()),
  /** The row's team instructions as its manager picked them (#990); absent until he does. What
   *  stands in force is instructions.ts's `keptOrSwitched`, under the league's rules. */
  instructions: v.optional(instructionPairShape),
  /** Of `vacated`, those its manager saved the slot empty for, nobody left fitting it (#4203). */
  savedGaps: v.optional(v.array(v.number())),
});
export type HeldLineup = Infer<typeof heldLineupShape>;

/** A lineup no squad change has touched. */
const NO_CHANGES = { leftSquad: [], joinedBench: [], vacated: [] };

/** Each team's lineup in the gameweek, as `heldLineupShape` says: for its screen, auto-subs and
 *  scoring. Begun means its deadline is recorded (deadlineRecorder.ts), as it passes; until it is
 *  recorded, the squad now is read, and a move made in between leaves the lineup once it does.
 *  The league's moves since the deadline are read once for every team, from `movesSinceOf` where a
 *  caller reading many gameweeks shares one read (squadPlace.ts's `squadMovesFrom`; #1542).
 *  Positions aren't checked again: a starter who has lost one since stays in his cell (spec/06,
 *  When positions change). `rowRead` is what to read of each row: all of it, unless the auto team
 *  asks for the lineup as its manager left it (lineupRows.ts `asManagerLeftIt`). */
export async function lineupsInGameweek(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  teamIds: readonly Id<"teams">[],
  gameweek: number,
  movesSinceOf: MovesSinceOf = (at) => squadMovesSince(ctx, leagueId, at),
  rowRead: (row: Doc<"lineups">) => Doc<"lineups"> = (row) => row,
): Promise<Map<Id<"teams">, HeldLineup>> {
  const deadline = await passedDeadlineOf(ctx, leagueId, gameweek);
  let movesSince: Promise<SquadMovesSince> | undefined;
  const lineups = new Map<Id<"teams">, HeldLineup>();
  for (const teamId of teamIds) {
    const found = await rowInForce(ctx, leagueId, teamId, gameweek);
    const row = found === null ? null : rowRead(found);
    let squad: number[];
    if (deadline === null) squad = await squadCodes(ctx, teamId);
    else {
      movesSince ??= movesSinceOf(deadline);
      squad = await squadAt(ctx, teamId, await movesSince);
    }
    if (row === null) {
      lineups.set(teamId, { fromGameweek: null, starters: [], bench: squad, ...NO_CHANGES });
      continue;
    }
    const { lineup, ...changes } = reconciled(row, squad);
    const { classic, instructions, savedGaps } = row;
    const kept = { ...(classic !== undefined && { classic }), ...(instructions !== undefined && { instructions }), ...(savedGaps !== undefined && { savedGaps }) };
    lineups.set(teamId, { fromGameweek: row.fromGameweek, ...lineup, ...changes, ...kept });
  }
  return lineups;
}

/** One team's lineup in the gameweek, as `lineupsInGameweek` gives it. */
export async function lineupInGameweek(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number): Promise<HeldLineup> {
  return (await lineupsInGameweek(ctx, leagueId, [teamId], gameweek)).get(teamId)!;
}

/** The gameweek a save now goes to, with the league's rules in force in it. Refused once the
 *  season is over, and at no other time: a gameweek the league skips changes nothing (S13.16). */
async function openSaveGameweek(ctx: QueryCtx, leagueId: Id<"leagues">, now: number): Promise<{ fromGameweek: number; rules: LeagueRules }> {
  const next = await saveGameweekOf(ctx, leagueId, now);
  if (next.kind === "seasonOver") refuse(lineupRefusals.seasonOver);
  return { fromGameweek: next.gameweek, rules: next.season.inGameweek(next.gameweek) };
}

/** The caller saves their own team's lineup for the next gameweek not yet begun, and it rolls
 *  over from there; a second save before the same deadline replaces the first. Returns that
 *  gameweek. Refused, with every reason, if a player isn't in the squad, a squad player is left
 *  out, or the lineup can't stand under the league's rules in force in that gameweek, short of a
 *  starter who lost a position left where he stood, or made from a lineup another Tactics tab has
 *  saved over since (`basedOn`; spec/05 `S05.55`, #2350). Refused too while the league is still to
 *  draft (`S05.106`). */
export const save = mutation({
  args: { leagueId: v.id("leagues"), lineup: sentLineup, basedOn: v.optional(basedOnShape) },
  returns: v.number(),
  handler: async (ctx, { leagueId, lineup, basedOn }) => {
    const { team } = await managerOf(ctx, leagueId);
    if (await stillToDraft(ctx, leagueId)) refuse(lineupRefusals.stillToDraft);
    const { fromGameweek, rules } = await openSaveGameweek(ctx, leagueId, Date.now());
    const existing = await rowInForce(ctx, leagueId, team._id, fromGameweek);
    if (basedOn !== undefined && changedSince(existing, basedOn)) refuse(lineupRefusals[isTabsEdit(existing?.edit) ? "changedElsewhere" : "changedBySite"]);
    const nameOf = await checkedSquad(ctx, team._id, lineup);
    const { kept: keptOutOfPosition, positions, mode } = await checkedPositions(ctx, leagueId, lineup, rules, existing, fromGameweek, nameOf);
    // A classic league's lineup has no shape (spec/22); lineupProblems refused any cell off the pitch.
    const { classic } = gameModeOf(rules);
    const lawful = (cells: readonly Cell[]) => heldShapesOf(existing).some((held) => inLawfulShape(cells, rules.presets, held));
    const cells = lineup.starters.map(heldCell);
    if (!classic && !lawful(cells)) refuse(lineupRefusals.notAFormation);
    const empty = cellsOnPitch(lineup.empty ?? []) ?? refuse(lineupRefusals.notAFormation);
    // checkedSquad saw the lineup name the whole squad, so a starter of the row it doesn't is gone.
    const gaps = gapsSaved(cells, namedCodes(lineup), existing?.starters ?? [], empty, { presets: rules.presets, classic, lawful });
    checkInstructions(lineup, [...cells, ...gaps], rules);
    const starters = await withRolesFixed(ctx, lineup.starters, positions, rules);
    checkClassic(lineup.classic, starters, rules);
    // A starter kept on a line he has left stays set on it; the rest are set on their line today.
    const set = withLinesSet(linesAsLeft(starters, existing?.starters ?? [], (playerCode) => keptOutOfPosition.includes(playerCode)), mode);
    // The manager's own from here: no squad change picks it again.
    await writeRowFor(ctx, leagueId, team._id, fromGameweek, existing, () => ({
      starters: [...set, ...gaps],
      bench: lineup.bench,
      classic: lineup.classic,
      instructions: lineup.instructions,
      keptOutOfPosition: keptOutOfPosition.length > 0 ? keptOutOfPosition : undefined,
      firstLineup: undefined,
      managersEleven: undefined,
      savedGaps: gaps.length > 0 ? gaps.map(({ playerCode }) => playerCode) : undefined,
      subsShape: classic ? undefined : subsShapeAfter(existing, rules.presets),
      asLeft: undefined,
    }), basedOn?.tab);
    return fromGameweek;
  },
});

/** After a change to the team's squad: while its lineup is still its first, the first lineup is
 *  picked again from the squad as it is now, under the rules in force then, from the next gameweek
 *  not yet begun, so a gameweek begun keeps the one it locked. A player it benched for having no
 *  positions stays on the bench once he has some (firstLineup.ts `keptOnBenchOf`). A lineup the
 *  manager saved is left to `reconciled`. Nothing is written for a league with no rules, whose
 *  gameweeks can't be dated, or once the season is over. */
export async function pickFirstLineupAgain(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">): Promise<void> {
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  if (next.kind !== "open") return;
  const row = await rowInForce(ctx, leagueId, teamId, next.gameweek);
  if (row === null || row.firstLineup === true) await writeFirstLineup(ctx, leagueId, teamId, next, row);
}

/** The team's first lineup, picked from its squad now and written from the gameweek `next` opens:
 *  over `row`, the one in force, if it is still its first, keeping what that row keeps. Over one its
 *  manager saved, nothing of his is kept. */
async function writeFirstLineup(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  { season, gameweek: fromGameweek }: Extract<SaveGameweek, { kind: "open" }>,
  row: Doc<"lineups"> | null,
): Promise<void> {
  const held = row?.firstLineup === true ? row : null;
  const squad = await squadCodes(ctx, teamId);
  const rules = season.inGameweek(fromGameweek);
  const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, squad);
  const keptOnBench = held === null ? new Set<number>() : keptOnBenchOf(held, squad, positions);
  const starsOf = await starsLookupIn(ctx, squad, gameModeOf(rules));
  const first = withDroppedRoles(firstLineup(squad, positions, { ...rules, mode }, keptOnBench), starsOf, positions, held?.starters);
  const picked = { ...first, starters: withLinesSet(first.starters, mode) };
  // Replacing its own first row, it picks only the players: the rest of that row is left as it was.
  await writeRowFor(ctx, leagueId, teamId, fromGameweek, row, (replacing) =>
    replacing === null || held === null
      ? { ...picked, classic: undefined, instructions: undefined, keptOutOfPosition: undefined, firstLineup: true, managersEleven: undefined, savedGaps: undefined, subsShape: undefined, asLeft: undefined }
      : { ...picked, classic: replacing.classic, instructions: replacing.instructions, keptOutOfPosition: replacing.keptOutOfPosition, firstLineup: replacing.firstLineup, managersEleven: undefined, savedGaps: undefined, subsShape: replacing.subsShape, asLeft: undefined },
  );
}

/** When the draft ends (#1040): the team's first lineup, as its picks left it, becomes its saved
 *  lineup, so no later squad change, nor a change to how a first lineup is picked, picks it again.
 *  One its manager saved before the draft ended, as in a league whose squads were once filled by
 *  hand, makes way for a first lineup of the men he drafted, its formation and instructions with it
 *  (`S05.106`). Returns whether it held a first lineup to save. */
export async function saveFirstLineup(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">): Promise<boolean> {
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  const inForce = next.kind === "open" ? await rowInForce(ctx, leagueId, teamId, next.gameweek) : null;
  if (next.kind === "open" && inForce !== null && inForce.firstLineup !== true) await writeFirstLineup(ctx, leagueId, teamId, next, inForce);
  const rows = await ctx.db
    .query("lineups")
    .withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", teamId))
    // One row a gameweek at most (`save`).
    .take(GAMEWEEKS_MOST);
  const first = rows.filter((row) => row.firstLineup === true);
  for (const row of first) await ctx.db.patch("lineups", row._id, { firstLineup: undefined });
  return first.length > 0;
}
