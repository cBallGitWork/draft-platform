import { useId } from "react";
import type { Id } from "../../../../convex/_generated/dataModel";
import { isOutOfPosition, positionOfSlot } from "../../../../convex/lineup/pitch";
import { everyRoleOf, roleIn, rolesFor, starterLabelOf, takesRole } from "../../../../convex/lineup/roles";
import { roleStatsWords } from "../../../shared/words";
import { PANEL_LIST_ROW } from "../../../ui/Panel";
import { PositionChips } from "../../../ui/PositionChip";
import { StarRating } from "../../../ui/StarRating";
import { starsIn } from "../../../../convex/shared/bestRole";
import { benchBestRole, placeOf, type SquadMember } from "../lineupEdits";
import { seasonRowIn, type SeasonOf } from "../SelectionRow";
import { StatusLine } from "../../../ui/StatusLine";
import { Figure, GoneWords } from "../../SquadCells";
import { MatchesAhead, PanelFoot, PanelPlate } from "./PanelParts";
import { LastGameweekBlock } from "../../LastGameweekBlock";
import type { LastGameweek } from "../../seam";
import {
  benchWhereWords,
  lastShort,
  nowWords,
  playsHead,
  pointsHead,
  rolesHead,
  seasonShort,
  moreAboutRolesWords,
} from "../words";

const FACTS = "grid grid-cols-facts items-center gap-x-3 gap-y-2 px-3 py-2";
/** Where he stands: his starter's slot, or his place on the bench and how long it is. */
type PanelPlace = NonNullable<ReturnType<typeof placeOf>>;

/** The selected player's panel, on top of the right-hand column (plate.md, Tables and panels; the
 *  approved Tactics picture, selected): his club, his status, the roles his slot offers (a bench
 *  player's, his main position's) with what each rewards and costs and the one he plays marked, a
 *  press on a starter's giving him it (`S05.45`), none for a starter out of position, More about roles (his role card), his positions,
 *  the two gameweeks after this one, his Last GW block (S12.44), and what can be done to him: Up and
 *  Down on the bench, and his player card. What the team instructions score is the Instructions
 *  panel's alone (`S05.93`). The tap that opened it picked him up, so there is no
 *  Move (S12.44); the cross puts him down and closes it. Data not held yet is its
 *  placeholder (plate.md, Marks). */
export function TacticsPlayerPanel({
  leagueId,
  player,
  place,
  season,
  gameweek,
  lastGameweek,
  onClose,
  onBenchAt,
  onRole,
  onRoleCard,
}: {
  leagueId: Id<"leagues">;
  player: SquadMember;
  place: PanelPlace;
  season: SeasonOf;
  /** The gameweek being set. */
  gameweek: number;
  lastGameweek: LastGameweek | undefined;
  onClose(): void;
  onBenchAt(playerCode: number, index: number, pressed: "up" | "down"): void;
  /** The starter given a role his slot offers. */
  onRole(role: string): void;
  onRoleCard(playerCode: number): void;
}) {
  const titleId = useId();
  const starter = "starter" in place ? place.starter : null;
  const slot = starter === null ? (benchBestRole(player)?.cell ?? null) : starter;
  // Out of position he takes no role, so none is offered (spec/06 `S06.20`).
  const outOfPosition = starter !== null && isOutOfPosition(player.positions, starter);
  const label = outOfPosition ? null : starter !== null ? starterLabelOf(starter) : slot === null ? null : positionOfSlot(slot);
  // A bench player stands in no formation, so his main position's every role he may take shows.
  const roles =
    slot === null ? [] : "starter" in place ? rolesFor(slot, place.formation, player.positions) : everyRoleOf(slot).filter(({ key }) => takesRole(player.positions, key));
  const playing = starter === null ? null : roleIn(starter, starter.role).key;
  const row = seasonRowIn(season, player.playerCode);
  const where = "starter" in place ? player.clubShortName : benchWhereWords(player.clubShortName, place.benchIndex);
  return (
    <section aria-labelledby={titleId} className="bg-panel">
      <PanelPlate titleId={titleId} name={player.name} where={where} onClose={onClose} />
      <StatusLine player={player} />
      <GoneWords player={player} className="block px-3 py-1" />
      {label !== null && slot !== null && (
        <>
          <h3 className="bg-head px-3 font-semibold text-ground">{rolesHead(label)}</h3>
          <ul>
            {roles.map((role) => {
              const row = (
                <>
                  <span className="flex items-center gap-2">
                    <span className="text-lead font-semibold">{role.name}</span>
                    {role.key === playing && <span className="text-soft">{nowWords}</span>}
                    <span className="ml-auto">
                      <StarRating stars={starsIn(slot, role.key, player.stars)} subject={role.name} />
                    </span>
                  </span>
                  <span>{roleStatsWords(role)}</span>
                </>
              );
              return (
                <li key={role.key} aria-current={role.key === playing || undefined} className="aria-current:bg-row-picked aria-current:shadow-current-edge">
                  {starter === null ? (
                    <div className={PANEL_LIST_ROW}>{row}</div>
                  ) : (
                    <button type="button" aria-pressed={role.key === playing} onClick={() => role.key !== playing && onRole(role.key)} className={`${PANEL_LIST_ROW} w-full text-left hover:bg-row-picked`}>
                      {row}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {starter !== null && !outOfPosition && (
        <button type="button" aria-haspopup="dialog" onClick={() => onRoleCard(player.playerCode)} className="flex min-h-tap w-full items-center border-b border-panel-rule px-3 text-left font-semibold lg:min-h-row">
          {moreAboutRolesWords}
        </button>
      )}
      <dl className={FACTS}>
        <dt className="text-muted">{playsHead}</dt>
        <dd className="flex gap-1">
          <PositionChips positions={player.positions} />
        </dd>
      </dl>
      {row != null && <MatchesAhead schedule={row.schedule} gameweek={gameweek} />}
      {/* On the desk the Selection table has them. Last 5 in role is hidden until it is built (S12.64). */}
      <dl className={`${FACTS} lg:hidden`}>
        <dt className="text-muted">{pointsHead}</dt>
        <dd className="flex gap-3">
          <span>
            {lastShort} <Figure points={row === null ? null : row?.lastGameweekPoints} />
          </span>
          <span>
            {seasonShort} <Figure points={row === null ? null : row?.seasonPoints} />
          </span>
        </dd>
      </dl>
      <LastGameweekBlock lastGameweek={lastGameweek} />
      <PanelFoot leagueId={leagueId} player={player} benchPlace={"benchIndex" in place ? place : null} onBenchAt={onBenchAt} />
    </section>
  );
}

