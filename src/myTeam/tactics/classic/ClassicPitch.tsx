import { AREAS } from "../../../../convex/lineup/pitch";
import { LINE_NAMES } from "../../../../convex/shared/lineNames";
import { PitchLines } from "../../../ui/pitch/PitchLines";
import { plateNamesOf } from "../../../ui/pitch/plateNames";
import { rowLayoutOf } from "../../../ui/pitch/rowLayout";
import { lineFillOf } from "../../../ui/PositionChip";
import type { EditedLineup, SquadMember } from "../lineupEdits";
import { dropTarget, type Moving } from "../pitch/moving";
import { LIT_EDGE, PlayerBlock } from "../pitch/PlayerBlock";
import { pitchLabel } from "../words";
import { classicOrder, linesIn, rowOf, swapOf } from "./classicMoves";
import { bringOnLabel, cantSwapLabel, classicOnPitchLabel } from "./words";

/** Top to bottom as the pitch is drawn: forwards first. */
const LINES_DRAWN = LINE_NAMES.toReversed();
/** Five equal rows, one to a position, whoever stands in them. */
const FIVE_ROWS = rowLayoutOf(AREAS.filter((area) => area !== "defensiveMidfield").map((area) => ({ area })));

/** A place in a row: an equal share of it, the man in the middle. */
const PLACE = "flex min-w-0 grow basis-0 justify-center p-0.5";
/** A man's width, however few share his row. */
const MAN = "w-full max-w-20 min-w-0";

/** A classic league's pitch (the approved classic Tactics picture; spec/22): five equal rows, each
 *  position's men spread evenly along it, whatever cell the lineup holds them in, over their
 *  position's colour in place of a role. `onBringOn` takes the player in hand into an empty place,
 *  null where there is none he can take. */
export function ClassicPitch({ draft, squad, moving, onBringOn }: { draft: EditedLineup; squad: ReadonlyMap<number, SquadMember>; moving: Moving; onBringOn: (() => void) | null }) {
  const lineOf = linesIn(squad);
  const order = classicOrder(draft, lineOf);
  const plates = plateNamesOf(order.map(({ playerCode }) => squad.get(playerCode)!.name));
  const plateNames = new Map(order.map(({ playerCode }, index) => [playerCode, plates[index]!]));
  const { picked, reach } = moving;
  return (
    <div role="group" aria-label={pitchLabel} className="pitch relative mx-auto grid grid-rows-5">
      <PitchLines rows={FIVE_ROWS} />
      {LINES_DRAWN.map((line) => (
        <div key={line} className="relative flex min-h-0 items-center">
          {order
            .filter((starter) => rowOf(starter, lineOf) === line)
            .map(({ playerCode }) => {
              const player = squad.get(playerCode)!;
              const plateName = plateNames.get(playerCode)!;
              const position = lineOf(playerCode);
              const lit = reach?.players.includes(playerCode) ?? false;
              // One a limit keeps the player in hand from: a tap says which, and leaves him in hand.
              const refused = !lit && picked !== null && swapOf(draft, picked.playerCode, playerCode) !== null;
              const shown = [player.number, plateName, plateName === player.name ? null : player.name].filter((bit) => bit !== null).join(" ");
              return (
                <div key={playerCode} {...dropTarget(picked !== null && picked.playerCode !== playerCode, () => moving.onDrop({ playerCode }))} className={PLACE}>
                  <div className={MAN}>
                    <PlayerBlock
                      player={player}
                      plateName={plateName}
                      goalkeeper={position === "GK"}
                      shown={shown}
                      label={refused ? cantSwapLabel(shown, picked.name) : classicOnPitchLabel(shown, position)}
                      lit={lit}
                      moving={moving}
                      onTap={refused ? () => moving.onSwap(playerCode) : undefined}
                    >
                      <span aria-hidden="true" className={`h-1 ${position === null ? "bg-muted" : lineFillOf(position)}`} />
                    </PlayerBlock>
                  </div>
                </div>
              );
            })}
          {picked !== null && onBringOn !== null && picked.line === line && (
            <div {...dropTarget(true, onBringOn)} className={PLACE}>
              <button type="button" aria-label={bringOnLabel(picked.name)} onClick={onBringOn} className={`min-h-tap ${MAN} ${LIT_EDGE}`} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
