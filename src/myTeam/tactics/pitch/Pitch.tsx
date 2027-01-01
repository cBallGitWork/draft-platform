import { Fragment, type CSSProperties } from "react";
import { cellKey, GOALKEEPER_AREA, isOutOfPosition, LANES, sameCell, type Cell } from "../../../../convex/lineup/pitch";
import { MARK_COLOURS } from "../../../ui/PositionChip";
import { shownPosition } from "../../../../convex/positions/positionTables";
import { ClubShort } from "../../../ui/ClubName";
import { PitchLines } from "../../../ui/pitch/PitchLines";
import { RoleRuns } from "../../../ui/pitch/RoleRuns";
import { cellGridOf, EVEN_ROWS, ROWS_DRAWN, rowLayoutOf } from "../../../ui/pitch/rowLayout";
import { StarRating } from "../../../ui/StarRating";
import { dropTarget, type Moving } from "./moving";
import { PlayerBlock } from "./PlayerBlock";
import { pitchChipOf, type PitchChip } from "./pitchChip";
import { plateNamesOf } from "../../../ui/pitch/plateNames";
import type { RoleRun } from "../../../../convex/scoring/scoringSet";
import { landingOf, positionsIn, standingIn, type EditedLineup, type Landing, type RatingsOf, type SquadMember } from "../lineupEdits";
import { nextFixtureShort, noFigureWords } from "../../words";
import { matchesIn, type SeasonOf } from "../SelectionRow";
import { againstClubsWords, blankWeekWords, emptySlotLabel, landingSubject, noRoleBonusWords, pitchLabel, playerOnPitchLabel } from "../words";

// The Tactics tab's pitch (#14; spec/05, The pitch): six areas by five lanes, attack at the top, CM
// style, the rows nobody stands in closed up (src/ui/pitch/rowLayout.ts). Presets only (Craig, 1 Nov 2026; #1022): a player is moved by picking him up (Move, in his
// panel) and then tapping a lit player to swap with, or by dragging him onto one; a drop anywhere
// else is refused, and the page says why.

/** The pitch's cells with every row an equal share of its length, as the formation window's
 *  thumbnails draw them; a pitch with players on it shares its length among the rows they stand in
 *  (src/ui/pitch/rowLayout.ts). Its shape is the CSS `pitch`'s. */
export const CELL_GRID: CSSProperties = cellGridOf(EVEN_ROWS);

/** The pitch's moves, and a starter's role, in his row, opening his role menu
 *  under it (spec/05 `S05.45`); `roleMenu` is the player whose menu is open, null for none. */
export type RoleMoving = Moving & { roleMenu: number | null; onRoleMenu(playerCode: number, role: HTMLElement): void };

/** `slots` are the cells of the preset last picked, if any: those still empty are marked, the
 *  shape's slots nobody fills (spec/05). `runs` are the roles' runs in the site's scoring set, and
 *  `runsShown` the desk's switch for them (spec/05 Runs). `season` and `gameweek` give each starter's
 *  match in the gameweek being picked for.
 *  `ratingsOf` gives the stars a lit player shows for the swap (#11). */
export function Pitch({
  draft,
  squad,
  moving,
  slots,
  runs,
  runsShown,
  ratingsOf,
  season,
  gameweek,
}: {
  draft: EditedLineup;
  squad: ReadonlyMap<number, SquadMember>;
  moving: RoleMoving;
  slots: readonly Cell[];
  runs: readonly RoleRun[];
  runsShown: boolean;
  ratingsOf: RatingsOf;
  season: SeasonOf;
  gameweek: number;
}) {
  const { picked, reach } = moving;
  const isSlot = (cell: Cell) => slots.some((slot) => sameCell(slot, cell));
  /** The swap a lit player shows; null on one who isn't lit. */
  const landingOn = (playerCode: number) =>
    picked === null || reach === null || !reach.players.includes(playerCode) ? null : landingOf(draft, picked.playerCode, playerCode, ratingsOf, positionsIn(squad));
  /** His club's matches, as the Selection table's Next has them; undefined while they load. */
  const fixturesOf = (playerCode: number) => {
    const row = season?.get(playerCode);
    return row && matchesIn(row, gameweek);
  };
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
                  fixtures={fixturesOf(standing.playerCode)}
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

/** What is under a starter's name keeps one height, room for two lines, so lighting him up never
 *  moves him under the tap. */
const BLOCK_FOOT = "min-h-7.5";

/** His club's matches in the gameweek being picked for; undefined while they load. */
type Fixtures = ReturnType<typeof matchesIn> | undefined;

/** A starter on the pitch: ./PlayerBlock.tsx's block, its plate opening with his slot's position
 *  label ("ST Haaland": the position, never its side, so a sweeper or libero reads CB; Craig,
 *  4 Nov 2026), over his next match. His role and his positions are in his name for screen
 *  readers. Lit, in his match's place stand the picked-up player's stars for the role he'd land on
 *  there, over his name (spec/05, Moving players; Craig, 7 Nov 2026, #11). `landing` is null on a
 *  player who isn't lit. */
function StarterBlock({
  player,
  plateName,
  pickedPlate,
  cell,
  chip,
  fixtures,
  landing,
  moving,
}: {
  player: SquadMember;
  plateName: string;
  /** The plate name of the player picked up, starter or bench; null with nobody picked up. */
  pickedPlate: string | null;
  cell: Cell;
  chip: PitchChip;
  fixtures: Fixtures;
  landing: Landing | null;
  moving: RoleMoving;
}) {
  const { picked } = moving;
  const swapsWith = landing !== null && picked !== null;
  const slotLabel = shownPosition(chip.slotLabel);
  const foot = [fixtures === undefined || fixtures.length === 0 ? null : fixtures.map(({ opponent, home }) => nextFixtureShort(opponent.shortName, home)).join(", "), chip.roleName === null ? noRoleBonusWords : null];
  // His role, his own name where his plate shortens it, and the names of the clubs his match is
  // against (S12.113), come after what shows (#2649).
  const visible = [player.number, slotLabel, plateName, ...(swapsWith ? [landing.role === null ? noRoleBonusWords : null, pickedPlate] : foot)];
  const inFull = [swapsWith ? null : chip.roleName, plateName !== player.name ? player.name : null, swapsWith || fixtures === undefined || fixtures.length === 0 ? null : againstClubsWords(fixtures.map(({ opponent }) => opponent.name))];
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
    >
      {swapsWith ? (
        <span className={`flex ${BLOCK_FOOT} flex-col items-center justify-center bg-name-plate px-0.5 text-small leading-pitch-chip text-soft`}>
          {/* A space before his name, so the two never run into one word (WCAG 2.5.3). */}
          {landing.role === null ? <span>{noRoleBonusWords}</span> : <StarRating stars={landing.stars} subject={landingSubject(picked.name, landing.role.name)} />}{" "}
          <span className="text-center wrap-anywhere">{pickedPlate}</span>
        </span>
      ) : (
        <NextMatch fixtures={fixtures} outOfPosition={chip.roleName === null} />
      )}
    </PlayerBlock>
  );
}

/** His club's match in the gameweek being picked for, in place of his role (Craig, 1 Jan 2027: "Yes,
 *  build the fewer rows and merge it"): both in a double gameweek, a dash in a blank one, nothing
 *  while they load. Out of position, under it, the mark saying he gets no role bonus (`S05.104`). */
function NextMatch({ fixtures, outOfPosition }: { fixtures: Fixtures; outOfPosition: boolean }) {
  return (
    <span className={`flex ${BLOCK_FOOT} flex-col bg-name-plate text-center text-small leading-pitch-chip text-soft`}>
      <span className="my-auto px-0.5">
        {fixtures?.length === 0 ? (
          <span title={blankWeekWords}>{noFigureWords}</span>
        ) : (
          fixtures?.map(({ opponent, home }, index) => (
            <Fragment key={index}>
              {index > 0 && ", "}
              <ClubShort club={opponent} atHome={home} />
            </Fragment>
          ))
        )}
      </span>
      {outOfPosition && <span className={`px-0.5 font-semibold ${MARK_COLOURS}`}> {noRoleBonusWords}</span>}
    </span>
  );
}
