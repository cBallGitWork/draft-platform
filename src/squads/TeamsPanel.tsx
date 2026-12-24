import type { Id } from "../../convex/_generated/dataModel";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { Panel, PanelNote } from "../ui/Panel";
import { PickButton, PickRow } from "../ui/PickRow";
import type { SquadWithWarnings } from "./seam";
import { noManagerWords, noTeamsWords, teamColumns, TEAMS_TITLE } from "./words";

const cellOf = (column: keyof typeof teamColumns) => cellClassOf(column !== "squad");

/** How many players a team holds, any the football data has lost among them (#323). */
export const squadCount = ({ players, unheld }: Pick<SquadWithWarnings, "players" | "unheld">) => players.length + unheld.length;

/** The league's teams, each with its manager and how many it holds; a row opens its squad. */
export function TeamsPanel({ squads, picked, onPick }: { squads: readonly SquadWithWarnings[]; picked: Id<"teams"> | undefined; onPick: (team: Id<"teams">) => void }) {
  return (
    <Panel title={TEAMS_TITLE}>
      {squads.length === 0 ? (
        <PanelNote>{noTeamsWords}</PanelNote>
      ) : (
        <div className="p-2">
          <table aria-label={TEAMS_TITLE} className="w-full border-collapse">
            <ColumnHeads columns={teamColumns} classOf={cellOf} />
            <tbody>
              {squads.map((squad) => (
                <PickRow key={squad.teamId} picked={squad.teamId === picked}>
                  <th scope="row" className={cellOf("team")}>
                    <PickButton picked={squad.teamId === picked} onPick={() => onPick(squad.teamId)}>
                      {squad.teamName}
                    </PickButton>
                  </th>
                  <td className={`${cellOf("manager")} ${squad.managerName === null ? "text-event" : "text-soft"}`}>{squad.managerName ?? noManagerWords}</td>
                  <td className={`${cellOf("squad")} font-bold text-figure`}>{squadCount(squad)}</td>
                </PickRow>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
