// The match page's tests' one match (#45; spec/10, The match page): Arsenal v Chelsea, live, and
// the app opened at it. The page's tests share it across files.

import type { MatchMan, MatchPageData } from "../../../src/premierLeague/seam";
import { matchPath } from "../../../src/premierLeague/paths";
import { HOUR_MS } from "../../../convex/shared/time";
import { NO_SUB } from "../../../convex/match/matchSubs";
import { ARSENAL, CHELSEA, type PremierLeagueData } from "./premierLeague.harness";
import { manager, openApp } from "./shell.harness";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "./teams.harness";

export const FIXTURE = 2645271;

/** A man, by default owned by no team, so his points count for none, with no goal, assist or card,
 *  as the server sends him; the viewer's own while MY_TEAM_NAME owns him. */
export const man = (playerCode: number, name: string, side: MatchMan["side"], more: Partial<MatchMan> = {}): MatchMan => ({
  playerCode,
  name,
  clubNumber: null,
  position: "CM",
  side,
  started: true,
  formationPlace: null,
  played: true,
  sub: NO_SUB,
  ownerTeamName: null,
  onWaivers: false,
  mine: more.ownerTeamName === MY_TEAM_NAME,
  marks: { goals: 0, assists: 0, yellowCards: 0, redCards: 0 },
  statLine: null,
  statPoints: null,
  otherPoints: [],
  points: null,
  counts: (more.ownerTeamName ?? null) !== null,
  ...more,
});

export const MEN: MatchMan[] = [
  man(1, "Raya", "home", { position: "GK", ownerTeamName: MY_TEAM_NAME, points: 2 }),
  man(2, "Saka", "home", { ownerTeamName: THEIR_TEAM_NAME, points: 11 }),
  man(3, "Rice", "home", { ownerTeamName: MY_TEAM_NAME, points: null }),
  man(4, "Ødegaard", "home", { started: false, played: true, points: 3 }),
  man(5, "Arrizabalaga", "home", { position: "GK", started: false, played: false, ownerTeamName: MY_TEAM_NAME, points: 0, counts: false }),
  man(6, "Palmer", "away", { ownerTeamName: THEIR_TEAM_NAME, points: 7 }),
];

export const matchOf = (more: Partial<MatchPageData> = {}): MatchPageData => ({
  fixtureCode: FIXTURE,
  gameweek: 9,
  kickoff: Date.now() - HOUR_MS,
  home: ARSENAL,
  away: CHELSEA,
  score: { state: "live", homeGoals: 2, awayGoals: 1, minutes: 67 },
  men: MEN,
  scorers: { home: [], away: [] },
  pointsProblem: null,
  abandoned: false,
  pointsDelayed: false,
  provisional: true,
  teamStats: null,
  commentary: {
    kind: "read",
    lines: [
      { key: "a", text: "62' GOAL Saka, assist Ødegaard", points: "+5" },
      { key: "b", text: "KO ARS v CHE", points: null },
    ],
    delayed: false,
  },
  ...more,
});

export const openMatch = (premierLeague: PremierLeagueData, path = matchPath(FIXTURE)) => openApp(path, manager, { premierLeague });
