// League home's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { CalendarEvent, HomeSeam, LeagueHome, LeagueNews, NewsAsked, NewsMove, NewsPlayer, Recap, RunLeagueJobs } from "../../../src/home/seam";
import type { LatestMail } from "../../../src/myTeam/squad/seam";
import { NO_MAIL } from "./myTeam.harness";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "./teams.harness";

type Row = LeagueHome["table"][number];

/** A row of league home's table, at `position`, played nothing unless `rest` says. */
export const homeRow = (position: number, teamName: string, rest: Partial<Row> = {}): Row => ({
  position,
  teamId: `team-${position}` as Id<"teams">,
  teamName,
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  points: 0,
  form: [],
  formLive: [],
  mine: false,
  ...rest,
});

/** A head-to-head of `team` against `opponent`, null for the league's average, unscored unless
 *  `points` says (final unless it says live), and the team's first game in the gameweek unless
 *  `game` says. */
export const homeFixture = (
  team: string,
  opponent: string | null,
  points: { team: number; opponent: number; provisional?: boolean } | null = null,
  game = 1,
) => ({
  teamId: `team-${team}` as Id<"teams">,
  game,
  team,
  opponent,
  points: points && { provisional: false, ...points },
});

/** The reader's own panels with nothing in them: no news, no lineup saved, no waiver runs or claims,
 *  and none of his players or his opponent's playing. */
export const quietYours: NonNullable<LeagueHome["yours"]> = { squadNews: [], lineup: { gameweek: 1, set: false, starting: 0, flagged: [], lastKickoff: null }, waiverRuns: [], laterWaiverRuns: [], deadlines: [], runState: { underWay: [], lastEnded: null, ranAt: null, earlierRuns: [], timed: true }, claims: 0, premierLeague: [] };

/** One man named under a Premier League match or in a Vidiprinter line, by his code. */
export const man = (playerCode: number, name: string) => ({ playerCode, name });

/** Two teams in gameweek 1, nothing scored, moved or written, no matchday open, no deadline yet:
 *  what league home holds by default. */
export const quietHome: LeagueHome = {
  format: "headToHead",
  stage: { kind: "season", gameweek: 1 },
  thisGameweek: { gameweek: 1, fixtures: [homeFixture(MY_TEAM_NAME, THEIR_TEAM_NAME)], byes: [] },
  deadline: null,
  nextDeadline: null,
  yours: quietYours,
  matchday: null,
  table: [homeRow(1, MY_TEAM_NAME, { mine: true }), homeRow(2, THEIR_TEAM_NAME)],
  tableLive: false,
  teams: 2,
  squadMoves: [],
  pinnedLetter: null,
  recap: null,
  recapToCome: "waiting",
  askToRun: null,
  beforeDraft: null,
  draftReport: false,
};

/** Gameweek 1's recap, written, no score changed since. */
export const gameweekOneRecap: Recap = { gameweek: 1, text: `${MY_TEAM_NAME} beat ${THEIR_TEAM_NAME}.\nSaka scored 15.`, writtenAt: Date.parse("2026-10-27T09:00:00Z"), changedTeamId: null, hasMatchups: true };

/** A man in a move on the News tab, whose position and club the football data has lost unless `rest`
 *  says. */
export const newsPlayer = (playerCode: number, playerName: string, rest: Partial<NewsPlayer> = {}): NewsPlayer => ({ playerCode, playerName, position: null, club: null, ...rest });

/** A move on the News tab, at `at`, of `team`: Saka joining it unless `rest` says otherwise. */
export const newsMove = (at: number, teamName: string, rest: Partial<Exclude<NewsMove, { kind: "tradeMade" }>> = {}): NewsMove => ({
  at,
  filed: at,
  gameweek: null,
  kind: "playerAssigned",
  teamId: `team-${teamName}` as Id<"teams">,
  teamName,
  joined: newsPlayer(1001, "Saka"),
  left: null,
  toWaivers: null,
  gone: false,
  fromTeamId: null,
  fromTeamName: null,
  ...rest,
});

/** No moves and no letter, the league's two teams to filter by. */
export const quietNews: LeagueNews = {
  moves: [],
  older: null,
  teams: [MY_TEAM_NAME, THEIR_TEAM_NAME].map((teamName) => ({ teamId: `team-${teamName}` as Id<"teams">, teamName })),
  pinnedLetter: null,
};

/** Nothing in the league needing whoever runs it. */
export const quietJobs: RunLeagueJobs = { joinRequests: 0, joinRequestsCut: false, noLineup: 0, draftOrderNotSet: false, tradesToReview: 0, noManager: [] };

/** What the fake server holds: league home, null for a league with no rules, or nothing yet while
 *  it loads; its recaps, by gameweek; the News tab's pages, by what each asks; and the newest
 *  letters, none unless `mail` says. */
export type HomeData = {
  leagueHome?: LeagueHome;
  loading?: boolean;
  recaps?: readonly Recap[];
  news?: (asked: NewsAsked) => LeagueNews;
  mail?: LatestMail | null;
  /** The Calendar's events, every month's: each month is handed its own. */
  calendar?: readonly CalendarEvent[];
  /** What needs whoever runs the league: nothing unless it says. */
  jobs?: RunLeagueJobs;
};

export function fakeHome({ leagueHome = quietHome, loading = false, recaps = [], news = () => quietNews, mail = NO_MAIL, calendar = [], jobs = quietJobs }: HomeData = {}) {
  /** Asking to be commissioner, which the tests check was asked. */
  const askToRun = vi.fn<ReturnType<HomeSeam["useAskToRun"]>>(async () => null);
  return {
    useCalendarMonth: vi.fn<HomeSeam["useCalendarMonth"]>((_, { year, month }) =>
      loading ? undefined : calendar.filter(({ at }) => new Date(at).getUTCFullYear() === year && new Date(at).getUTCMonth() + 1 === month),
    ),
    useLatestMail: vi.fn<HomeSeam["useLatestMail"]>(() => (loading ? undefined : mail)),
    useLeagueHome: vi.fn<HomeSeam["useLeagueHome"]>(() => (loading ? undefined : leagueHome)),
    useGameweek: vi.fn<HomeSeam["useGameweek"]>(() => (loading ? undefined : (leagueHome.thisGameweek?.gameweek ?? null))),
    useRunLeagueJobs: vi.fn<HomeSeam["useRunLeagueJobs"]>(() => (loading ? undefined : jobs)),
    useFlaggedStarters: vi.fn<HomeSeam["useFlaggedStarters"]>(() => (loading ? undefined : (leagueHome.yours?.lineup?.flagged ?? []))),
    // As convex/home/recaps.ts's askedRecap: a gameweek no recap can be of yet opens the latest.
    useRecap: vi.fn<HomeSeam["useRecap"]>((_, gameweek) => {
      if (loading) return undefined;
      const latest = recaps.at(-1);
      const own = recaps.find((recap) => recap.gameweek === gameweek);
      const opensLatest = gameweek === undefined || gameweek < 1 || gameweek > (latest?.gameweek ?? 0);
      return own ?? (opensLatest ? latest : undefined) ?? null;
    }),
    useLeagueNews: vi.fn<HomeSeam["useLeagueNews"]>((_, asked) => (loading ? undefined : news(asked))),
    askToRun,
    useAskToRun: () => askToRun,
  };
}
