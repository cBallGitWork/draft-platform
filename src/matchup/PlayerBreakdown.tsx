import { PositionChip } from "../ui/PositionChip";
import type { TileMan } from "./PlayerTile";
import { MatchLines } from "../shared/match/Breakdown";
import { playerCardPath } from "../playerCard/paths";
import { MoreLink } from "../ui/MoreLink";
import { CloseButton, Panel, PanelNote } from "../ui/Panel";
import { breakdownRoleWords, closeBreakdownLabel, noMatchBreakdownWords, playerCardWords } from "./words";

// A lineup player's breakdown for the gameweek, opened by tapping him on the matchup (spec/10: "the
// opposition manager needs to see why his opponent got the points"; #798): each of his matches,
// each line saying why, his role's line included, as the table's scorer scored him. Under best
// match, the match that doesn't count is greyed (Craig, 6 Nov 2026). It opens at the top of the
// matchup's centre column, over the vidiprinter (the approved picture; #1026).

export function PlayerBreakdown({ leagueId, slot, teamName, version, close }: { leagueId: string; slot: TileMan; teamName: string; version: string | null; close(): void }) {
  return (
    <Panel
      title={
        // His slot's chip, his name, then his role and team (the approved picture: "ST Wood Target man, Kroos Control").
        <span className="flex items-center gap-2">
          {/* Spaces between, so the panel's name reads "ST Wood Target man, Kroos Control". */}
          {slot.place !== null && <PositionChip label={slot.place.label} />} <span>{slot.name}</span>{" "}
          <span className="text-data font-normal text-soft">{breakdownRoleWords(slot.role?.name ?? null, teamName)}</span>
        </span>
      }
      aside={<CloseButton label={closeBreakdownLabel} close={close} className="text-title leading-none" />}
    >
      {slot.breakdown.length === 0 ? (
        <PanelNote>{noMatchBreakdownWords}</PanelNote>
      ) : (
        slot.breakdown.map((match) => <MatchLines key={match.fixtureCode} match={match} version={version} />)
      )}
      <div className="flex justify-end px-3 pb-2">
        <MoreLink to={playerCardPath(leagueId, slot.playerCode)}>{playerCardWords}</MoreLink>
      </div>
    </Panel>
  );
}
