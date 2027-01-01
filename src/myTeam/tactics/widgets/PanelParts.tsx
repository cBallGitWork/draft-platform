import type { ReactNode } from "react";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { SquadRow } from "../../../../convex/squads/teamSquad";
import { playerCardPath } from "../../../playerCard/paths";
import { playerCardWords } from "../../../shared/words";
import { gameweekShort } from "../../../shared/when/words";
import { MoreLink } from "../../../ui/MoreLink";
import { CloseButton } from "../../../ui/Panel";
import { HisClub, NextMatches } from "../../SquadCells";
import { markOf } from "../focusMarks";
import type { SquadMember } from "../lineupEdits";
import { benchWhereWords, blankWeekWords, closeSelectedLabel, downLabel, downWords, playerCardLabel, upLabel, upWords } from "../words";

// The parts of the selected player's panel both game modes draw: its plate, his next matches, and
// the foot with Up, Down and his player card (./PlayerPanel.tsx, ../classic/ClassicPlayerPanel.tsx).

/** How many of his club's gameweeks after the one being set the panel shows: the Selection table's
 *  Next has that one. */
const GAMEWEEKS_AHEAD = 2;

/** Up and Down: the secondary action, desk-sized; either greys at its end of the bench. */
const BENCH_ORDER_ACTION = "secondary-action lg:min-h-0 lg:py-1 disabled:border-muted disabled:text-muted";

/** The panel's plate: his name, his club or his place on the bench, and the cross. */
export function PanelPlate({ titleId, name, where, onClose }: { titleId: string; name: string; where: ReactNode; onClose(): void }) {
  return (
    <div className="flex items-center gap-2 bg-plate py-1 pl-3 shadow-bevel-plate lg:min-h-subtab lg:py-0">
      <h2 id={titleId} className="text-lead font-bold">
        {name}
      </h2>
      <span className="grow text-soft">{where}</span>
      <CloseButton label={closeSelectedLabel(name)} close={onClose} className="flex items-center justify-center text-lead font-bold lg:min-h-0" />
    </div>
  );
}

/** His club, and his place on the bench in the bench order (null for a starter). */
export function WhereHeIs({ player, benchIndex }: { player: SquadMember; benchIndex: number | null }) {
  return (
    <>
      <HisClub player={player} />
      {benchIndex !== null && benchWhereWords(player.clubShortName !== null, benchIndex)}
    </>
  );
}

/** His club's matches in the gameweeks after the one being set; on a phone, that one's too, as the
 *  Selection table leaves its Next out there. */
export function MatchesAhead({ schedule, gameweek }: { schedule: SquadRow["schedule"]; gameweek: number }) {
  const ahead = [...new Set(schedule.map((match) => match.gameweek))].filter((each) => each > gameweek).slice(0, GAMEWEEKS_AHEAD);
  return (
    <ul className="grid auto-cols-fr grid-flow-col gap-px px-3">
      {[gameweek, ...ahead].map((each) => (
        <li key={each} className={each === gameweek ? "lg:hidden" : undefined}>
          <span className="text-muted">{gameweekShort(each)}</span>
          <NextMatches matches={schedule.filter((match) => match.gameweek === each)} none={blankWeekWords} />
        </li>
      ))}
    </ul>
  );
}

/** Up and Down for a bench player (`benchIndex` null for a starter), then his player card. */
export function PanelFoot({
  leagueId,
  player,
  benchPlace,
  onBenchAt,
}: {
  leagueId: Id<"leagues">;
  player: SquadMember;
  benchPlace: { benchIndex: number; benchLast: number } | null;
  onBenchAt(playerCode: number, index: number, pressed: "up" | "down"): void;
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-panel-rule px-3 py-2">
      {benchPlace !== null && (
        <>
          <button
            type="button"
            aria-label={upLabel(player.name)}
            {...markOf("bench-up", player.playerCode)}
            disabled={benchPlace.benchIndex === 0}
            onClick={() => onBenchAt(player.playerCode, benchPlace.benchIndex - 1, "up")}
            className={BENCH_ORDER_ACTION}
          >
            {upWords}
          </button>
          <button
            type="button"
            aria-label={downLabel(player.name)}
            {...markOf("bench-down", player.playerCode)}
            disabled={benchPlace.benchIndex === benchPlace.benchLast}
            onClick={() => onBenchAt(player.playerCode, benchPlace.benchIndex + 1, "down")}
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
  );
}
