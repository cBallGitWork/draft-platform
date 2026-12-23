import { useId } from "react";
import type { Id } from "../../../../convex/_generated/dataModel";
import { positionOfSlot } from "../../../../convex/lineup/pitch";
import { everyRoleOf, roleIn, rolesFor, starterLabelOf, takesRole } from "../../../../convex/lineup/roles";
import { playerCardPath } from "../../../playerCard/paths";
import { playerCardWords } from "../../../shared/words";
import { MoreLink } from "../../../ui/MoreLink";
import { CloseButton, PANEL_LIST_ROW } from "../../../ui/Panel";
import { Placeholder } from "../../../ui/Placeholder";
import { PositionChips } from "../../../ui/PositionChip";
import { StarRating } from "../../../ui/StarRating";
import { starsIn } from "../../../../convex/stars/bestRole";
import { markOf } from "../focusMarks";
import { benchBestRole, placeOf, type SquadMember } from "../lineupEdits";
import type { SeasonOf } from "../SelectionTable";
import { Figure, NextMatches, StatusLine } from "../../SquadCells";
import { LastGameweekBlock } from "../../LastGameweekBlock";
import type { LastGameweek } from "../../seam";
import type { OpenTactics } from "../seam";
import { gameweekShort } from "../../../shared/when/words";
import {
  benchWhereWords,
  blankWeekWords,
  closeSelectedLabel,
  downLabel,
  downWords,
  lastFiveHead,
  lastFivePlaceholder,
  lastShort,
  nowWords,
  playerCardLabel,
  playsHead,
  pointsHead,
  rolesHead,
  roleStatsWords,
  seasonShort,
  teamInstructionsPlaceholder,
  upLabel,
  upWords,
} from "../words";

/** How many of his gameweeks in the role the panel shows. */
const GAMEWEEKS_BACK = 5;
const FACTS = "grid grid-cols-facts items-center gap-x-3 gap-y-2 px-3 py-2";
/** How many of his club's gameweeks after the one being set the panel shows: the Selection table's
 *  Next has that one. */
const GAMEWEEKS_AHEAD = 2;

/** Up and Down: the secondary action, desk-sized; either greys at its end of the bench. */
const PANEL_ACTION = "secondary-action lg:min-h-0 lg:py-1";
const BENCH_ORDER_ACTION = `${PANEL_ACTION} disabled:border-muted disabled:text-muted`;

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
  roleStats,
  gameweek,
  lastGameweek,
  onClose,
  onBenchAt,
}: {
  leagueId: Id<"leagues">;
  player: SquadMember;
  place: PanelPlace;
  season: SeasonOf;
  roleStats: OpenTactics["roleStats"];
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
  const schedule = row?.schedule ?? [];
  const ahead = [...new Set(schedule.map((match) => match.gameweek))].filter((each) => each > gameweek).slice(0, GAMEWEEKS_AHEAD);
  return (
    <section aria-labelledby={titleId} className="bg-panel">
      <div className="flex items-center gap-2 bg-plate py-1 pl-3 shadow-bevel-plate">
        <h2 id={titleId} className="text-lead font-bold">
          {player.name}
        </h2>
        <span className="grow text-soft">{where}</span>
        <CloseButton label={closeSelectedLabel(player.name)} close={onClose} className="flex items-center justify-center text-lead font-bold lg:min-h-0" />
      </div>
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
                <span>{roleStatsWords(roleStats.find((each) => each.role === role.key) ?? { rewards: role.rewards, punishes: role.costs })}</span>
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
      {row !== undefined && (
        <ul className="grid auto-cols-fr grid-flow-col gap-px px-3">
          {[gameweek, ...ahead].map((each) => (
            // This gameweek's is the Selection table's Next, which a phone leaves out.
            <li key={each} className={each === gameweek ? "lg:hidden" : undefined}>
              <span className="text-muted">{gameweekShort(each)}</span>
              <NextMatches matches={schedule.filter((match) => match.gameweek === each)} none={blankWeekWords} />
            </li>
          ))}
        </ul>
      )}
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
      <div className="flex flex-wrap items-center gap-2 border-t border-panel-rule px-3 py-2">
        {"benchIndex" in place && (
          <>
            <button
              type="button"
              aria-label={upLabel(player.name)}
              {...markOf("bench-up", player.playerCode)}
              disabled={place.benchIndex === 0}
              onClick={() => onBenchAt(player.playerCode, place.benchIndex - 1, "up")}
              className={BENCH_ORDER_ACTION}
            >
              {upWords}
            </button>
            <button
              type="button"
              aria-label={downLabel(player.name)}
              {...markOf("bench-down", player.playerCode)}
              disabled={place.benchIndex === place.benchLast}
              onClick={() => onBenchAt(player.playerCode, place.benchIndex + 1, "down")}
              className={BENCH_ORDER_ACTION}
            >
              {downWords}
            </button>
          </>
        )}
        {/* One the football sync doesn't hold has no card to open (#323). */}
        {!player.unheld && (
          <MoreLink to={playerCardPath(leagueId, player.playerCode)} aria-label={playerCardLabel(player.name)} className="ml-auto lg:min-h-0">
            {playerCardWords}
          </MoreLink>
        )}
      </div>
    </section>
  );
}

