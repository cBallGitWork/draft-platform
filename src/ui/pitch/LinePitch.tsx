import type { CSSProperties, ReactNode } from "react";
import { AREAS } from "../../../convex/lineup/pitch";
import type { LeaguePosition } from "../../../convex/positions/positionTables";
import { LINE_NAMES, type Line } from "../../../convex/shared/lineNames";
import { chipFillOf } from "../PositionChip";
import { PitchLines } from "./PitchLines";
import { rowLayoutOf } from "./rowLayout";

/** Top to bottom as the pitch is drawn: forwards first. */
const LINES_DRAWN = LINE_NAMES.toReversed();
/** Five equal rows, one to a position, whoever stands in them. */
const FIVE_ROWS = rowLayoutOf(AREAS.filter((area) => area !== "defensiveMidfield").map((area) => ({ area })));

/** A place in a row: an equal share of it, the man in the middle. */
export const LINE_PLACE = "flex min-w-0 grow basis-0 justify-center p-0.5";

/** A classic league's pitch (the approved classic Tactics picture; spec/22): five equal rows, each
 *  position's men (`row`) spread evenly along it, whatever cell the lineup holds them in. */
export function LinePitch({ label, className, style, row }: { label: string; className: string; style?: CSSProperties; row: (line: Line) => ReactNode }) {
  return (
    <div role="group" aria-label={label} style={style} className={`relative grid grid-rows-5 ${className}`}>
      <PitchLines rows={FIVE_ROWS} />
      {LINES_DRAWN.map((line) => (
        <div key={line} className="relative flex min-h-0 items-center">
          {row(line)}
        </div>
      ))}
    </div>
  );
}

/** The same row as a list, for a pitch that only shows its men; nothing where none stands. */
export const LineList = ({ children }: { children: ReactNode[] }) => (children.length === 0 ? null : <ul className="contents">{children}</ul>);

/** The rule under a man's name in his position's colour, in place of a role, edged
 *  dark so a midfielder's green stands off the grass; grey with no position. */
export const LineRule = ({ line }: { line: LeaguePosition | null }) => <span aria-hidden="true" className={`h-1.5 border-y border-ground ${line === null ? "bg-muted" : chipFillOf(line)}`} />;
