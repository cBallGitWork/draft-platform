import { isOutOfPosition, positionOfSlot } from "../../../convex/lineup/pitch";
import { slotsSetIn } from "../../../convex/lineup/lineup";
import { roleIn, starterLabelOf, type Formation } from "../../../convex/lineup/roles";
import { menuGlyph } from "../../shared/controls/words";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { PositionChip } from "../../ui/PositionChip";
import { StarRating } from "../../ui/StarRating";
import { GuideTerm, useTermHover } from "../../ui/GuideTerm";
import { TERM_ENTRIES } from "../../guide/paths";
import { starsIn } from "../../../convex/shared/bestRole";
import { markOf } from "./focusMarks";
import { PositionMarks, positionMarksOf } from "./positionMarks";
import { benchBestRole, landingOf, positionsIn, starts, startersInOrder, type EditedLineup, type RatingsOf, type SquadMember, type Starter } from "./lineupEdits";
import { dropTarget } from "./pitch/moving";
import type { RoleMoving } from "./pitch/Pitch";
import { cellClassesIn, SelectionRow, seasonRowIn, spanOnAPhone, type SeasonOf, type TableColumns } from "./SelectionRow";
import {
  BEST_ROLE_HEAD,
  BENCH_TITLE,
  bestRoleExplained,
  emptyBenchWords,
  gameweekPointsColumn,
  landingSubject,
  noRoleBonusWords,
  ROLE_FIT_SUBJECT,
  roleLabel,
  selectionColumns,
  selectionTableLabel,
} from "./words";

/** The approved Tactics picture's order: the slot's chip, the player, what he plays this gameweek,
 *  his points last gameweek and this season, his stars for the role and the role. The player is
 *  never a middle column (Craig, 23 Dec 2026). A phone keeps the chip, the player and his role, for
 *  room (plate.md, The phone). */
const COLUMNS: TableColumns = {
  shown: ["position", "player", "next", "gameweek", "season", "roleFit", "role"],
  deskOnly: ["next", "gameweek", "season", "roleFit"],
  takesTheRest: "role",
};
const cellClasses = (column: TableColumns["shown"][number]) => cellClassesIn(COLUMNS, column);
const ON_A_PHONE = spanOnAPhone(COLUMNS);

/** A starter's row: him, and the cells the eleven stand in, which pick the roles his slot offers. */
type StarterPlace = { starter: Starter; formation: Formation };

/** The Selection table (the approved Tactics picture; plate.md, Tables and panels): the eleven back
 *  to front, each led by his slot's position chip and his name, then the bench in order under its
 *  own plate, each led by his place and his main position, with the role he'd play best there, muted. A tap on
 *  a player opens his panel, where Move is (no action column); a row drags onto the pitch. A player
 *  he can swap with is lit, and a tap or a drop on him swaps them (spec/05, Moving players); a bench
 *  player dropped on another bench row takes its place (spec/05 Auto-subs). A starter leaves the
 *  pitch only by a swap (Craig, 4 Nov 2026), so any other drop of one is refused, saying why. With
 *  a starter picked up, each lit bench row shows, beside his name, his stars for the role he'd land
 *  on in that starter's slot, and his Suits stays his own (spec/05, Moving players; Craig, 7 Nov
 *  2026, #11); `ratingsOf` gives those stars. `gameweek` is the one being picked for, and
 *  `lastGameweek` the one the points column names. */
export function SelectionTable({
  draft,
  squad,
  season,
  gameweek,
  lastGameweek,
  moving,
  onBenchAt,
  ratingsOf,
}: {
  draft: EditedLineup;
  squad: ReadonlyMap<number, SquadMember>;
  season: SeasonOf;
  gameweek: number;
  /** Null before any has begun; undefined while it loads. */
  lastGameweek: number | null | undefined;
  moving: RoleMoving;
  onBenchAt(playerCode: number, index: number): void;
  ratingsOf: RatingsOf;
}) {
  const { picked } = moving;
  const pickedStarts = picked !== null && starts(draft, picked.playerCode);
  /** A bench player's swap for the starter picked up, where he is lit; null otherwise. */
  const landingOn = (playerCode: number) =>
    pickedStarts && moving.reach?.players.includes(playerCode) ? landingOf(draft, picked.playerCode, playerCode, ratingsOf, positionsIn(squad)) : null;
  const row = (playerCode: number, place: StarterPlace | { benchIndex: number }) => {
    const player = squad.get(playerCode)!;
    const starter = "starter" in place ? place.starter : null;
    const landing = starter === null ? landingOn(playerCode) : null;
    return (
      <SelectionRow
        key={playerCode}
        player={player}
        season={seasonRowIn(season, playerCode)}
        gameweek={gameweek}
        benchIndex={"benchIndex" in place ? place.benchIndex : null}
        columns={COLUMNS}
        chip={<SlotChip player={player} starter={starter} />}
        besideName={
          landing !== null && landing.role !== null && (
            <span className="ml-2 inline-flex align-middle">
              <StarRating stars={landing.stars} subject={landingSubject(player.name, landing.role.name)} />
            </span>
          )
        }
        marks={<PositionMarks marks={positionMarksOf(player, starter)} />}
        moving={moving}
        pickedOnBench={picked !== null && !pickedStarts}
        onBenchAt={onBenchAt}
      >
        <td className={cellClasses("roleFit")}>
          <RoleFit player={player} place={place} />
        </td>
        <td className={cellClasses("role")}>
          {starter !== null && isOutOfPosition(player.positions, starter) ? (
            <span className="text-muted">{noRoleBonusWords}</span>
          ) : starter !== null ? (
            <RoleButton player={player} starter={starter} moving={moving} />
          ) : (
            <span className="text-muted">{benchBestRole(player)?.role.name}</span>
          )}
        </td>
      </SelectionRow>
    );
  };
  return (
    <table aria-label={selectionTableLabel} className="w-full border-collapse">
      <ColumnHeads columns={{ ...selectionColumns, gameweek: lastGameweek == null ? selectionColumns.gameweek : gameweekPointsColumn(lastGameweek) }} shown={COLUMNS.shown} classOf={cellClasses} />
      <tbody>{startersInOrder(draft).map((starter) => row(starter.playerCode, { starter, formation: slotsSetIn(draft) }))}</tbody>
      <tbody {...dropTarget(pickedStarts, () => moving.onDrop("bench"))}>
        <tr className="bg-plate shadow-bevel-plate">
          <th scope="rowgroup" colSpan={ON_A_PHONE - 1} className="px-3 text-left font-bold">
            {BENCH_TITLE}
          </th>
          {COLUMNS.deskOnly.map((column) => (
            <td key={column} className={cellClasses(column)} />
          ))}
          <th scope="col" className={`${cellClasses("role")} font-bold`}>
            <GuideTerm entry={TERM_ENTRIES.bestRole} fallback={bestRoleExplained} className="text-inherit">
              {BEST_ROLE_HEAD}
            </GuideTerm>
          </th>
        </tr>
        {draft.bench.length === 0 ? (
          <tr>
            <td colSpan={ON_A_PHONE} className="px-2 text-muted">
              {emptyBenchWords}
            </td>
          </tr>
        ) : (
          draft.bench.map((playerCode, benchIndex) => row(playerCode, { benchIndex }))
        )}
      </tbody>
    </table>
  );
}

/** His stars for the role he plays in his slot; on the bench, for his best role at his main
 *  position's slot, the role the Best role column names (spec/05 Roles; the approved Tactics
 *  picture). Nothing for a bench player with no position that has a slot, nor a starter out of
 *  position, who plays no role. */
function RoleFit({ player, place }: { player: SquadMember; place: StarterPlace | { benchIndex: number } }) {
  if ("starter" in place && isOutOfPosition(player.positions, place.starter)) return null;
  const rated = "starter" in place ? { cell: place.starter, role: roleIn(place.starter, place.starter.role) } : benchBestRole(player);
  return rated === undefined ? null : <StarRating stars={starsIn(rated.cell, rated.role.key, player.stars)} subject={ROLE_FIT_SUBJECT} />;
}

/** A starter's slot chip; a bench player's main position's, none for one with no position. */
function SlotChip({ player, starter }: { player: SquadMember; starter: Starter | null }) {
  const label = starter === null ? player.positions[0] : isOutOfPosition(player.positions, starter) ? positionOfSlot(starter) : starterLabelOf(starter);
  return label === undefined ? null : <PositionChip label={label} />;
}

/** A starter's Role ▾: his role, which drops his role menu, where another his slot offers is picked
 *  (spec/05 `S05.45`). */
function RoleButton({ player, starter, moving }: { player: SquadMember; starter: Starter; moving: RoleMoving }) {
  const role = roleIn(starter, starter.role).name;
  // A button opening the role menu, so the Roles Guide entry is its hover alone (#3196).
  const hover = useTermHover(TERM_ENTRIES.roles);
  return (
    <button
      type="button"
      aria-label={roleLabel(player.name, role)}
      title={hover}
      {...markOf("role", player.playerCode)}
      aria-expanded={moving.roleMenu === player.playerCode}
      onClick={(event) => moving.onRoleMenu(player.playerCode, event.currentTarget)}
      className="flex min-h-tap max-w-full items-center gap-1.5 text-left text-lead lg:min-h-0 xl:whitespace-nowrap"
    >
      {role}
      <span aria-hidden="true" className="text-soft">
        {menuGlyph}
      </span>
    </button>
  );
}
