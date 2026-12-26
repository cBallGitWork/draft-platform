import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { teamPaintOf } from "../../convex/shared/teamColours";
import { playerCardPath } from "../playerCard/paths";
import { ClubTag } from "../ui/ClubName";
import { MoreLink } from "../ui/MoreLink";
import { ColumnHeads } from "../ui/ColumnHeads";
import { Loading, PAGE_STACK, PageSection, PanelNote } from "../ui/Panel";
import { PointsFigure } from "../ui/PointsFigure";
import { PositionChipRow } from "../ui/PositionChip";
import { AwardsMeter } from "./header/TeamHeader";
import { otherTeamSettingsPath } from "./paths";
import { TEAM_SETTINGS_TITLE } from "./words";
import type { MyTeamSeam, OtherSquad } from "./seam";
import { SQUAD_ROW, squadCellClass } from "./squad/SquadTable";
import { goneWords, noPointsWords, otherSquadEmptyWords, otherSquadLoadingWords, squadColumns, squadTableLabel } from "./squad/words";

// Another team's squad, read-only, opened from its name as a player's owner on his card (Craig,
// 9 Nov 2026, #1027: "a read-only page of that team, its Squad table (players, positions, club,
// season points), with nothing changeable and no tactics shown"). The Squad tab's table
// (docs/design/approved/team-squad) with only those columns; each name opens his card. Its plate
// lists the awards it has won (S09.8), as My team's header band does.

type Column = "positions" | "player" | "season";
const COLUMNS: readonly Column[] = ["positions", "player", "season"];
/** The Player column takes the table's spare width, so Pos and Pts sit tight to their figures. */
const cellClasses = (column: Column) => `${squadCellClass(column !== "season")}${column === "player" ? " w-full" : ""}`;

export function OtherTeamPage({ league, teamId, seam, isAdmin }: { league: LeagueSummary; teamId: Id<"teams">; seam: MyTeamSeam; isAdmin: boolean }) {
  const squad = seam.useOtherSquad(league.leagueId, teamId);
  if (squad === undefined) return <Loading className="bg-panel px-3 py-2">{otherSquadLoadingWords}</Loading>;
  return (
    <div className={PAGE_STACK}>
      <PageSection
        title={squad.teamName}
        paint={teamPaintOf(squad.colours)}
        aside={
          squad.awards.length > 0 && (
            <dl className="flex">
              <AwardsMeter months={squad.awards} />
            </dl>
          )
        }
        className="bg-panel"
      >
        {/* The admin may edit any team (spec/15, The admin); his own has My team's Settings tab. */}
        {isAdmin && squad.teamName !== league.teamName && (
          <MoreLink to={otherTeamSettingsPath(league.leagueId, teamId)} className="px-3">
            {TEAM_SETTINGS_TITLE}
          </MoreLink>
        )}
        {squad.players.length === 0 ? <PanelNote>{otherSquadEmptyWords}</PanelNote> : <OtherSquadTable leagueId={league.leagueId} squad={squad} />}
      </PageSection>
    </div>
  );
}

function OtherSquadTable({ leagueId, squad }: { leagueId: Id<"leagues">; squad: OtherSquad }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={squadTableLabel(squad.teamName)} className="w-full border-collapse">
        <ColumnHeads columns={squadColumns} shown={COLUMNS} classOf={cellClasses} />
        <tbody>
          {squad.players.map((player) => (
            <tr key={player.playerId} className={SQUAD_ROW}>
              <td className={`${cellClasses("positions")} whitespace-nowrap`}>
                <PositionChipRow positions={player.positions} />
              </td>
              <th scope="row" title={player.fullName} className={`${cellClasses("player")} whitespace-nowrap`}>
                <Link to={playerCardPath(leagueId, player.playerId)} className="inline-flex min-h-tap min-w-tap items-center text-lead font-semibold text-fact lg:min-h-0 lg:min-w-0">
                  {player.name}
                </Link>{" "}
                <ClubTag club={player.club} className="font-normal text-muted" />
                {player.gone && <span className="block font-normal text-event">{goneWords}</span>}
              </th>
              <PointsFigure as="td" points={player.seasonPoints} why={noPointsWords} className={cellClasses("season")} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
