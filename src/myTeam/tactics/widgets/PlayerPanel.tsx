import { useId } from "react";
import type { Id } from "../../../../convex/_generated/dataModel";
import { positionOfSlot } from "../../../../convex/lineup/pitch";
import { everyRoleOf, roleIn, rolesFor, starterLabelOf, takesRole } from "../../../../convex/lineup/roles";
import { roleStatsWords } from "../../../shared/words";
import { PANEL_LIST_ROW } from "../../../ui/Panel";
import { Placeholder } from "../../../ui/Placeholder";
import { PositionChips } from "../../../ui/PositionChip";
import { StarRating } from "../../../ui/StarRating";
import { starsIn } from "../../../../convex/stars/bestRole";
import { benchBestRole, placeOf, type SquadMember } from "../lineupEdits";
import type { SeasonOf } from "../SelectionTable";
import { Figure, StatusLine } from "../../SquadCells";
import { MatchesAhead, PanelFoot, PanelPlate } from "./PanelParts";
import { LastGameweekBlock } from "../../LastGameweekBlock";
import type { LastGameweek } from "../../seam";
import {
  benchWhereWords,
  lastFiveHead,
  lastFivePlaceholder,
  lastShort,
  nowWords,
  playsHead,
  pointsHead,
  rolesHead,
  seasonShort,
  teamInstructionsPlaceholder,
} from "../words";

/** How many of his gameweeks in the role the panel shows. */
const GAMEWEEKS_BACK = 5;
const FACTS = "grid grid-cols-facts items-center gap-x-3 gap-y-2 px-3 py-2";
/** Where he stands: his starter's slot, or his place on the bench and how long it is. */
type PanelPlace = NonNullable<ReturnType<typeof placeOf>>;

/** The selected player's panel, on top of the right-hand column (plate.md, Tables and panels; the
 *  approved Tactics picture, selected): his club, his status, the roles his slot offers (a bench
 *  player's, his main position's) with what each rewards and costs and the one he plays marked, the
 *  team instructions' line for him, his positions, the two gameweeks after this one, his Last GW
 *  block (S12.44), and what can be done to him: Up and
 *  Down on the bench, and his player card. The tap that opened it picked him up, so there is no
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
}) {
  const titleId = useId();
  const starter = "starter" in place ? place.starter : null;
  const slot = starter === null ? (benchBestRole(player)?.cell ?? null) : starter;
  const label = starter !== null ? starterLabelOf(starter) : slot === null ? null : positionOfSlot(slot);
  // A bench player stands in no formation, so his main position's every role he may take shows.
  const roles =
    slot === null ? [] : "starter" in place ? rolesFor(slot, place.formation, player.positions) : everyRoleOf(slot).filter(({ key }) => takesRole(player.positions, key));
  const playing = starter === null ? null : roleIn(starter, starter.role).key;
  const row = season?.get(player.playerCode);
  const where = "starter" in place ? player.clubShortName : benchWhereWords(player.clubShortName, place.benchIndex);
  return (
    <section aria-labelledby={titleId} className="bg-panel">
      <PanelPlate titleId={titleId} name={player.name} where={where} onClose={onClose} />
      <StatusLine player={player} />
      {label !== null && slot !== null && (
        <>
          <h3 className="bg-head px-3 font-semibold text-ground">{rolesHead(label)}</h3>
          <ul>
            {roles.map((role) => (
              <li key={role.key} aria-current={role.key === playing || undefined} className={`${PANEL_LIST_ROW} aria-current:bg-name-plate aria-current:shadow-current-edge`}>
                <span className="flex items-center gap-2">
                  <span className="text-lead font-semibold">{role.name}</span>
                  {role.key === playing && <span className="text-soft">{nowWords}</span>}
                  <span className="ml-auto">
                    <StarRating stars={starsIn(slot, role.key, player.stars)} subject={role.name} />
                  </span>
                </span>
                <span>{roleStatsWords(role)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="border-b border-panel-rule px-3 py-2">
        <Placeholder label={teamInstructionsPlaceholder} written={teamInstructionsPlaceholder} className="" />
      </p>
      <dl className={FACTS}>
        <dt className="text-muted">{playsHead}</dt>
        <dd className="flex gap-1">
          <PositionChips positions={player.positions} />
        </dd>
      </dl>
      {row !== undefined && <MatchesAhead schedule={row.schedule} gameweek={gameweek} />}
      <dl className={FACTS}>
        <dt className="text-muted">{lastFiveHead}</dt>
        <dd className="grid grid-cols-5 gap-1">
          {Array.from({ length: GAMEWEEKS_BACK }, (_, index) => (
            <Placeholder key={index} label={lastFivePlaceholder} className="h-5" />
          ))}
        </dd>
        {/* On the desk the Selection table has them. */}
        <dt className="text-muted lg:hidden">{pointsHead}</dt>
        <dd className="flex gap-3 lg:hidden">
          <span>
            {lastShort} <Figure points={row?.lastGameweekPoints} />
          </span>
          <span>
            {seasonShort} <Figure points={row?.seasonPoints} />
          </span>
        </dd>
      </dl>
      <LastGameweekBlock lastGameweek={lastGameweek} />
      <PanelFoot leagueId={leagueId} player={player} benchPlace={"benchIndex" in place ? place : null} onBenchAt={onBenchAt} />
    </section>
  );
}

