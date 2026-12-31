// League home in the preview (src/app/preview.ts): the Pro League's nine teams, its table, fixtures
// and scores the table preview's (src/table/preview.ts) so the two screens agree, the server's own
// rules picking this gameweek (nextGameweek.ts) and the rows (glance.ts), its head-to-heads scored, a
// matchday open with the matchup's Vidiprinter lines, a pinned letter, a few squad moves, the News
// tab's two pages of them and the last finished gameweek's recap, its men's points their cards'.
// Made up.

import { moveGameweekOf, shownRows } from "../../convex/home/glance";
import { thisGameweekOf } from "../../convex/gameweeks/nextGameweek";
import { gameModeOf } from "../../convex/rules/gameMode";
import { DAY_MS, HOUR_MS } from "../../convex/shared/time";
import { namedFixture } from "../../convex/table/roundRobin";
import { formOf, teamsInGameweek } from "../../convex/table/standings";
import { formLiveOf, gameNumberAt, gameScore } from "../../convex/table/teamGames";
import { previewMail, usePreviewLatestMail } from "../mail/preview";
import { previewSquad, previewStarterCodes } from "../myTeam/tactics/preview";
import { previewPendingClaims, previewWaiverRuns } from "../myTeam/claims/preview";
import { previewTransactions } from "../myTeam/preview";
import { previewGameweek, previewTeamNames } from "../shared/preview";
import { starterOnContinueWords } from "../shared/words";
import { previewLeagueTable, previewScored } from "../table/preview";
import { previewIdOf, previewLeagueDraftAt, previewOpponent, previewOpponentOf, previewSchedule, previewSeason } from "../shared/previewDraw";
import { previewMatchdayLines } from "../matchup/preview";
import type { HomeCommentary } from "../../convex/matchup/matchupShape";
import { previewSeasonOf } from "../playerCard/preview";
import { RECAP_PLAYERS } from "../../convex/home/recapWords";
import { inNewsOrder } from "../../convex/home/squadNewsOrder";
import { previewPlayers, previewRivals } from "../scouting/preview";
import { previewManOf } from "../scouting/movedMen/preview";
import { playsIn, previewClubMatch, previewGameweekMatches } from "../competition/preview";
import { flaggedStartersAt } from "../../convex/home/homeAt";
import type { Id } from "../../convex/_generated/dataModel";
import { firstRunFrom, ukMonthStart } from "../../convex/waivers/waiverTimes";
import type { CalendarEvent, CalendarMonth, HomeSeam, LeagueHome, LeagueNews, NewsAsked, NewsMove, NewsPlayer, RunLeagueJobs } from "./seam";

/** A man in a move, the one man by his name on every preview screen (#4242). */
function moved(name: string): NewsPlayer {
  const { code, positions, club } = previewManOf(name);
  return { playerCode: code, playerName: name, position: positions[0]!, club };
}

const [MINE] = previewTeamNames;
/** The gameweek whose recap the preview has: the last one over, the one before Football's live
 *  gameweek (#2466). */
const SCORED = previewGameweek - 1;
export const PREVIEW_RECAP_GAMEWEEK = SCORED;

/** The table preview's fixtures and scores, so League home and the table agree (#1969). */
const schedule = previewSchedule;
const { scores, provisional, deadlineOf } = previewScored;
/** A move made `ago`, with the gameweek it was for, by the server's rule. */
const gameweekAt = moveGameweekOf(new Map(schedule.map(({ gameweek }) => [gameweek, deadlineOf(gameweek)])));
function madeAgo(ago: number) {
  const at = Date.now() - ago;
  return { at, gameweek: gameweekAt(at) };
}

/** A trade that went through (#1491): Lingard Franca's Strand Larsen for Expected Toulouse's Neto
 *  and Ouattara, none of them a man another screen places, made up. */
const TRADED = {
  ...madeAgo(10 * HOUR_MS),
  kind: "tradeMade",
  fromTeamName: "Lingard Franca",
  toTeamName: "Expected Toulouse",
  gives: { players: [moved("Strand Larsen")], picks: [] },
  gets: {
    players: [moved("Neto"), moved("Ouattara")],
    picks: [],
  },
} satisfies LeagueHome["squadMoves"][number];

/** The preview league plays head-to-head. */
const mode = gameModeOf({ format: "headToHead" });
const form = formOf(mode, previewTeamNames, schedule, scores);
/** The same scores, as the head-to-heads read them: only the latest gameweek's may still move, as
 *  the table preview's (drawnTable.ts). */
const latest = Math.max(...scores.keys());
const sides = new Map(
  [...scores].map(([gameweek, teams]) => [gameweek, new Map([...teams].map(([team, points]) => [team, { points, provisional: gameweek === latest && provisional.includes(team) }]))]),
);
const current = thisGameweekOf(schedule, deadlineOf, Date.now())!;
const deadline = deadlineOf(current.gameweek);
const following = schedule.find(({ gameweek }) => gameweek > current.gameweek);
const nextDeadline = following === undefined ? null : { gameweek: following.gameweek, deadline: deadlineOf(following.gameweek) };

/** The reader's own panels (#1976): Tactics' squad, who of it is flagged and its lineup, made-up claims, and
 *  Football's matches this gameweek with one of his players or his opponent's, Scouting's, by the
 *  server's rule (yourGameweek.ts; #2450, #2455). */
const newsLines = previewSquad.map(({ playerCode, name, availability, availabilityReason, sidelineKind, noGame, oneBookingAway }) => ({ playerCode, name, gone: false, availability, availabilityReason, sidelineKind, noGame, oneBookingAway }));
const squadNews = inNewsOrder(newsLines);
const startersOf = new Set(previewStarterCodes);
/** Its flagged starters, each with his club's Football match this gameweek, which leaves him out of
 *  Your lineup once it has kicked off, as the server's (#2466). */
const flaggedStarters = previewSquad.flatMap(({ playerCode, name, clubCode, availability }) =>
  availability === "available" || !startersOf.has(playerCode) ? [] : [{ playerCode, name, availability, kickoff: previewClubMatch(current.gameweek, clubCode)?.kickoff ?? null }],
);
const flaggedNow = flaggedStartersAt(flaggedStarters, Date.now());
/** The first of them as the top bar names him; null with none. */
export const previewStarterNeedingYou = flaggedNow.length > 0 ? starterOnContinueWords(flaggedNow[0]) : null;
const theirs = previewPlayers.filter(({ ownerTeamName }) => ownerTeamName === previewOpponent);
const premierLeague = previewGameweekMatches(current.gameweek)
  .map(({ fixtureCode, kickoff, home, away, score }) => ({
    fixtureCode,
    kickoff,
    home,
    away,
    you: previewSquad.filter(({ clubCode }) => playsIn(clubCode, { home, away })).map(({ playerCode, name }) => ({ playerCode, name })),
    them: theirs.filter(({ club }) => playsIn(club.code, { home, away })).map(({ code, name }) => ({ playerCode: code, name })),
    score,
  }))
  .filter(({ you, them }) => you.length > 0 || them.length > 0)
  .toSorted((one, other) => (one.kickoff ?? 0) - (other.kickoff ?? 0));
const yours: LeagueHome["yours"] = {
  squadNews,
  lineup: { gameweek: current.gameweek, set: true, starting: previewStarterCodes.length, flagged: flaggedNow, lastKickoff: null },
  waiverRuns: previewWaiverRuns,
  laterWaiverRuns: [],
  deadlines: [],
  runState: { underWay: [], lastEnded: null, ranAt: null, earlierRuns: [], timed: true },
  claims: previewPendingClaims,
  premierLeague,
};

const movingPoints = (commentary: HomeCommentary): HomeCommentary => (commentary.kind === "read" ? { ...commentary, lines: commentary.lines.filter(({ points }) => points !== null) } : commentary);

const home: LeagueHome = {
  format: "headToHead",
  stage: { kind: "season", gameweek: current.gameweek },
  thisGameweek: {
    gameweek: current.gameweek,
    fixtures: current.fixtures.map((each, index) => {
      const scored = sides.get(current.gameweek);
      const score = scored === undefined ? null : gameScore(teamsInGameweek(current), scored, current.gameweek, each.team, each.opponent);
      return { teamId: previewIdOf(each.team), game: gameNumberAt(current.fixtures, index), ...namedFixture(each, (name) => name), points: score };
    }),
    byes: current.byes,
  },
  deadline,
  nextDeadline,
  yours,
  // A matchday open, its lines the matchup's as Football's gameweek stands (#2466), only those that
  // move a man's points, as the server's (table/liveScores.ts): its goals, each naming his scorer (#4245).
  matchday: { gameweek: current.gameweek, commentary: movingPoints(previewMatchdayLines(current.gameweek)) },
  table: shownRows(
    previewLeagueTable.table.map(({ teamName, ...row }) => ({ ...row, teamId: teamName })),
    MINE,
  ).map(({ teamId, position, played, won, drawn, lost, points }) => ({
    position,
    teamId: previewIdOf(teamId),
    teamName: teamId,
    played,
    won,
    drawn,
    lost,
    points,
    form: form.get(teamId)!,
    formLive: formLiveOf(schedule, sides, teamId),
    mine: teamId === MINE,
  })),
  teams: previewTeamNames.length,
  squadMoves: [
    TRADED,
    { ...madeAgo(DAY_MS), kind: "playerMoved", playerName: "Reijnders", teamName: previewRivals[0], fromTeamName: "Haaland Oates" },
    { ...madeAgo(3 * DAY_MS), kind: "playerReleased", playerName: "Minteh", teamName: "Expected Toulouse", fromTeamName: null },
  ],
  pinnedLetter: {
    at: Date.now() - 5 * HOUR_MS,
    subject: "The trophy is up for grabs",
    body: "Last season's winner keeps it on his mantelpiece.\nFirst to the top by Christmas gets a pint from me.",
  },
  recap: {
    gameweek: SCORED,
    writtenAt: Date.now() - 2 * DAY_MS,
    changedTeamId: null,
    hasMatchups: mode.hasMatchups,
    text: recapText(),
  },
  // The Pro League has a commissioner, so no one asks to be it.
  askToRun: null,
};

/** The recap's words, its men's points their cards' in the gameweek (#2466): the manager's three
 *  top starters, and his opponent's man who scored least. The bench line is made up. */
function recapText(): string {
  const opponent = previewOpponentOf(SCORED) ?? previewOpponent;
  const pointsOf = (codes: readonly { code: number; name: string }[]) =>
    codes.flatMap(({ code, name }) => {
      const points = previewSeasonOf(code).pointsIn(SCORED);
      return points === null ? [] : [{ name, points }];
    });
  const mine = pointsOf(previewSquad.filter(({ playerCode }) => startersOf.has(playerCode)).map(({ playerCode, name }) => ({ code: playerCode, name }))).toSorted((one, other) => other.points - one.points);
  const [lowest] = pointsOf(previewPlayers.filter(({ ownerTeamName }) => ownerTeamName === opponent)).toSorted((one, other) => one.points - other.points);
  const [top, ...next] = mine.slice(0, RECAP_PLAYERS);
  const ahead = next.map(({ name, points }) => `${name}'s ${points}`).join(" and ");
  return [
    `${MINE} met ${opponent} in the game of Gameweek ${SCORED}.`,
    top === undefined ? null : `${top.name} led the performers with ${top.points} for ${MINE}${ahead === "" ? "" : `, ahead of ${ahead}`}.`,
    lowest === undefined ? null : `${lowest.name} managed only ${lowest.points} for ${opponent}.`,
    "Expected Toulouse left 14 on the bench, the most of anyone.",
  ]
    .filter((sentence) => sentence !== null)
    .join(" ");
}

/** The News tab's moves (#1356), made up: a page of the newest, and one older page behind it. */
type PlayerNewsMove = Exclude<NewsMove, { kind: "tradeMade" }>;
const hoursAgo = (hours: number) => Date.now() - hours * HOUR_MS;
const newsMove = (at: number, kind: PlayerNewsMove["kind"], team: string, joined: string | null, left: string | null, rest: Partial<PlayerNewsMove> = {}): NewsMove => {
  const player = (name: string | null) => (name === null ? null : moved(name));
  return { at, gameweek: gameweekAt(at), filed: at, kind, teamId: previewIdOf(team), teamName: team, joined: player(joined), left: player(left), toWaivers: null, gone: false, fromTeamId: null, fromTeamName: null, ...rest };
};
/** His own team's moves, Signings' (../myTeam/preview.ts), so the two tell one story (#4242); a
 *  trade of picks alone is older than News' pages. */
const signingsNews = previewTransactions.flatMap((move): NewsMove[] => {
  const dropped = "dropped" in move ? (move.dropped?.playerName ?? null) : null;
  const side = (players: readonly { playerName: string }[]) => ({ players: players.map(({ playerName }) => moved(playerName)), picks: [] });
  switch (move.kind) {
    case "traded": {
      const [at, other] = [move.at, move.otherTeamName!];
      const trade = { at, gameweek: gameweekAt(at), filed: at, kind: "tradeMade" as const, gives: side(move.out.players), gets: side(move.in.players), teamName: MINE, otherTeamName: other };
      return move.out.players.length === 0 ? [] : [{ ...trade, teamId: previewIdOf(MINE), otherTeamId: previewIdOf(other) }];
    }
    case "claimed":
      return [newsMove(move.at, "playerClaimed", MINE, move.playerName, dropped, { toWaivers: true })];
    case "pickedUp":
      return [newsMove(move.at, "playerPickedUp", MINE, move.playerName, dropped, { toWaivers: false })];
    case "dropped":
      return [newsMove(move.at, "playerDropped", MINE, null, move.playerName, { toWaivers: true })];
    case "assigned":
      return [newsMove(move.at, "playerAssigned", MINE, move.playerName, null)];
    case "movedOut":
      return [newsMove(move.at, "playerMoved", move.otherTeamName!, move.playerName, null, { fromTeamId: previewIdOf(MINE), fromTeamName: MINE })];
    default:
      return [];
  }
});
const TRADE: NewsMove = {
  at: TRADED.at,
  gameweek: TRADED.gameweek,
  filed: TRADED.at,
  kind: TRADED.kind,
  gives: TRADED.gives,
  gets: TRADED.gets,
  teamId: previewIdOf(TRADED.fromTeamName),
  teamName: TRADED.fromTeamName,
  otherTeamId: previewIdOf(TRADED.toTeamName),
  otherTeamName: TRADED.toTeamName,
};
const namesTeam = (move: NewsMove, teamId: Id<"teams">) => move.teamId === teamId || (move.kind === "tradeMade" ? move.otherTeamId : move.fromTeamId) === teamId;
/** The newest page, newest first, as the server sends it. */
const NEWS_MOVES: NewsMove[] = [
  newsMove(hoursAgo(3), "playerDropped", "Kroos Control", null, "Kudus", { toWaivers: true }),
  TRADE,
  newsMove(hoursAgo(70), "playerAssigned", "Team 5", "Wissa", null),
  newsMove(hoursAgo(90), "playerReleased", "Expected Toulouse", null, "Minteh"),
  ...signingsNews,
].toSorted((one, other) => other.at - one.at);
const OLDER_NEWS: NewsMove[] = [newsMove(hoursAgo(200), "playerDrafted", "Dinamo Kiev Leave", "Eze", null), newsMove(hoursAgo(220), "playerDrafted", MINE, "Saka", null)];
const news = (before: NewsAsked["before"]): LeagueNews => {
  const moves = before === null ? NEWS_MOVES : OLDER_NEWS;
  const last = moves.at(-1)!;
  return {
    moves,
    older: before === null ? { at: last.at, filed: last.filed } : null,
    teams: previewTeamNames.map((team) => ({ teamId: previewIdOf(team), teamName: team })),
    pinnedLetter: home.pinnedLetter,
  };
};

/** The Calendar's month: each used gameweek's deadline, the league's draft before its season
 *  (#2993) and the first rules' waiver runs. */
function calendarMonth({ year, month }: CalendarMonth): CalendarEvent[] {
  const [from, to] = [ukMonthStart(year, month), ukMonthStart(year, month + 1)];
  const deadlines = previewSeason.gameweeks.map((gameweek) => ({ kind: "deadline" as const, at: previewSeason.deadlineOf(gameweek), gameweek }));
  const draft = { kind: "draft" as const, at: previewLeagueDraftAt };
  const runs: CalendarEvent[] = [];
  for (let at = firstRunFrom(previewWaiverRuns, from); at !== null && at < to; at = firstRunFrom(previewWaiverRuns, at + 1)) runs.push({ kind: "waiverRun", at });
  return [...[...deadlines, draft].filter(({ at }) => at >= from && at < to), ...runs].sort((one, other) => one.at - other.at);
}

/** What the Pro League's commissioner has to do, made up, its join request and trade those the
 *  Invites and Trades previews hold. */
const runLeagueJobs: RunLeagueJobs = { joinRequests: 1, joinRequestsCut: false, noLineup: 3, draftOrderNotSet: false, tradesToReview: 1, noManager: ["Team 5"] };

export const previewHome: HomeSeam = {
  useGameweek: () => current.gameweek,
  useRunLeagueJobs: () => runLeagueJobs,
  useCalendarMonth: (_, month) => calendarMonth(month),
  useLeagueHome: () => home,
  useFlaggedStarters: () => home.yours?.lineup?.flagged,
  useLatestMail: usePreviewLatestMail,
  useAskToRun: () => previewMail.askToBeCommissioner,
  useRecap: (_, gameweek) => (gameweek === undefined || gameweek === SCORED ? home.recap : null),
  useLeagueNews: (_, { before, teamId, kind }) => {
    const page = news(before);
    return { ...page, moves: page.moves.filter((move) => (teamId === null || namesTeam(move, teamId)) && (kind === null || move.kind === kind)) };
  },
};
