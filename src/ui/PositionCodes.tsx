import { type LeaguePosition, shownPosition } from "../../convex/positions/positionTables";
import { LEAGUE_POSITION_NAMES, listSeparator } from "../shared/words";
import { chipColoursOf } from "./PositionChip";

// A player's positions in a line of words: short codes, each named in full on hover.

/** A position's code in its area's colour (spec/12 S12.29, S12.30): the colour itself where it
 *  reads on the panel, else its chip's fill under the chip's ink; its name on hover. */
function PositionCode({ position }: { position: LeaguePosition }) {
  const { fill, ink, text } = chipColoursOf(position);
  const colours = text ?? `px-1 ${fill} ${ink}`;
  return (
    <abbr title={LEAGUE_POSITION_NAMES[position]} className={`no-underline ${colours}`}>
      {shownPosition(position)}
    </abbr>
  );
}

/** His positions in a line: "DM, CM". */
export function PositionCodes({ positions }: { positions: readonly LeaguePosition[] }) {
  return positions.map((position, index) => (
    <span key={position}>
      {index > 0 && listSeparator}
      <PositionCode position={position} />
    </span>
  ));
}
