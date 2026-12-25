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
import { gameNumberAt, gameScore } from "../../convex/table/teamGames";
import { FIRST_RULES } from "../../convex/rules/firstRules";
import { previewLatestMail, previewMail } from "../mail/preview";
import { previewSquad, previewStarterCodes } from "../myTeam/tactics/preview";
import { previewClub, previewGameweek, previewTeamNames } from "../shared/preview";
import { starterOnContinueWords } from "../shared/words";
import { previewLeagueTable, previewScored } from "../table/preview";
import { previewIdOf, previewOpponent, previewOpponentOf, previewSchedule, previewSeason } from "../shared/previewDraw";
import { previewMatchdayLines } from "../matchup/preview";
import { previewDraftStartedAt } from "../draft/preview";
import { previewSeasonOf } from "../playerCard/preview";
import { RECAP_PLAYERS } from "../../convex/home/recapWords";
import { previewPlayers, previewRivals } from "../scouting/preview";
import { playsIn, previewClubMatch, previewGameweekMatches } from "../competition/preview";
import { flaggedStartersAt } from "../../convex/home/homeAt";
import type { Id } from "../../convex/_generated/dataModel";
import { firstRunFrom, ukMonthStart } from "../../convex/waivers/waiverTimes";
import type { CalendarEvent, CalendarMonth, HomeSeam, LeagueHome, LeagueNews, NewsAsked, NewsMove, NewsPlayer, RunLeagueJobs } from "./seam";

/** The men the News tab's moves name whom no other preview screen lists, with their positions and
 *  clubs; made-up moves, so they are on no team's list. */
const MOVED_MEN: Record<string, readonly [number, NonNullable<NewsPlayer["position"]>, Parameters<typeof previewClub>[0]]> = {
  "Strand Larsen": [9001, "ST", "WOL"],
  Neto: [9002, "W", "CHE"],
  Ouattara: [9003, "W", "BRE"],
  Kudus: [9004, "W", "TOT"],
  Livramento: [9005, "FB", "NEW"],
  Konsa: [9006, "CB", "AVL"],
  "Calvert-Lewin": [9007, "ST", "LEE"],
  Kamara: [9008, "CDM", "AVL"],
  Wissa: [9009, "ST", "NEW"],
  Minteh: [9010, "W", "BHA"],
  Eze: [9011, "CAM", "ARS"],
};
/** A man in a move, as Scouting's list has him, or MOVED_MEN. */
function moved(name: string): NewsPlayer {
  const listed = previewPlayers.find((player) => player.name === name);
  if (listed !== undefined) return { playerCode: listed.code, playerName: name, position: listed.positions[0], club: listed.club };
  const [playerCode, position, club] = MOVED_MEN[name];
  return { playerCode, playerName: name, position, club: previewClub(club) };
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
const gameweekAt = moveGameweekOf({}, new Map(schedule.map(({ gameweek }) => [gameweek, deadlineOf(gameweek)])));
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
/** The same scores, as the head-to-heads read them. */
const sides = new Map([...scores].map(([gameweek, teams]) => [gameweek, new Map([...teams].map(([team, points]) => [team, { points, provisional: provisional.includes(team) }]))]));
const current = thisGameweekOf(schedule, deadlineOf, Date.now())!;
const deadline = deadlineOf(current.gameweek);
const following = schedule.find(({ gameweek }) => gameweek > current.gameweek);
const nextDeadline = following === undefined ? null : { gameweek: following.gameweek, deadline: deadlineOf(following.gameweek) };

/** The reader's own panels (#1976): Tactics' squad, who of it is flagged and its lineup, made-up claims, and
 *  Football's matches this gameweek with one of his players or his opponent's, Scouting's, by the
 *  server's rule (yourGameweek.ts; #2450, #2455). */
const newsLines = previewSquad.map(({ playerCode, name, availability, availabilityReason, noGame, oneBookingAway }) => ({ playerCode, name, availability, availabilityReason, noGame, oneBookingAway }));
/** Its flagged first, then those with no game, then those one booking from a ban, as the server's (S12.61, S12.63). */
const squadNews = [
  ...newsLines.filter(({ availability }) => availability !== "available"),
  ...newsLines.filter(({ noGame }) => noGame),
  ...newsLines.filter(({ availability, noGame, oneBookingAway }) => availability === "available" && !noGame && oneBookingAway !== null),
];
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
  lineup: { set: true, flagged: flaggedNow },
  waiverRuns: FIRST_RULES.waivers.runs,
  laterWaiverRuns: [],
  deadlines: [],
  runState: { underWay: [], lastEnded: null, ranAt: null, earlierRuns: [], timed: true },
  claims: 2,
  premierLeague,
};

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
  // A matchday open, its lines the matchup's as Football's gameweek stands (#2466).
  matchday: { gameweek: current.gameweek, commentary: previewMatchdayLines(current.gameweek) },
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
    mine: teamId === MINE,
  })),
  teams: previewTeamNames.length,
  squadMoves: [
    { ...madeAgo(2 * HOUR_MS), kind: "playerAssigned", playerName: "Saka", teamName: MINE, fromTeamName: null },
    TRADED,
    { ...madeAgo(DAY_MS), kind: "playerMoved", playerName: "Reijnders", teamName: previewRivals[0], fromTeamName: "Haaland Oates" },
    { ...madeAgo(3 * DAY_MS), kind: "playerReleased", playerName: "Minteh", teamName: "Expected Toulouse", fromTeamName: null },
  ],
  pinnedLetter: {
    at: Date.now() - 5 * HOUR_MS,
    from: "commish@example.com",
    subject: "The trophy is up for grabs",
    body: "Last season's winner keeps it on his mantelpiece.\nFirst to the top by Christmas gets a pint from me.",
  },
  recap: {
    gameweek: SCORED,
    writtenAt: Date.now() - 2 * DAY_MS,
    changedTeamId: null,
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
const newsMove = (hoursAgo: number, kind: PlayerNewsMove["kind"], team: string, joined: string | null, left: string | null, rest: Partial<PlayerNewsMove> = {}): NewsMove => {
  const made = madeAgo(hoursAgo * HOUR_MS);
  const player = (name: string | null) => (name === null ? null : moved(name));
  return { ...made, filed: made.at, kind, teamId: previewIdOf(team), teamName: team, joined: player(joined), left: player(left), toWaivers: null, fromTeamId: null, fromTeamName: null, ...rest };
};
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
const NEWS_MOVES: NewsMove[] = [
  newsMove(3, "playerDropped", "Kroos Control", null, "Kudus", { toWaivers: true }),
  TRADE,
  newsMove(20, "playerClaimed", MINE, "Mbeumo", "Livramento", { toWaivers: true }),
  newsMove(30, "playerMoved", "Haaland Oates", "Konsa", null, { fromTeamId: previewIdOf(MINE), fromTeamName: MINE }),
  newsMove(50, "playerPickedUp", "Lingard Franca", "Calvert-Lewin", "Kamara", { toWaivers: false }),
  newsMove(70, "playerAssigned", "Team 5", "Wissa", null),
  newsMove(90, "playerReleased", "Expected Toulouse", null, "Minteh"),
];
const OLDER_NEWS: NewsMove[] = [newsMove(200, "playerDrafted", "Dinamo Kiev Leave", "Eze", null), newsMove(220, "playerDrafted", MINE, "Saka", null)];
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

/** The Calendar's month: each used gameweek's deadline, the draft room preview's live draft (#2993)
 *  and the first rules' waiver runs. */
function calendarMonth({ year, month }: CalendarMonth): CalendarEvent[] {
  const [from, to] = [ukMonthStart(year, month), ukMonthStart(year, month + 1)];
  const deadlines = previewSeason.gameweeks.map((gameweek) => ({ kind: "deadline" as const, at: previewSeason.deadlineOf(gameweek), gameweek }));
  const draft = { kind: "draft" as const, at: previewDraftStartedAt };
  const runs: CalendarEvent[] = [];
  for (let at = firstRunFrom(FIRST_RULES.waivers.runs, from); at !== null && at < to; at = firstRunFrom(FIRST_RULES.waivers.runs, at + 1)) runs.push({ kind: "waiverRun", at });
  return [...[...deadlines, draft].filter(({ at }) => at >= from && at < to), ...runs].sort((one, other) => one.at - other.at);
}

/** What the Pro League's commissioner has to do, made up, its join request and trade those the
 *  Invites and Trades previews hold. */
const runLeagueJobs: RunLeagueJobs = { joinRequests: 1, joinRequestsCut: false, noLineup: 3, draftOrderNotSet: false, tradesToVeto: 1, noManager: ["Team 5"] };

export const previewHome: HomeSeam = {
  useGameweek: () => current.gameweek,
  useRunLeagueJobs: () => runLeagueJobs,
  useCalendarMonth: (_, month) => calendarMonth(month),
  useLeagueHome: () => home,
  useFlaggedStarters: () => home.yours?.lineup?.flagged,
  useLatestMail: () => previewLatestMail,
  useAskToRun: () => previewMail.askToBeCommissioner,
  useRecap: (_, gameweek) => (gameweek === undefined || gameweek === SCORED ? home.recap : null),
  useLeagueNews: (_, { before, teamId, kind }) => {
    const page = news(before);
    return { ...page, moves: page.moves.filter((move) => (teamId === null || namesTeam(move, teamId)) && (kind === null || move.kind === kind)) };
  },
};
