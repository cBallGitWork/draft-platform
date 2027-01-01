import type { CSSProperties } from "react";
import { cellKey, GOALKEEPER_AREA, isOutOfPosition, LANES, sameCell, type Cell } from "../../../../convex/lineup/pitch";
import { chipColoursOf } from "../../../ui/PositionChip";
import { shownPosition } from "../../../../convex/positions/positionTables";
import { PitchLines } from "../../../ui/pitch/PitchLines";
import { RoleRuns } from "../../../ui/pitch/RoleRuns";
import { cellGridOf, EVEN_ROWS, ROWS_DRAWN, rowLayoutOf } from "../../../ui/pitch/rowLayout";
import { StarRating } from "../../../ui/StarRating";
import { menuGlyph } from "../../../shared/controls/words";
import { MARK_COLOURS } from "../positionMarks";
import { dropTarget, type Moving } from "./moving";
import { PlayerBlock } from "./PlayerBlock";
import { pitchChipOf, type PitchChip } from "./pitchChip";
import { plateNamesOf } from "../../../ui/pitch/plateNames";
import type { RoleRun } from "../../../../convex/scoring/scoringSet";
import { landingOf, positionsIn, standingIn, type EditedLineup, type Landing, type RatingsOf, type SquadMember } from "../lineupEdits";
import { emptySlotLabel, landingSubject, noRoleBonusWords, pitchLabel, playerOnPitchLabel } from "../words";

// The Tactics tab's pitch (#14; spec/05, The pitch): six areas by five lanes, attack at the top, CM
// style, the rows nobody stands in closed up (src/ui/pitch/rowLayout.ts). Presets only (Craig, 1 Nov 2026; #1022): a player is moved by picking him up (Move, in his
// panel) and then tapping a lit player to swap with, or by dragging him onto one; a drop anywhere
// else is refused, and the page says why.

/** The pitch's cells with every row an equal share of its length, as the formation window's
 *  thumbnails draw them; a pitch with players on it shares its length among the rows they stand in
 *  (src/ui/pitch/rowLayout.ts). Its shape is the CSS `pitch`'s. */
export const CELL_GRID: CSSProperties = cellGridOf(EVEN_ROWS);

/** The pitch's moves, and a starter's role, on the pitch or in his row, opening his role menu
 *  under it (spec/05 `S05.45`); `roleMenu` is the player whose menu is open, null for none. */
export type RoleMoving = Moving & { roleMenu: number | null; onRoleMenu(playerCode: number, role: HTMLElement): void };

/** `slots` are the cells of the preset last picked, if any: those still empty are marked, the
 *  shape's slots nobody fills (spec/05). `runs` are the roles' runs in the site's scoring set, and
 *  `runsShown` the desk's switch for them (spec/05 Runs).
 *  `ratingsOf` gives the stars a lit player shows for the swap (#11). */
export function Pitch({
  draft,
  squad,
  moving,
  slots,
  runs,
  runsShown,
  ratingsOf,
}: {
  draft: EditedLineup;
  squad: ReadonlyMap<number, SquadMember>;
  moving: RoleMoving;
  slots: readonly Cell[];
  runs: readonly RoleRun[];
  runsShown: boolean;
  ratingsOf: RatingsOf;
}) {
  const { picked, reach } = moving;
  const isSlot = (cell: Cell) => slots.some((slot) => sameCell(slot, cell));
  /** The swap a lit player shows; null on one who isn't lit. */
  const landingOn = (playerCode: number) =>
    picked === null || reach === null || !reach.players.includes(playerCode) ? null : landingOf(draft, picked.playerCode, playerCode, ratingsOf, positionsIn(squad));
  const rows = rowLayoutOf([...draft.starters, ...slots]);
  const starters = draft.starters.flatMap(({ playerCode }) => squad.get(playerCode) ?? []);
  const running = draft.starters.map((starter) => (isOutOfPosition(squad.get(starter.playerCode)?.positions ?? [], starter) ? { ...starter, role: null } : starter));
  const plates = plateNamesOf(starters);
  const plateNames = new Map(starters.map(({ playerCode }, index) => [playerCode, plates[index]!]));
  // A starter picked up has his name on his plate already; a bench player's stands on no other.
  const pickedPlate = picked === null ? null : (plateNames.get(picked.playerCode) ?? plateNamesOf([picked])[0]!);
  return (
    <div role="group" aria-label={pitchLabel} style={cellGridOf(rows)} className="pitch relative mx-auto grid">
      <PitchLines rows={rows} />
      <RoleRuns starters={running} runs={runs} rows={rows} tapped={picked?.playerCode ?? moving.selected} switchedOn={runsShown} />
      {ROWS_DRAWN.flatMap((area) =>
        LANES.map((lane) => {
          const cell = { area, lane };
          const standing = standingIn(draft, cell);
          const player = standing && squad.get(standing.playerCode);
          // A starter missing from his squad is a broken lineup: say so, never draw an empty cell.
          if (standing !== undefined && player === undefined) throw new Error(`Starter ${standing.playerCode} is not in the squad`);
          // Any cell takes the drop of the player picked up, so a refused one can say why (#1022);
          // his own cell is no move.
          const takesDrop = picked !== null && standing?.playerCode !== picked.playerCode;
          return (
            <div key={cellKey(cell)} {...dropTarget(takesDrop, () => moving.onDrop({ cell }))} className="relative flex min-h-0 min-w-0 items-center justify-center p-0.5">
              {standing !== undefined && player !== undefined ? (
                <StarterBlock
                  player={player}
                  plateName={plateNames.get(player.playerCode)!}
                  pickedPlate={pickedPlate}
                  cell={cell}
                  chip={pitchChipOf(cell, standing.role, player.positions)}
                  landing={landingOn(standing.playerCode)}
                  moving={moving}
                />
              ) : (
                isSlot(cell) && <div role="img" aria-label={emptySlotLabel(area, lane)} className="h-full w-full border border-dotted border-pitch-line" />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}

/** A starter on the pitch: ./PlayerBlock.tsx's block, its plate opening with his slot's position
 *  label ("ST Haaland": the position, never its side, so a sweeper or libero reads CB; Craig,
 *  4 Nov 2026), over his role in his area's colour. His positions are in his name for screen
 *  readers. Lit, in his role's place stand the picked-up player's stars for the role he'd land on
 *  there, over his name (spec/05, Moving players; Craig, 7 Nov 2026, #11). `landing` is null on a
 *  player who isn't lit. */
function StarterBlock({
  player,
  plateName,
  pickedPlate,
  cell,
  chip,
  landing,
  moving,
}: {
  player: SquadMember;
  plateName: string;
  /** The plate name of the player picked up, starter or bench; null with nobody picked up. */
  pickedPlate: string | null;
  cell: Cell;
  chip: PitchChip;
  landing: Landing | null;
  moving: RoleMoving;
}) {
  const { picked } = moving;
  const swapsWith = landing !== null && picked !== null;
  const slotLabel = shownPosition(chip.slotLabel);
  // The names it may shorten, the role's and his own, come after what shows (#2649).
  const visible = [player.number, slotLabel, plateName, ...(swapsWith ? [landing.role === null ? noRoleBonusWords : null, pickedPlate] : [chip.shortName])];
  const inFull = [!swapsWith && chip.roleName !== chip.shortName ? chip.roleName : null, plateName !== player.name ? player.name : null];
  const shown = [...visible, ...inFull].filter((bit) => bit !== null).join(" ");
  return (
    <PlayerBlock
      player={player}
      plateName={plateName}
      slotLabel={slotLabel}
      goalkeeper={cell.area === GOALKEEPER_AREA}
      shown={shown}
      label={playerOnPitchLabel(shown, player.positions, cell.area, cell.lane)}
      lit={swapsWith}
      moving={moving}
      onTap={(event) => {
        // His role's chip opens his role menu; the rest of him, his panel. A keyboard reaches the
        // menu by his Role ▾ in the Selection table, as a block holds one button.
        const role = event.target instanceof Element ? event.target.closest<HTMLElement>(`[${ROLE_CHIP_MARK}]`) : null;
        if (role !== null) moving.onRoleMenu(player.playerCode, role);
        else moving.onSelect(player.playerCode);
      }}
    >
      {swapsWith ? (
        <span className="flex min-h-7.5 flex-col items-center justify-center bg-name-plate px-0.5 text-small leading-pitch-chip text-soft">
          {/* A space before his name, so the two never run into one word (WCAG 2.5.3). */}
          {landing.role === null ? <span>{noRoleBonusWords}</span> : <StarRating stars={landing.stars} subject={landingSubject(picked.name, landing.role.name)} />}{" "}
          <span className="text-center wrap-anywhere">{pickedPlate}</span>
        </span>
      ) : (
        <RoleChip chip={chip} />
      )}
    </PlayerBlock>
  );
}

/** The attribute marking a starter's role chip on the pitch, which opens his role menu (`S05.45`). */
export const ROLE_CHIP_MARK = "data-role-chip";

/** The role's short name on his area's colour, over two lines where it needs them, and only past
 *  those cut, with its full name on hover (spec/05 `S05.62`, #2649); out of position, the mark saying
 *  he gets no role bonus, which opens no menu (`S05.104`). */
function RoleChip({ chip }: { chip: PitchChip }) {
  if (chip.outOfPosition) {
    return <span className={`flex min-h-7.5 items-center justify-center px-0.5 text-center text-small leading-pitch-chip font-semibold ${MARK_COLOURS}`}>{chip.shortName}</span>;
  }
  const { fill, ink } = chipColoursOf(chip.position);
  return (
    <span {...{ [ROLE_CHIP_MARK]: "" }} title={chip.roleName} className={`flex min-h-7.5 cursor-pointer items-center justify-center px-0.5 text-center text-small leading-pitch-chip font-semibold ${fill} ${ink}`}>
      <span className="line-clamp-2">
        {chip.shortName} <span aria-hidden="true">{menuGlyph}</span>
      </span>
    </span>
  );
}
