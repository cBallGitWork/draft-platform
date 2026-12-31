// What the table and matchups screen says, in one place for Craig to change in the pull request.

import { andListWords, capitalised } from "../../convex/shared/moments";
import { FORM_RESULTS } from "../../convex/table/standings";
import { signedTenths } from "../shared/figures";
import { autoWords, failedWords, fewestTeamsWords, menuWords, pointsAgainstWords, pointsForWords, TABLE_TITLE } from "../shared/words";
import { dateWords, gameweekShort, gameweekWords } from "../shared/when/words";

export { figureWords } from "../shared/words";
export { liveWords } from "../shared/match/words";
/** The table's title, said while every team has played nothing, a gameweek begun that couldn't be
 *  scored (#287), the reader's own team for screen readers, and the league average:
 *  src/shared/words.ts, as other screens say them too. */
export { leagueAverageWords, noResultsWords, TABLE_TITLE, unscoredWords, yourTeamWords } from "../shared/words";

export const TABLE_PAGE_TITLE = "Table and matchups";
/** The league's matchups panel, named as My team's tab is (Glossary: a fixture is a Premier League
 *  match only; Craig, 18 Nov 2026). */
export const FIXTURES_TITLE = menuWords.fixtures;
export const loadingWords = "Loading the table and matchups…";

/** The table's columns: a short head, and what it stands for. */
export const columns = {
  /** No heading, as the BBC's and Sky's tables have none (Craig, 18 Nov 2026); read out in full. */
  position: { short: "", long: "Position in the table" },
  team: { short: "Team", long: "Team" },
  played: { short: "P", long: "Played" },
  won: { short: "W", long: "Won" },
  drawn: { short: "D", long: "Drawn" },
  lost: { short: "L", long: "Lost" },
  pointsFor: { short: "F", long: pointsForWords },
  pointsAgainst: { short: "A", long: pointsAgainstWords },
  difference: { short: "+/-", long: "Points difference" },
  points: { short: "Pts", long: "Points" },
  form: { short: "Form", long: `Form, last ${FORM_RESULTS} results, oldest first` },
} as const;

/** A total-points table's columns, on the Table page and League home alike: total points has no
 *  matchups to win, draw or lose. */
export const TOTAL_POINTS_COLUMNS = ["position", "team", "played", "points"] as const satisfies readonly (keyof typeof columns)[];

/** The page's title plate: its tabs, and a total-points league's title, which has no matchups (the
 *  approved total-points picture). */
export const TABLE_TABS = ["league", "scoring", "draft"] as const;
export type TableTab = (typeof TABLE_TABS)[number];
export const tableTabWords: Record<TableTab, string> = { league: "League", scoring: "Scoring", draft: "Draft" };
export const tableTabsLabel = "Table tabs";

/** The Draft tab (spec/04 S04.55, S04.71; the approved `1440-draft.png`): the plate's season
 *  switch, the board's aside, and what shows while it loads. Before the switch, when the draft was
 *  held and the gameweek it came before: "Drafted Thu 31 Dec, before GW18". */
export const draftedWords = (at: number, beforeGameweek: number | null) =>
  `Drafted ${dateWords(at)}${beforeGameweek === null ? "" : `, before ${gameweekShort(beforeGameweek)}`}`;
export const pointsSeasonHead = "Points";
export const pointsSeasonLabel = "Points from";
export const draftBoardSizeWords = (picks: number, rounds: number) => `${picks} picks, ${rounds} rounds`;
export { draftLoadingWords } from "../shared/words";

/** The draft report above the board (spec/04 S04.69 to S04.72; the approved `1440-draft.png`): the
 *  squads as drafted, their columns, the best figure of an area for screen readers, and what a
 *  squad is short of. */
export const SQUADS_TITLE = "Squads on the night";
export const squadColumns = (rounds: number) =>
  ({
    position: { short: "Pos", long: "Position by best XI points" },
    team: { short: "Team", long: "Team" },
    bestEleven: { short: "Best XI", long: "Best XI points" }, // one-home-ok: the best eleven's points here, Tactics' is its button
    keeper: { short: "Keeper", long: "Points from the best XI's keeper" },
    defence: { short: "Defence", long: "Points from the best XI's defence" },
    midfield: { short: "Midfield", long: "Points from the best XI's midfield" },
    attack: { short: "Attack", long: "Points from the best XI's attack" },
    wholeSquad: { short: `All ${rounds}`, long: `Points from all ${rounds} drafted` },
    shortOf: { short: "Short of", long: "Short of" },
  }) as const;
export const bestFigureWords = "best";
const NEED_WORDS = { centreBack: "a centre-back", fullBack: "a full-back", midfielders: "midfielders", striker: "a striker" } as const;
/** "A centre-back, midfielders"; nothing for a squad short of nothing. */
export const shortOfWords = (needs: readonly (keyof typeof NEED_WORDS)[]) => capitalised(needs.map((need) => NEED_WORDS[need]).join(", "));

/** The two lists beside the squads (S04.69): their titles, what each holds, and their columns. */
export const listedPicks = {
  steals: { title: "Steals", aside: "Went late, scoring well" },
  tooEarly: { title: "Too early", aside: "Went early, not scoring" },
} as const;
export const pickColumns = {
  position: { short: "Pos", long: "Position" },
  player: { short: "Player", long: "Player" },
  team: { short: "Team", long: "Drafted by" },
  pick: { short: "Pick", long: "Pick" },
  points: { short: "Pts", long: "Points" },
  rank: { short: "Rank", long: "Points rank among drafted players" },
} as const;
/** After a pick's slot when the draft made it: "3.03, auto". */
export const autoPickWords = `, ${autoWords}`;
export { placeWords as rankWords, slotWords } from "../shared/words";
export const TOTAL_POINTS_PAGE_TITLE = TABLE_TITLE;

/** On the table's plate: the last gameweek it counts, while none is live. */
export const afterWords = (gameweek: number) => `After ${gameweekShort(gameweek)}`;

/** Over a gameweek's league games in Matchups (the approved picture); a cup's games follow under
 *  their own head once cups are built. */
export const leagueGamesHead = tableTabWords.league;

/** The teams with a bye in a gameweek: one a game, so several when a league plays more than one. */
export const byeWords = (teamNames: readonly string[]) => `${andListWords(teamNames)} ${teamNames.length === 1 ? "has" : "have"} a bye.`;
export const fixturesListLabel = (gameweek: number) => `${gameweekWords(gameweek)}'s matchups`;
/** The Table's team override's list, in a total points league (spec/14 S14.46). */
export const overrideTeamsLabel = (gameweek: number) => `${gameweekWords(gameweek)}'s totals`;

export const tooFewTeamsWords = `No matchups until the league has ${fewestTeamsWords}.`;
export const noGameweeksWords = "No matchups. The league plays no gameweeks.";

/** A commissioner's fixture swap (spec/09, Fixture edits; the approved auto-team picture): the
 *  plate's state once a side is picked, the hint, the buttons, and each side's button for screen
 *  readers. */
export const editingWords = "Editing";
export const pickAnotherWords = "Pick a team in another game. Only this gameweek changes.";
export const saveSwapWords = "Save swap";
export { cancelWords } from "../shared/controls/words";
export const pickSideLabel = (side: string) => `Swap ${side}`;
/** What a failed swap leaves, live or in the preview. */
export const swapUnsavedOutcome = "the matchups didn't change";
export const swapFailedWords = failedWords(swapUnsavedOutcome);

/** Points for less against, signed: "+4.5", "−3.0", "0.0". */
export const differenceWords = signedTenths;
