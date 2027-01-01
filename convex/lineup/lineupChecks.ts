import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { refuse } from "../shared/leagueAccess";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { squadCodes } from "../squads/squadPlace";
import { lostPlayerName, playerNameOf } from "../football/clubs/players";
import { line } from "../schema";
import { namedCodes, withUnmovedSetAside, type LineupMode, type PlayerPositions } from "./lineup";
import { emptySlotsNamed, saveProblems } from "./emptySlots";
import { withMovedLinesSetAside } from "./standing";
import { lineupPlayersIn } from "../shared/lineupPlayers";
import { gameModeOf } from "../rules/gameMode";
import { starsLookupIn } from "../stars/playerStars";
import { heldCell, type Cell } from "./pitch";
import { onCutRole, withCutRolesDropped } from "../shared/bestRole";
import { inClassicFormationShape } from "./classicFormations";
import { classicFormationsOf, instructionsOf } from "../rules/firstRules";
import { lineupRefusals, problemWords } from "./lineupWords";
import { pairRefusal } from "./instructions";
import { instructionPairShape } from "./instructionsShape";
import { pairRefusalWords } from "./instructionsWords";

// The checks a lineup's save (lineups.ts `save`) makes of the lineup a browser sends, each
// refusing with its reasons, and its starters as saved once their roles are fixed.

/** A lineup as a manager's browser sends it: lineup.ts's Lineup, its cells still unchecked. */
export const sentLineup = v.object({
  /** A starter's `line` is the one the lineup loaded holds, sent back unread: the saved row's are
   *  the server's own (standing.ts `linesAsLeft`). */
  starters: v.array(v.object({ playerCode: v.number(), area: v.string(), lane: v.string(), role: v.optional(v.string()), line: v.optional(line) })),
  bench: v.array(v.number()),
  /** The slots of its shape it leaves empty, as the Tactics tab shows them: kept while nobody fits
   *  them, with any the tab doesn't know of (emptySlots.ts `gapsSaved`; `S05.94`). */
  empty: v.optional(v.array(v.object({ area: v.string(), lane: v.string() }))),
  /** The classic formation picked, by name, if its shape is the one the starters stand in (#991):
   *  `classic`, as rows are saved with it (schema/lineup.ts). */
  classic: v.optional(v.string()),
  /** Its two team instructions (#990); absent from a browser that sends none: the formation's
   *  defaults. */
  instructions: v.optional(instructionPairShape),
});

type SentLineup = Infer<typeof sentLineup>;
type NameOf = (playerCode: number) => string;

/** Players' names by code, for the refusals. */
async function namesOf(ctx: QueryCtx, playerCodes: Iterable<number>): Promise<Map<number, string>> {
  const names = new Map<number, string>();
  for (const playerCode of playerCodes) {
    names.set(playerCode, await playerNameOf(ctx, playerCode));
  }
  return names;
}

/** Refused if the lineup names a player outside the squad, or leaves a squad player out. Returns
 *  each player's name, for the refusals after it. */
export async function checkedSquad(ctx: QueryCtx, teamId: Id<"teams">, lineup: SentLineup): Promise<NameOf> {
  const squad = await squadCodes(ctx, teamId);
  const named = namedCodes(lineup);
  const names = await namesOf(ctx, new Set([...squad, ...named]));
  const nameOf = (playerCode: number) => names.get(playerCode) ?? lostPlayerName(playerCode);
  const outsiders = [...new Set(named.filter((playerCode) => !squad.includes(playerCode)))];
  if (outsiders.length > 0) refuse(lineupRefusals.notInSquad(outsiders.map(nameOf)));
  const leftOut = squad.filter((playerCode) => !named.includes(playerCode));
  if (leftOut.length > 0) refuse(lineupRefusals.leftOut(leftOut.map(nameOf)));
  return nameOf;
}

/** Refused, with every reason, if the lineup can't stand under the rules, short of a starter who
 *  lost a position and is left where he stood: he doesn't stop the rest saving (#1589), and is
 *  returned as kept. Returns the positions of everyone it names with them. */
export async function checkedPositions(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  lineup: SentLineup,
  rules: LeagueRules,
  existing: Doc<"lineups"> | null,
  fromGameweek: number,
  nameOf: NameOf,
): Promise<{ kept: number[]; positions: PlayerPositions; mode: LineupMode }> {
  // The lineup in force's starters too, whose lines say how far out it is now (`S22.6`).
  const codes = [...new Set([...namedCodes(lineup), ...(existing?.starters ?? []).map(({ playerCode }) => playerCode)])];
  const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, codes);
  // A slot nobody on the bench can fill stays empty and saves (spec/05 `S05.49`, `S05.94`; #4114).
  const unmoved = withUnmovedSetAside(saveProblems(lineup, positions, { ...rules, mode }, rules.presets, emptySlotsNamed(lineup.empty, existing?.starters)), lineup.starters, existing, fromGameweek);
  const { problems, kept } = withMovedLinesSetAside(unmoved.problems, lineup.starters, mode, existing, fromGameweek);
  if (problems.length > 0) refuse(problems.map((problem) => problemWords(problem, nameOf)).join(" "));
  return { kept: [...new Set([...unmoved.kept, ...kept])], positions, mode };
}

/** Refused if the instructions sent can't be picked in `shape`, the starters' cells and the empty
 *  slots the save keeps (`gapsSaved`, only in a lawful shape), as Tactics offers them (#4983). None
 *  sent is none picked: the row reads the formation's defaults (tactics.ts). */
export function checkInstructions(lineup: SentLineup, shape: readonly Cell[], rules: LeagueRules): void {
  if (lineup.instructions === undefined) return;
  const set = instructionsOf(rules);
  const refusal = pairRefusal(lineup.instructions, shape, set);
  if (refusal !== null) refuse(pairRefusalWords(refusal, set));
}

/** The starters as saved. lineupProblems refused any role another slot offers; a starter on a role
 *  removed from the set is saved on the role he'd get dropped into his slot on, his best-star one
 *  (spec/05 `S05.53`; #841, #2299). */
export async function withRolesFixed(ctx: QueryCtx, starters: SentLineup["starters"], positions: PlayerPositions, rules: LeagueRules) {
  const placed = starters.map(({ playerCode, role, ...cell }) => ({ playerCode, ...heldCell(cell), ...(role !== undefined && { role }) }));
  const onCut = placed.filter(onCutRole).map(({ playerCode }) => playerCode);
  return withCutRolesDropped(placed, positions, await starsLookupIn(ctx, onCut, gameModeOf(rules)));
}

/** Refused if the classic formation picked isn't the league's, or the starters don't stand in its
 *  cells: a classic formation's shape never changes (spec/05; #991). */
export function checkClassic(classic: string | undefined, starters: Awaited<ReturnType<typeof withRolesFixed>>, rules: LeagueRules): void {
  if (classic === undefined) return;
  const held = classicFormationsOf(rules).find(({ name }) => name === classic);
  if (held === undefined) refuse(lineupRefusals.noSuchClassicFormation(classic));
  if (!inClassicFormationShape(starters, held)) refuse(lineupRefusals.notInClassicFormationShape(classic));
}
