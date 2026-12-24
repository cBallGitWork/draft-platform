import { useState } from "react";
import { cellClassOf, ColumnHeads } from "../../ui/ColumnHeads";
import { Loading, Panel, PanelNote } from "../../ui/Panel";
import { PositionChip } from "../../ui/PositionChip";
import { CountBadge, subTabClasses } from "../../ui/SectionTabs";
import type { AdminSeam, PlayedMatch } from "../seam";
import { loadingWords } from "../words";
import {
  clubTabsLabel,
  figureOrNone,
  goalColumns,
  manColumns,
  manMarkWords,
  matchStateWords,
  noFigureWords,
  notPlayedWords,
  playedMatchTitle,
  scorerWords,
  unplayedMatchTitle,
} from "./words";

// The picked fixture's match beside the fixtures (#3880, part of #2194; spec/07 S07.13, S07.17;
// docs/design/approved/admin-matches/1440.png): its goals, then a club's men who played, with each
// club and man marked where Sportmonks sent nothing or differs from the admin's figure.

type Side = PlayedMatch["sides"][number];

const classOfGoal = (column: keyof typeof goalColumns) => cellClassOf(true, column === "club");
const classOfMan = (column: keyof typeof manColumns) => cellClassOf(column === "position" || column === "player");

export function MatchPanel({ seam, fixtureCode }: { seam: AdminSeam; fixtureCode: number }) {
  const match = seam.useMatch(fixtureCode);
  if (match === undefined) return <Loading className="p-3">{loadingWords}</Loading>;
  const [home, away] = match.sides;
  const played = match.sides.some(({ men }) => men.length > 0) || match.goals.length > 0;
  if (!played) {
    return (
      <Panel title={unplayedMatchTitle(home.name, away.name)}>
        <PanelNote>{notPlayedWords}</PanelNote>
      </Panel>
    );
  }
  const goalsFor = (side: Side) => match.goals.filter(({ clubCode }) => clubCode === side.clubCode).length;
  const title = playedMatchTitle(home.name, goalsFor(home), goalsFor(away), away.name);
  return (
    <Panel title={title} aside={<span className="text-soft">{matchStateWords(match.state, match.locksAt)}</span>}>
      {match.goals.length > 0 && <Goals match={match} title={title} />}
      <Sides sides={match.sides} />
    </Panel>
  );
}

function Goals({ match, title }: { match: PlayedMatch; title: string }) {
  const clubName = (clubCode: number | null) => match.sides.find((side) => side.clubCode === clubCode)?.name ?? noFigureWords;
  return (
    <table aria-label={title} className="w-full border-collapse">
      <ColumnHeads columns={goalColumns} classOf={classOfGoal} />
      <tbody>
        {match.goals.map((goal) => (
          <tr key={goal.eventId} className="h-row border-t border-panel-rule">
            <td className={`${classOfGoal("minute")} w-14 text-figure`}>{goal.minute}</td>
            <td className={`${classOfGoal("scorer")} font-semibold`}>{scorerWords(goal)}</td>
            <td className={classOfGoal("club")}>{clubName(goal.clubCode)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A tab for each club, its marks counted on it, and the picked club's men who played. */
function Sides({ sides }: { sides: readonly Side[] }) {
  const [picked, pick] = useState(0);
  const side = sides[picked];
  return (
    <>
      <span role="group" aria-label={clubTabsLabel} className="mt-3 flex">
        {sides.map((each, index) => {
          const count = each.marks.noStats + each.marks.newer;
          return (
            <button key={each.clubCode} type="button" aria-pressed={index === picked} onClick={() => pick(index)} className={subTabClasses}>
              {each.name}
              {count > 0 && <CountBadge>{count}</CountBadge>}
            </button>
          );
        })}
      </span>
      <table aria-label={side.name} className="w-full border-collapse">
        <ColumnHeads columns={manColumns} classOf={classOfMan} />
        <tbody>
          {side.men.map((man) => (
            <tr key={man.playerCode} className="h-row border-t border-panel-rule">
              <td className={`${classOfMan("position")} w-14`}>{man.position === null ? noFigureWords : <PositionChip label={man.position} />}</td>
              <th scope="row" className={`${classOfMan("player")} font-semibold`}>
                {man.name}
                {manMarkWords(man).map((words) => (
                  <span key={words} className="ml-2 font-normal text-event">
                    {words}
                  </span>
                ))}
              </th>
              <td className={`${classOfMan("minutes")} text-figure`}>{figureOrNone(man.minutes)}</td>
              <td className={classOfMan("goals")}>{figureOrNone(man.goals)}</td>
              <td className={classOfMan("assists")}>{figureOrNone(man.assists)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
