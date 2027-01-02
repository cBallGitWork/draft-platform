// The Premier League section's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import type { FirstKickoff, GameweekDeadline } from "../../../src/shared/openingGameweek";
import type { ClubPageData, ClubSquad, GameweekMatch, MatchPageData, PlStandings, CompetitionSeam } from "../../../src/competition/seam";

import { PL_GAMEWEEKS } from "../convex/footballRows.harness";
import { serverStore } from "./serverStore";

export { ARSENAL, CHELSEA } from "../convex/footballRows.harness";
export const FOREST = { clubId: 17, name: "Nottingham Forest", shortName: "NFO" };
export const SPURS = { clubId: 6, name: "Spurs", shortName: "TOT" };

type Score = NonNullable<GameweekMatch["score"]>;

/** A match between `home` and `away` at `kickoff`, with no score read yet unless `score` says. */
export const plMatch = (
  fixtureId: number,
  home: GameweekMatch["home"],
  away: GameweekMatch["away"],
  kickoff: number | null,
  score: Partial<Score> | null = null,
): GameweekMatch => ({
  fixtureId,
  kickoff,
  home,
  away,
  score: score === null ? null : { state: "upcoming", homeGoals: null, awayGoals: null, minutes: null, ...score },
});

/** What the fake server holds: how many gameweeks the season has (PL_GAMEWEEKS unless said), each
 *  gameweek's first kickoff, and each gameweek's matches (none for a gameweek not named); `loading`
 *  keeps both on their way. */
export type CompetitionData = {
  seasonGameweeks?: number;
  firstKickoffs?: FirstKickoff[];
  /** The league's own deadline in each gameweek; none held unless said, so the default rule's go. */
  leagueDeadlines?: GameweekDeadline[] | null;
  matches?: Record<number, GameweekMatch[]>;
  standings?: PlStandings;
  /** The match page's match, whichever fixture is asked for; null for none held. */
  match?: MatchPageData | null;
  /** The club page's club, whichever club is asked for; null for none held. */
  club?: ClubPageData | null;
  /** The club page's Squad tab, whichever club is asked for; null for none held. */
  squad?: ClubSquad | null;
  loading?: boolean;
  /** Why the server refuses the admin's abandoned mark; null while it saves. */
  markRefusal?: string | null;
};

/** The fake seam, whose matches and table a test can change as a live query would (`send`,
 *  `sendStandings`): each screen reading them draws again. */
export function fakeCompetition({ seasonGameweeks = PL_GAMEWEEKS, firstKickoffs = [], leagueDeadlines = null, matches = {}, standings = NO_STANDINGS, match = null, club = null, squad = null, loading = false, markRefusal = null }: CompetitionData = {}) {
  const held = serverStore<Record<number, GameweekMatch[] | undefined>>({ ...matches });
  const heldStandings = serverStore(standings);
  const markAbandoned = vi.fn<ReturnType<CompetitionSeam["useAbandonedMark"]>>(() => Promise.resolve(markRefusal));
  return {
    useGameweeks: vi.fn<CompetitionSeam["useGameweeks"]>(() => (loading ? undefined : { seasonGameweeks, firstKickoffs })),
    useLeagueDeadlines: vi.fn<CompetitionSeam["useLeagueDeadlines"]>(() => (loading ? undefined : leagueDeadlines)),
    useGameweekMatches: vi.fn<CompetitionSeam["useGameweekMatches"]>((gameweek) =>
      held.use((byGameweek) => (loading ? undefined : gameweek in byGameweek ? byGameweek[gameweek] : NO_MATCHES)),
    ),
    useStandings: vi.fn<CompetitionSeam["useStandings"]>(() => heldStandings.use((table) => (loading ? undefined : table))),
    useMatch: vi.fn<CompetitionSeam["useMatch"]>(() => (loading ? undefined : match)),
    useClub: vi.fn<CompetitionSeam["useClub"]>(() => (loading ? undefined : club)),
    useClubSquad: vi.fn<CompetitionSeam["useClubSquad"]>(() => (loading ? undefined : squad)),
    /** Each mark the admin set or took back, as the server was asked: saved unless `markRefusal` says why not. */
    useAbandonedMark: () => markAbandoned,
    markAbandoned,
    /** The server's new read of a gameweek's matches; undefined puts them back to loading. */
    send: (gameweek: number, sent: GameweekMatch[] | undefined) => held.set({ ...held.get(), [gameweek]: sent }),
    /** The server's new read of the table. */
    sendStandings: heldStandings.set,
  };
}

/** One empty list, so the store hands back the same value until something is sent. */
const NO_MATCHES: GameweekMatch[] = [];

type StandingsRow = PlStandings["rows"][number];
/** A table row for `club` at `position`, played nothing unless `rest` says. */
export const standingsRow = (position: number, club: StandingsRow["club"], rest: Partial<StandingsRow> = {}): StandingsRow => ({
  club,
  position,
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  goalDifference: 0,
  points: 0,
  moved: null,
  ...rest,
});

/** No club held yet. */
const NO_STANDINGS: PlStandings = { rows: [], provisional: false, liveGameweek: null };
