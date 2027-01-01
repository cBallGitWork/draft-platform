import type { ReactNode } from "react";
import { cellKey, isOutOfPosition, positionOfSlot, sameCell } from "../../../../convex/lineup/pitch";
import type { BackLineScoring } from "../../../../convex/lineup/presets";
import { roleIn } from "../../../../convex/lineup/roles";
import { PositionChip } from "../../../ui/PositionChip";
import { standingIn, type EditedLineup, type ReshapeRules, type PresetShape as Shape, type RatingsOf } from "../lineupEdits";
import { reshaped } from "../reshape";
import { PitchLines } from "../../../ui/pitch/PitchLines";
import { cellGridOf, rowLayoutOf } from "../../../ui/pitch/rowLayout";
import { MARK_COLOURS } from "../positionMarks";
import { noRoleBonusWords } from "../words";
import { cellsDrawn } from "./FormationTile";
import {
  appliesHead,
  appliesWords,
  costsHead,
  costsWords,
  emptyInPreviewWords,
  gainsHead,
  losesHead,
  previewLabel,
  rolesChangedWords,
  shortInPreviewWords,
  unlocksHead,
} from "./words";

// The formation window's preview (the approved formation window): the picked formation on a pitch,
// each slot's chip over the role it would play once used, or "No role bonus" where its man would stand
// out of position (`S05.104`), and its lines in the picture's order:
// Applies, Gains, Loses, Unlocks, Costs. Gains and Loses name the roles it brings in and those the
// eleven have now that it leaves out, Unlocks the two team instructions the team would play on, and
// Costs what its back line scores in place of the site's values (spec/05 S05.19).

/** The roles `one` plays more of than `other`, by name, each with how many more: none for a man out of
 *  position, who takes none. */
function rolesBesides(one: EditedLineup, other: EditedLineup, { positionsOf }: ReshapeRules): ReadonlyMap<string, number> {
  const more = new Map<string, number>();
  const add = (lineup: EditedLineup, by: number) => {
    for (const starter of lineup.starters) {
      if (isOutOfPosition(positionsOf(starter.playerCode), starter)) continue;
      const { name } = roleIn(starter, starter.role);
      more.set(name, (more.get(name) ?? 0) + by);
    }
  };
  add(one, 1);
  add(other, -1);
  return new Map([...more].filter(([, count]) => count > 0));
}

/** The lineup reshaped to `shape`, as Use this would leave it (spec/05, The pitch): `after`, or the
 *  lineup reshaped to it as a plain formation. A saved plan or a classic formation says the
 *  formation it stands in under its name (`subtitle`) and what using it applies; a formation or
 *  classic formation, its description (`description`, spec/05 S05.61). */
export function FormationPreview({
  shape,
  draft,
  rules,
  ratingsOf,
  after = reshaped(draft, shape.cells, rules, ratingsOf),
  subtitle,
  description,
  applies = appliesWords(shape.name),
  instructions,
  backLine,
}: {
  shape: Shape;
  draft: EditedLineup;
  rules: ReshapeRules;
  ratingsOf: RatingsOf;
  after?: EditedLineup;
  subtitle?: string;
  description?: string;
  applies?: string;
  /** The names of the team instructions the team plays on once it is used. */
  instructions: readonly string[];
  /** What its keeper and defenders score in place of the site's values, null for none. */
  backLine: BackLineScoring | null;
}) {
  const rows = rowLayoutOf(shape.cells);
  // The slots nobody in the squad can fill once it is used (`S05.81`).
  const short = shape.cells.filter((cell) => standingIn(after, cell) === undefined).length;
  const lines: [string, ReactNode][] = [
    [appliesHead, applies],
    [gainsHead, rolesChangedWords(rolesBesides(after, draft, rules))],
    [losesHead, rolesChangedWords(rolesBesides(draft, after, rules))],
    [unlocksHead, instructions.map((name) => <p key={name}>{name}</p>)],
    [costsHead, costsWords(backLine)],
  ];
  return (
    <div className="flex flex-col">
      <h3 className="flex items-baseline gap-3 bg-plate px-3 py-1 shadow-bevel-plate">
        <span className="text-heading font-bold">{shape.name}</span>
        {subtitle !== undefined && <span>{subtitle}</span>}
      </h3>
      <div className="flex flex-wrap gap-3 p-3">
        <div role="img" aria-label={previewLabel(shape.name)} style={cellGridOf(rows)} className="relative grid h-96 w-72 shrink-0 border-2 border-pitch-line">
          <PitchLines rows={rows} />
          {cellsDrawn((cell) => {
            const inShape = shape.cells.some((each) => sameCell(each, cell));
            const standing = standingIn(after, cell);
            return (
              <span key={cellKey(cell)} className="relative flex min-w-0 flex-col items-stretch justify-center px-px text-center">
                {inShape && (
                  <>
                    <PositionChip label={positionOfSlot(cell)} />
                    {standing === undefined ? (
                      <span className="bg-name-plate text-small text-event">{emptyInPreviewWords}</span>
                    ) : isOutOfPosition(rules.positionsOf(standing.playerCode), cell) ? (
                      <span className={`text-small ${MARK_COLOURS}`}>{noRoleBonusWords}</span>
                    ) : (
                      <span className="bg-name-plate text-small">{roleIn(cell, standing.role).name}</span>
                    )}
                  </>
                )}
              </span>
            );
          })}
        </div>
        {/* Never narrower than its lines: where the pitch leaves too little room (the phone), they
            wrap under it rather than spill past the window (#3321). */}
        <dl className="grid min-w-min flex-1 grid-cols-facts content-start gap-x-3 gap-y-2">
          {short > 0 && <p className="col-span-full text-event">{shortInPreviewWords(short)}</p>}
          {description !== undefined && <p className="col-span-full text-lead">{description}</p>}
          {lines.map(([head, line]) => (
            <div key={head} className="contents">
              <dt className="text-muted">{head}</dt>
              <dd>{line}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
