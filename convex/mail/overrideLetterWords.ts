import { figureWords } from "../shared/numberWords";
import type { LeagueEvent } from "../schema";
import type { Words } from "./letterShape";

// What a score override's Mail letters say (spec/14, Changes and corrections; #32, #903): split
// from letterWords.ts, which writes the rest and calls this for an override's letter.

type OverrideEvent = Extract<LeagueEvent, { kind: "pointsOverridden" | "pointsOverrideRemoved" | "teamPointsOverridden" }>;
type PlayerOverrideEvent = Extract<LeagueEvent, { kind: "pointsOverridden" | "pointsOverrideRemoved" }>;

/** The letter an override, or its removal, files to the whole league, naming `who` did it. */
export function overrideLetterWords(event: OverrideEvent, who: string): Words {
  switch (event.kind) {
    case "pointsOverridden":
      return { subject: `${event.playerName}'s points in ${event.matchName} were overridden`, body: overriddenBody(event, who) };
    case "pointsOverrideRemoved":
      return { subject: `${event.playerName}'s override in ${event.matchName} was removed`, body: overrideRemovedBody(event, who) };
    case "teamPointsOverridden":
      return teamOverriddenWords(event, who);
  }
}

/** "Ann overrode Saka's points in Arsenal v Chelsea, gameweek 6, from 2 to 8. Why: a goal the
 *  feed gave to Rice. / Lions now have 61 in gameweek 6, not 55." */
function overriddenBody(event: Extract<LeagueEvent, { kind: "pointsOverridden" }>, who: string): string {
  const { playerName, matchName, gameweek, from, to, reason } = event;
  const change = from === null ? `to ${figureWords(to)}` : `from ${figureWords(from)} to ${figureWords(to)}`;
  return `${who} overrode ${playerName}'s points in ${matchName}, gameweek ${gameweek}, ${change}. Why: ${reason}\n\n${movedTotals(event)}`;
}

/** "Ann removed the override on Saka's points in Arsenal v Chelsea, gameweek 6. They go from 8
 *  back to 2, as scored. / Lions now have 55 in gameweek 6, not 61." */
function overrideRemovedBody(event: Extract<LeagueEvent, { kind: "pointsOverrideRemoved" }>, who: string): string {
  const { playerName, matchName, gameweek, from, to } = event;
  const change = to === null ? `The override to ${figureWords(from)} no longer stands` : `They go from ${figureWords(from)} back to ${figureWords(to)}, as scored`;
  return `${who} removed the override on ${playerName}'s points in ${matchName}, gameweek ${gameweek}. ${change}.\n\n${movedTotals(event)}`;
}

/** Each team whose gameweek total a player's override moved, and each counting him whose own
 *  total stands over it (S14.4), else why none moved: he counted but his points didn't change, or
 *  no line-up counted him, all a letter filed before #4645 can say. */
function movedTotals({ teams, gameweek, standing = [], counted }: PlayerOverrideEvent): string {
  const lines = [
    ...teams.map((team) => `${team.teamName} now have ${figureWords(team.to)} in gameweek ${gameweek}, not ${figureWords(team.from)}.`),
    ...standing.map((team) => `${team.teamName} stay on ${figureWords(team.total)} in gameweek ${gameweek}, as their total is overridden.`),
  ];
  if (lines.length > 0) return lines.join("\n");
  return counted === true ? "No team's total changed." : "No team's total changed, as no line-up counted him.";
}

/** "Ann overrode Lions' total in gameweek 6, from 54 to 60. Why: ..." or, on its removal, "Ann
 *  removed the override on Lions' total in gameweek 6. It goes from 60 back to 54, as scored." */
function teamOverriddenWords({ teamName, gameweek, from, to, reason }: Extract<LeagueEvent, { kind: "teamPointsOverridden" }>, who: string): Words {
  const fromFigure = figureWords(from);
  const toFigure = figureWords(to);
  return reason === null
    ? {
        subject: `${teamName}'s override in gameweek ${gameweek} was removed`,
        body: `${who} removed the override on ${teamName}'s total in gameweek ${gameweek}. It goes from ${fromFigure} back to ${toFigure}, as scored.`,
      }
    : {
        subject: `${teamName}'s total in gameweek ${gameweek} was overridden`,
        body: `${who} overrode ${teamName}'s total in gameweek ${gameweek}, from ${fromFigure} to ${toFigure}. Why: ${reason}`,
      };
}
