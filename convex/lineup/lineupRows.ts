import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { stillKept } from "./lineup";
import { heldCell, sameCell, type Cell } from "./pitch";
import { inLawfulShape, type Preset } from "./presets";

// A team's lineup rows (schema/lineup.ts), read and written: one row a gameweek at most, and the
// lineup in a gameweek is the newest row from it or before (lineups.ts).

/** The row in force in the gameweek: the latest from it or before. One row a gameweek at most
 *  (`writeRowFor` replaces a second), so the index's last match is it. */
export function rowInForce(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number) {
  return ctx.db
    .query("lineups")
    .withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) =>
      q.eq("leagueId", leagueId).eq("teamId", teamId).lte("fromGameweek", gameweek),
    )
    .order("desc")
    .first();
}

/** Every field of a lineup row its writer sets, each one named, so a writer says whether it
 *  keeps, sets or clears each: `undefined` clears it, since a patch removes the field. */
export type RowFields = Pick<Doc<"lineups">, "starters" | "bench"> & {
  [Field in "classic" | "instructions" | "keptOutOfPosition" | "firstLineup" | "managersEleven" | "savedGaps" | "subsShape" | "asLeft"]: Doc<"lineups">[Field] | undefined;
};

/** Of the row's saved gaps (schema/lineup.ts `savedGaps`), those `starters` still name in their
 *  slot: a writer that changes who starts keeps these. Undefined for none. */
export function savedGapsIn({ savedGaps }: Pick<Doc<"lineups">, "savedGaps">, starters: readonly { playerCode: number }[]): number[] | undefined {
  const kept = (savedGaps ?? []).filter((playerCode) => starters.some((starter) => starter.playerCode === playerCode));
  return kept.length > 0 ? kept : undefined;
}

/** Who started when the manager last set the row's lineup (schema/lineup.ts `managersEleven`): a
 *  slot he saved empty (`savedGaps`) names nobody of his eleven (#4298). */
export const managersElevenOf = ({ managersEleven, starters, savedGaps }: Pick<Doc<"lineups">, "managersEleven" | "starters" | "savedGaps">): number[] =>
  managersEleven ?? starters.map(({ playerCode }) => playerCode).filter((playerCode) => savedGaps?.includes(playerCode) !== true);

/** The row's lineup as its manager left it (schema/lineup.ts `asLeft`), under whatever the auto team
 *  has changed since: the row itself while it has changed nothing. */
export const asManagerLeftIt = (row: Doc<"lineups">): Doc<"lineups"> =>
  row.asLeft === undefined ? row : { ...row, classic: undefined, savedGaps: undefined, ...row.asLeft };

/** The shapes a save may stand in though no preset has them: the row's own, and the one a man
 *  coming on left it in before its manager saved over it (schema/lineup.ts `subsShape`; spec/05
 *  `S05.76`, #4296), so Undo can go back to it. */
export const heldShapesOf = (existing: Doc<"lineups"> | null): (readonly Cell[])[] =>
  [existing?.starters.map(heldCell) ?? [], ...(existing?.subsShape === undefined ? [] : [existing.subsShape])];

/** The row's `subsShape` once a save replaces `existing`: its own shape if none of `presets`, the
 *  league's in force, has it, else the one it carried. */
export function subsShapeAfter(existing: Doc<"lineups"> | null, presets: readonly Preset[]): Cell[] | undefined {
  if (existing === null) return undefined;
  const cells = existing.starters.map(heldCell);
  return inLawfulShape(cells, presets, []) ? existing.subsShape : cells;
}

/** Between a tab's own mark and the rest of a row's `edit`. */
const EDIT_JOIN = ":";

/** Whether the row's `edit` mark is from a save by the Tactics tab `tab` (spec/05 `S05.55`). */
export const isOwnEdit = (edit: string | undefined, tab: string) => tab !== "" && edit !== undefined && edit.startsWith(`${tab}${EDIT_JOIN}`);

/** Whether the row's `edit` mark is from a save by any Tactics tab, not one the site made itself (a
 *  signing, a trade, a draft pick, Away mode), whose mark has no tab's (#4170). */
export const isTabsEdit = (edit: string | undefined) => edit !== undefined && !edit.startsWith(EDIT_JOIN);

/** A Tactics tab's save, as it says what it was made from (spec/05 `S05.55`; #2350): the tab's own
 *  mark, and the row's `edit` mark it last loaded, absent for none. */
export const basedOnShape = v.object({ tab: v.string(), seen: v.optional(v.string()) });
export type BasedOn = Infer<typeof basedOnShape>;

/** Whether a save made from `basedOn` would replace another tab's moves: the row in force was
 *  written since the tab loaded it, by anything but the tab's own saves. */
export const changedSince = (inForce: Doc<"lineups"> | null, { tab, seen }: BasedOn) =>
  inForce?.edit !== seen && !isOwnEdit(inForce?.edit, tab);

/** The one writer of a team's lineup row from `fromGameweek` (#1759): it replaces the row from
 *  that gameweek if `inForce`, the row in force in it, is one, and adds a row otherwise. `fields`
 *  is handed the row it replaces, or null, so a writer can keep what it keeps. Each write marks the
 *  row anew (`edit`), after `tab`, the saving Tactics tab's mark, when a manager's save makes it. */
export async function writeRowFor(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  fromGameweek: number,
  inForce: Doc<"lineups"> | null,
  fields: (replacing: Doc<"lineups"> | null) => RowFields,
  tab = "",
): Promise<void> {
  // Convex seeds Math.random in each mutation, so the mark is new each write.
  const edit = `${tab}${EDIT_JOIN}${Math.random().toString(36).slice(2)}`;
  if (inForce?.fromGameweek === fromGameweek) await ctx.db.patch("lineups", inForce._id, { ...fields(inForce), edit });
  else await ctx.db.insert("lineups", { leagueId, teamId, fromGameweek, ...fields(null), edit });
}

/** Whether two lineups start the same men in the same slots, with the same bench. */
const sameEleven = (one: Pick<Doc<"lineups">, "starters" | "bench">, other: Pick<Doc<"lineups">, "starters" | "bench">): boolean =>
  one.starters.length === other.starters.length &&
  one.starters.every((starter) => other.starters.some((each) => each.playerCode === starter.playerCode && sameCell(each, starter))) &&
  one.bench.join() === other.bench.join();

/** The auto team's lineup for a gameweek begun (autoTeam.ts; spec/09): a saved row from it, which
 *  rolls over as the manager's would, replacing one from that gameweek if there is one. A gap its
 *  manager saved stays one while the lineup still leaves it (#4203). The lineup as he left it is
 *  held beside it, until the auto team is back to it (`S09.16`). */
export async function storeAutoTeamLineup(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  fromGameweek: number,
  lineup: Pick<Doc<"lineups">, "starters" | "bench">,
): Promise<void> {
  const existing = await rowInForce(ctx, leagueId, teamId, fromGameweek);
  const managersEleven = existing === null ? undefined : managersElevenOf(existing);
  const left = existing === null ? null : asManagerLeftIt(existing);
  const savedGaps = left === null ? undefined : savedGapsIn(left, lineup.starters);
  const isAsLeft = left !== null && sameEleven(left, lineup);
  const classic = isAsLeft ? left.classic : undefined;
  const asLeft = left === null || isAsLeft ? undefined : { starters: left.starters, bench: left.bench, ...(left.classic !== undefined && { classic: left.classic }), ...(left.savedGaps !== undefined && { savedGaps: left.savedGaps }) };
  await writeRowFor(ctx, leagueId, teamId, fromGameweek, existing, (replacing) => {
    if (replacing !== null) return { ...lineup, classic, instructions: replacing.instructions, keptOutOfPosition: replacing.keptOutOfPosition, firstLineup: undefined, managersEleven, savedGaps, subsShape: replacing.subsShape, asLeft };
    // A new row carries the team's instructions on: the auto team only ever touches the lineup
    // (spec/09). Who the row in force kept out of position stays kept while he stands where he
    // was: his one gameweek's grace is used (`S06.7`; #1789).
    const kept = existing === null ? [] : stillKept(existing, lineup.starters);
    return { ...lineup, classic, instructions: existing?.instructions, keptOutOfPosition: kept.length > 0 ? kept : undefined, firstLineup: undefined, managersEleven, savedGaps, subsShape: existing?.subsShape, asLeft };
  });
}
