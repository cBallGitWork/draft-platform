import { useState } from "react";
import { cellClassOf, ColumnHeads } from "../../ui/ColumnHeads";
import { Loading, Panel, PanelNote } from "../../ui/Panel";
import { PickButton, PickRow } from "../../ui/PickRow";
import { PositionChip } from "../../ui/PositionChip";
import { CountBadge, subTabClasses } from "../../ui/SectionTabs";
import { figureInk } from "./figureInk";
import { GoalPanel } from "./GoalPanel";
import { PlayerStatsPanel } from "./PlayerStatsPanel";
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
  pickGoalLabel,
  playedMatchTitle,
  scorerWords,
  unplayedMatchTitle,
} from "./words";

// The picked fixture's match beside the fixtures (#3880, part of #2194; spec/07 S07.13, S07.17;
// docs/design/approved/admin-matches/1440.png): its goals, then a club's men who played, with each
// club and man marked where Sportmonks sent nothing or differs from the admin's figure; and beside it
// the picked man's stats (PlayerStatsPanel.tsx, #3881), the first marked man's until he picks another,
// or the picked goal (GoalPanel.tsx, #3967; S07.18).

type Side = PlayedMatch["sides"][number];
type Goal = PlayedMatch["goals"][number];

const MAN_FIGURES = ["minutes", "goals", "assists"] as const;

const classOfGoal = (column: keyof typeof goalColumns) => cellClassOf(column !== "winner", column === "club" || column === "winner");
const classOfMan = (column: keyof typeof manColumns) => cellClassOf(column === "position" || column === "player");

export function MatchPanel({ seam, fixtureCode }: { seam: AdminSeam; fixtureCode: number }) {
  const match = seam.useMatch(fixtureCode);
  const [picked, pickMan] = useState<number | null>(null);
  /** The goal picked, its event id: it shows beside the match in place of a man's stats. */
  const [pickedGoal, pickGoal] = useState<number | null>(null);
  if (match === undefined) return <Loading className="p-3">{loadingWords}</Loading>;
  const [home, away] = match.sides;
  const shown = shownMan(match.sides, picked);
  const goal = answerable(match.goals.find(({ eventId }) => eventId === pickedGoal));
  const pick = (playerCode: number) => {
    pickMan(playerCode);
    pickGoal(null);
  };
  const played = match.sides.some(({ men }) => men.length > 0) || match.goals.length > 0;
  if (!played) {
    return (
      <Panel title={unplayedMatchTitle(home.name, away.name)}>
        <PanelNote>{notPlayedWords}</PanelNote>
      </Panel>
    );
  }
  const clubOf = (clubCode: number | null) => match.sides.find((side) => side.clubCode === clubCode)?.name ?? noFigureWords;
  const goalsFor = (side: Side) => match.goals.filter(({ clubCode }) => clubCode === side.clubCode).length;
  const title = playedMatchTitle(home.name, goalsFor(home), goalsFor(away), away.name);
  return (
    <>
      <Panel title={title} aside={<span className="text-soft">{matchStateWords(match.state, match.locksAt)}</span>}>
        {match.goals.length > 0 && <Goals match={match} title={title} picked={goal?.eventId ?? null} pick={pickGoal} clubOf={clubOf} />}
        <Sides sides={match.sides} picked={goal === undefined ? (shown?.man.playerCode ?? null) : null} pick={pick} />
      </Panel>
      {goal !== undefined ? (
        <GoalPanel
          key={goal.eventId}
          seam={seam}
          fixtureCode={fixtureCode}
          goal={goal}
          answer={goal.answer}
          clubOf={clubOf}
          otherClub={match.sides.find(({ clubCode }) => clubCode !== goal.clubCode)?.name ?? noFigureWords}
          locked={match.state === "locked"}
        />
      ) : shown !== undefined && (
        <PlayerStatsPanel key={shown.man.playerCode} seam={seam} fixtureCode={fixtureCode} playerCode={shown.man.playerCode} name={shown.man.name} club={shown.side.name} />
      )}
    </>
  );
}

/** The man whose stats show: the one picked, or else the first marked. */
function shownMan(sides: readonly Side[], picked: number | null) {
  const all = sides.flatMap((side) => side.men.map((man) => ({ side, man })));
  return all.find(({ man }) => man.playerCode === picked) ?? all.find(({ man }) => man.noStats || man.newer);
}

/** The goal, where the admin can answer it: a scorer named and not Sportmonks' own goal (S07.18). */
function answerable(goal: Goal | undefined) {
  if (goal?.answer == null || goal.scorer === null || goal.sportmonks === null) return undefined;
  return { ...goal, answer: goal.answer, scorer: goal.scorer, sportmonks: goal.sportmonks };
}

/** The goals, each one the admin can answer a button that opens it, his answer's scorer in his ink
 *  (S07.18), and the winning goal marked (S07.11). */
function Goals({ match, title, picked, pick, clubOf }: { match: PlayedMatch; title: string; picked: number | null; pick: (eventId: number) => void; clubOf: (clubCode: number | null) => string }) {
  return (
    <table aria-label={title} className="w-full border-collapse">
      <ColumnHeads columns={goalColumns} classOf={classOfGoal} unseen={["winner"]} />
      <tbody>
        {match.goals.map((goal) => (
          <PickRow key={goal.eventId} picked={goal.eventId === picked}>
            <td className={`${classOfGoal("minute")} w-14 text-figure`}>{goal.minute}</td>
            <td className={`${classOfGoal("scorer")} font-semibold${goal.moved ? " text-overridden" : ""}`}>
              {goal.answer === null || goal.scorer === null ? (
                scorerWords(goal)
              ) : (
                <PickButton picked={goal.eventId === picked} label={pickGoalLabel(goal.scorer.name, goal.minute)} onPick={() => pick(goal.eventId)}>
                  {scorerWords(goal)}
                </PickButton>
              )}
            </td>
            <td className={classOfGoal("club")}>{clubOf(goal.clubCode)}</td>
            <td className={`${classOfGoal("winner")} text-soft`}>{goal.winner && goalColumns.winner.short}</td>
          </PickRow>
        ))}
      </tbody>
    </table>
  );
}

/** A tab for each club, its marks counted on it, and the picked club's men who played, the man whose
 *  stats show marked (`picked`). It opens on that man's club. */
function Sides({ sides, picked, pick }: { sides: readonly Side[]; picked: number | null; pick: (playerCode: number) => void }) {
  const [club, pickClub] = useState(() => Math.max(0, sides.findIndex(({ men }) => men.some(({ playerCode }) => playerCode === picked))));
  const side = sides[club];
  return (
    <>
      <span role="group" aria-label={clubTabsLabel} className="mt-3 flex">
        {sides.map((each, index) => {
          const count = each.marks.noStats + each.marks.newer;
          return (
            <button key={each.clubCode} type="button" aria-pressed={index === club} onClick={() => pickClub(index)} className={subTabClasses}>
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
            <PickRow key={man.playerCode} picked={man.playerCode === picked}>
              <td className={`${classOfMan("position")} w-14`}>{man.position === null ? noFigureWords : <PositionChip label={man.position} />}</td>
              <th scope="row" className={`${classOfMan("player")} font-semibold`}>
                <PickButton picked={man.playerCode === picked} onPick={() => pick(man.playerCode)}>
                  {man.name}
                </PickButton>
                {manMarkWords(man).map((words) => (
                  <span key={words} className="ml-2 font-normal text-event">
                    {words}
                  </span>
                ))}
              </th>
              {MAN_FIGURES.map((stat) => (
                <td key={stat} className={`${classOfMan(stat)} ${figureInk(man[stat], man.sources[stat])}`}>
                  {figureOrNone(man[stat])}
                </td>
              ))}
            </PickRow>
          ))}
        </tbody>
      </table>
    </>
  );
}
