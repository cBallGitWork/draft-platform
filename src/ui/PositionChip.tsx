import { Fragment } from "react";
import { type LeaguePosition, shownPosition } from "../../convex/positions/positionTables";
import type { Line } from "../../convex/shared/lineNames";
import { LEAGUE_POSITION_NAMES, LINE_WORDS, noPositionWords } from "../shared/words";

// A position's code on a square solid chip in its area's colour (plate.md, Marks: position chips):
// the Tactics tab's Selection table, its panels and the formation window. Whole class strings, so
// Tailwind finds them. A slot's chip is the position it stands for; a sweeper is a centre-back's
// role, with no label of its own (spec/05 The pitch).

/** The colours of a mark that a position is at stake, or he is out of it: the event colour, solid (plate.md, Marks). */
export const MARK_COLOURS = "bg-event text-ground";

/** Each area's chip: its fill, and the ink that reads on it; `text` is the area's colour as words on
 *  a panel where it reads at 4.5:1 there (goalkeeper 11.2, midfield 5.2, attacking midfield 7.6:1),
 *  null where it wouldn't (defence 3.5, defensive midfield 2.7, attack 3.6:1). */
type AreaColours = { fill: string; ink: string; text: string | null };
const GOALKEEPER: AreaColours = { fill: "bg-area-goalkeeper", ink: "text-ground", text: "text-area-goalkeeper" };
const DEFENCE: AreaColours = { fill: "bg-area-defence", ink: "text-fact", text: null };
const DEFENSIVE_MIDFIELD: AreaColours = { fill: "bg-area-defensive-midfield", ink: "text-fact", text: null };
const MIDFIELD: AreaColours = { fill: "bg-area-midfield", ink: "text-ground", text: "text-area-midfield" };
const ATTACKING_MIDFIELD: AreaColours = { fill: "bg-area-attacking-midfield", ink: "text-ground", text: "text-area-attacking-midfield" };
const ATTACK: AreaColours = { fill: "bg-area-attack", ink: "text-fact", text: null };

/** Each position's, and each classic line's (spec/22 S22.3; the approved classic Tactics picture): GK
 *  and CM are one of each, in one colour. */
const CHIP_COLOURS: Record<LeaguePosition, AreaColours> = {
  GK: GOALKEEPER,
  DEF: DEFENCE,
  CB: DEFENCE,
  FB: DEFENCE,
  WB: DEFENCE,
  CDM: DEFENSIVE_MIDFIELD,
  CM: MIDFIELD,
  WM: MIDFIELD,
  CAM: ATTACKING_MIDFIELD,
  W: ATTACKING_MIDFIELD,
  SS: ATTACKING_MIDFIELD,
  ST: ATTACK,
  AM: ATTACKING_MIDFIELD,
  FWD: ATTACK,
};

/** A chip's fill alone, for a mark in its colour with no code on it (a formation's thumbnail, the
 *  rule under a man's name on a classic pitch). */
export const chipFillOf = (label: LeaguePosition) => CHIP_COLOURS[label].fill;

/** A chip's fill and ink, for a strip in its area's colour with words on it (a matchup tile's). */
export const chipColoursOf = (label: LeaguePosition) => CHIP_COLOURS[label];

/** A chip greyed out with its row, such as a player a draft pick can't take (the approved draft
 *  room picture). */
const DIMMED = "opacity-50";

/** One position's chip, named in full on hover and for screen readers; `dimmed` greys it out with
 *  its row, and `name` is its name where the league has another for it (a classic league's CM). */
export function PositionChip({ label, name = LEAGUE_POSITION_NAMES[label], dimmed = false }: { label: LeaguePosition; name?: string; dimmed?: boolean }) {
  const { fill, ink } = CHIP_COLOURS[label];
  return (
    <abbr title={name} className={`inline-block min-w-chip px-1 text-center font-bold no-underline ${fill} ${ink}${dimmed ? ` ${DIMMED}` : ""}`}>
      {shownPosition(label)}
    </abbr>
  );
}

/** A classic league's chip for a player's position, or an empty outlined one, the same size, for a
 *  player with none yet (S22.21). */
export function LineChip({ line, dimmed }: { line: Line | null; dimmed?: boolean }) {
  if (line === null) {
    return (
      <abbr title={noPositionWords} className="inline-block min-w-chip px-1 no-underline outline-1 -outline-offset-1 outline-soft">
        &nbsp;
      </abbr>
    );
  }
  return <PositionChip label={line} name={LINE_WORDS[line]} dimmed={dimmed} />;
}

/** A chip for each position a player holds, in his order; the caller lays them out. */
export function PositionChips({ positions }: { positions: readonly LeaguePosition[] }) {
  return positions.map((position) => <PositionChip key={position} label={position} />);
}

/** The same side by side in a table's cell or a panel's line, a sliver between them as the approved
 *  Squad picture draws them, and a space for whatever reads the words. */
export function PositionChipRow({ positions }: { positions: readonly LeaguePosition[] }) {
  return (
    <span className="flex gap-0.5">
      {positions.map((position, index) => (
        <Fragment key={position}>
          {index > 0 && " "}
          <PositionChip label={position} />
        </Fragment>
      ))}
    </span>
  );
}
