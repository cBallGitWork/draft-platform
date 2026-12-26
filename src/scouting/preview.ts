// Scouting in the preview (src/app/preview.ts): the Pro League's players, the manager's own My team's squad, his
// opponent's fifteen, a few of three more teams' and free agents, one on waivers, a few
// stats added up for each over the season and over the last 6 and 4 gameweeks, filtered and sorted
// by the server's own rule (listOf).

import type { Position } from "../../convex/positions/positionTables";
import type { ListedPlayer } from "../../convex/scouting/playersList";
import { mainArea, per90FiguresIn, per90PanelOf, totalOf } from "../../convex/scouting/per90Figures";
import { DEFAULT_PERIOD } from "../../convex/scouting/periods";
import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import { MINUTES_STAT } from "../../convex/stats/matchRecords";
import { previewClub, previewClubs, previewGameMode, previewPositions, previewSaves, previewTeamNames, proLeague } from "../shared/preview";
import { previewSquad } from "../myTeam/tactics/preview";
import { listFigures, listOf, NO_FIGURES, shownStat } from "../../convex/scouting/playersOrder";
import { mostFirst, raceOrder } from "../../convex/scouting/raceOrder";
import { FIRST_SCORING } from "../../convex/scoring/firstScoring";
import { withOwnStats } from "../../convex/scoring/ownStats";
import { scoredStats } from "../../convex/scoring/scoringSet";
import { OWN_STAT_PREFIX } from "../../convex/scoring/statKeys";
import type { Stats } from "../../convex/stats/statTotals";
import { DAY_MS } from "../../convex/shared/time";
import { addPreviewShortlist, listedFromScouting, listInPreview, setPreviewPlayers, setPreviewShortlisted } from "../draft/previewLists";
import { previewScoutsOf } from "./scouts/preview";
import { previewShortlistOf } from "./shortlist/preview";
import { previewIdOf, previewOpponent } from "../shared/previewDraw";
import type { Period, ScoutingSeam, StatRace, WaiverActionSeam } from "./seam";

export const ARSENAL = previewClub("ARS");
export const CHELSEA = previewClub("CHE");
export const LIVERPOOL = previewClub("LIV");

/** A player the preview's screens share: as the players list has him, and his own positions, which
 *  price and place him whatever his league shows. */
export type PreviewPlayer = ListedPlayer & { ownPositions: readonly Position[] };

/** A preview player as the players list sends him: no figures yet, and on no waivers. */
export const previewListedPlayer = (code: number, name: string, fullName: string, club: ListedPlayer["club"], positions: readonly Position[], ownerTeamName: string | null = null): PreviewPlayer => ({
  playerId: code,
  name,
  fullName,
  club,
  positions: previewPositions(positions),
  ownPositions: positions,
  ownerTeamName,
  onWaivers: null,
  positioned: true,
  seasonPoints: null,
  points: null,
  figures: NO_FIGURES,
  stat: null,
});

/** One player on waivers, so the filter and the player card's claim show: a run two days off first
 *  takes him. */
const onWaivers = (listed: PreviewPlayer): PreviewPlayer => ({ ...listed, onWaivers: { firstRun: { at: Date.now() + 2 * DAY_MS, skippedIf: null } } });
const player = previewListedPlayer;

/** A preview club by its three letters, any the preview's twenty hold. */
const clubOf = (shortName: string) => previewClubs.find((club) => club.shortName === shortName)!;

/** The full names the list and the card give the preview manager's men; one not here goes by his name. */
const FULL_NAMES: Record<string, string> = {
  Saka: "Bukayo Saka",
  Rice: "Declan Rice",
  Palmer: "Cole Palmer",
  "Van Dijk": "Virgil van Dijk",
  Haaland: "Erling Haaland",
  Watkins: "Ollie Watkins",
};

/** The preview manager's men: My team's squad (../myTeam/tactics/preview.ts), his own team's, by
 *  code, so Saka is his first winger (#2450). */
const MINE = previewSquad
  .map(({ playerId, name, clubShortName, positions }) => player(playerId, name, FULL_NAMES[name] ?? name, clubOf(clubShortName), positions, proLeague.teamName))
  .toSorted((one, other) => one.playerId - other.playerId);

type Man = readonly [number, string, string, readonly Position[]];
/** The preview manager's opponent this gameweek (previewOpponent): the matchup plays these fifteen,
 *  eleven starters, then the bench. */
const OPPONENT_MEN: readonly Man[] = [
  [30, "Sánchez", "CHE", ["GK"]],
  [31, "Konaté", "LIV", ["CB"]],
  [32, "Cucurella", "CHE", ["FB", "WB"]],
  [33, "Saliba", "ARS", ["CB"]],
  [34, "Mac Allister", "LIV", ["CDM", "CM"]],
  [35, "Enzo Fernández", "CHE", ["CM"]],
  [36, "Bruno Fernandes", "MUN", ["CAM", "CM"]],
  [37, "Ødegaard", "ARS", ["CAM"]],
  [38, "Ekitiké", "LIV", ["ST"]],
  [39, "Mateta", "CRY", ["ST"]],
  [40, "Bowen", "WHU", ["W", "ST"]],
  [41, "Pope", "NEW", ["GK"]],
  [42, "Timber", "ARS", ["FB", "CB"]],
  [43, "Kluivert", "BOU", ["CAM", "W"]],
  [44, "Thiago", "BRE", ["ST"]],
];
/** A few men of three more teams, the ones Trades' offers name. */
const RIVAL_MEN: readonly (readonly Man[])[] = [
  [
    [45, "Gyökeres", "ARS", ["ST"]],
    [46, "Reijnders", "MCI", ["CM", "CAM"]],
    [47, "Wan-Bissaka", "WHU", ["FB"]],
    [48, "Kerkez", "LIV", ["FB", "WB"]],
    [49, "Martínez", "AVL", ["GK"]],
  ],
  [
    [50, "Tonali", "NEW", ["CDM", "CM"]],
    [51, "Doku", "MCI", ["W"]],
    [52, "Mitoma", "BHA", ["W"]],
  ],
  [
    [55, "Welbeck", "BHA", ["ST"]],
    [56, "Andersen", "FUL", ["CB"]],
  ],
];
/** The teams holding those men, the first after the manager's and his opponent's: Trades' teams. */
export const previewRivals = previewTeamNames.filter((team) => team !== proLeague.teamName && team !== previewOpponent).slice(0, RIVAL_MEN.length);
const owned = (men: readonly Man[], team: string) => men.map(([code, name, club, positions]) => player(code, name, name, clubOf(club), positions, team));

/** More free agents, so the list opens on more than a handful. */
const FREE_MEN: readonly Man[] = [
  [60, "Wirtz", "LIV", ["CAM"]],
  [61, "Foden", "MCI", ["CAM", "W"]],
  [62, "Gordon", "NEW", ["W"]],
  [63, "Pedro Porro", "TOT", ["FB", "WB"]],
  [64, "Sarr", "CRY", ["W"]],
  [65, "Vicario", "TOT", ["GK"]],
  [66, "Cunha", "MUN", ["W", "ST"]],
  [67, "Wood", "NFO", ["ST"]],
  [68, "Eze", "ARS", ["CAM", "W"]],
  [69, "Semenyo", "BOU", ["W", "ST"]],
  [70, "Anderson", "NFO", ["CM", "CDM"]],
  [71, "Schade", "BRE", ["W"]],
  [72, "Szoboszlai", "LIV", ["CM", "CAM"]],
  [73, "Tarkowski", "EVE", ["CB"]],
  [74, "Lacroix", "CRY", ["CB"]],
  [75, "Barnes", "NEW", ["W"]],
  [76, "Paquetá", "WHU", ["CAM", "CM"]],
  [77, "Neto", "CHE", ["W"]],
  [78, "Ndiaye", "EVE", ["W", "ST"]],
  [79, "Hall", "NEW", ["FB", "WB"]],
  [80, "Iwobi", "FUL", ["CM", "CAM"]],
  [81, "Tielemans", "AVL", ["CM", "CDM"]],
  [82, "João Pedro", "CHE", ["ST"]],
  [83, "Scott", "BOU", ["CM"]],
];

/** The Pro League's players: the manager's own, his opponent's, three more teams' and the free
 *  agents, one list every preview screen reads, so a man is owned by the same team on each (#2450). */
export const previewPlayers: readonly PreviewPlayer[] = [
  ...MINE,
  player(3, "Raya", "David Raya Martín", ARSENAL, ["GK"]),
  onWaivers(player(5, "James", "Reece James", CHELSEA, ["FB", "WB"])),
  player(6, "Salah", "Mohamed Salah", LIVERPOOL, ["W", "ST"]),
  ...owned(OPPONENT_MEN, previewOpponent),
  ...RIVAL_MEN.flatMap((men, index) => owned(men, previewRivals[index])),
  ...FREE_MEN.map(([code, name, club, positions]) => player(code, name, name, clubOf(club), positions)),
];

/** A few of each player's season totals, by his id; a stat left out is 0. One not here has
 *  totals made up from his id (madeUpTotals). */
const previewTotals: Record<number, Stats> = {
  1: { goals_scored: 4, assists: 3, minutes: 720, expected_goals: 3.41 },
  2: { goals_scored: 1, assists: 2, minutes: 810, expected_goals: 0.92 },
  3: { saves: 21, clean_sheets: 4, minutes: 810 },
  4: { goals_scored: 6, assists: 2, minutes: 765, expected_goals: 4.87 },
  5: { assists: 1, minutes: 430, expected_goals: 0.3 },
  6: { goals_scored: 7, assists: 4, minutes: 800, expected_goals: 6.12 },
  7: { goals_scored: 1, clean_sheets: 4, minutes: 810, expected_goals: 0.65 },
};
/** A player's made-up totals over `weeks` of the season's 9 gameweeks, from his id: a keeper
 *  saves, the rest score and set up by their id. */
function madeUpTotals(code: number, keeper: boolean, weeks: number): Stats {
  const share = (value: number) => Math.round((value * weeks) / 9);
  const minutes = share(500 + ((code * 37) % 310));
  if (keeper) return { saves: share(12 + (code % 11)), clean_sheets: share(code % 4), minutes };
  const goals = share((code * 3) % 7);
  return { goals_scored: goals, assists: share((code * 2) % 5), minutes, expected_goals: Math.round(goals * 90 + (code % 9) * 10) / 100 };
}
/** Their totals over the last 6 and the last 4 gameweeks, for the Period picker; Raya missed two. */
const previewRecentTotals: Record<Exclude<Period, "season">, Record<number, Stats>> = {
  last6: {
    1: { goals_scored: 2, assists: 1, minutes: 480 },
    2: { assists: 1, minutes: 540 },
    3: { saves: 11, clean_sheets: 2, minutes: 360 },
    4: { goals_scored: 3, assists: 1, minutes: 495 },
    5: { minutes: 210 },
    6: { goals_scored: 4, assists: 2, minutes: 520 },
    7: { clean_sheets: 2, minutes: 540 },
  },
  last4: {
    1: { goals_scored: 1, assists: 1, minutes: 300 },
    2: { minutes: 360 },
    3: { saves: 9, clean_sheets: 1, minutes: 180 },
    4: { goals_scored: 2, minutes: 335 },
    5: { minutes: 120 },
    6: { goals_scored: 3, assists: 1, minutes: 350 },
    7: { clean_sheets: 1, minutes: 360 },
  },
};
/** How many gameweeks each period adds up. */
const PERIOD_WEEKS: Record<Period, number> = { season: 9, last6: 6, last4: 4 };
/** A player's totals over `period` in the preview: his own above, else made up. */
const totalsOf = (period: Period, { playerId, positions }: Pick<ListedPlayer, "playerId" | "positions">): Stats =>
  (period === "season" ? previewTotals : previewRecentTotals[period])[playerId] ?? madeUpTotals(playerId, positions.includes("GK"), PERIOD_WEEKS[period]);
/** The gameweeks each period counts in the preview: 9 have finished. */
export const PREVIEW_PERIOD_GAMEWEEKS: Record<Period, number[]> = { season: [], last4: [6, 7, 8, 9], last6: [4, 5, 6, 7, 8, 9] };

/** The site's set in the preview, for its one own stat: goals and assists added up (#910). */
const PREVIEW_SET = {
  rules: [],
  wholePointsOnly: false,
  ownStats: [{ stat: `${OWN_STAT_PREFIX}goal_involvements`, name: "Goal involvements", shortCode: "GI", parts: [{ stat: "goals_scored", weight: 1 }, { stat: "assists", weight: 1 }] }],
};
const previewPlayer = (playerId: number) => previewPlayers.find(({ playerId: code }) => code === playerId)!;
/** A preview player as the per-90 figures weigh him over `period` (per90Figures.ts). */
const weigher = (period: Period) => (player: ListedPlayer) => ({ area: mainArea(player.positions), totals: withOwnStats(totalsOf(period, player), PREVIEW_SET) });

/** Raya and Salah, free agents, are on the preview manager's shortlist to begin with, and feed his
 *  draft queue. */
const SHORTLISTED = [3, 6];
export const previewShortlist = previewShortlistOf(previewPlayers, SHORTLISTED);
export const previewScouts = previewScoutsOf(previewPlayers);
setPreviewShortlisted(previewPlayers.filter(({ playerId }) => SHORTLISTED.includes(playerId)));
setPreviewPlayers(previewPlayers);

/** "Add to queue" on a shortlisted player: into the preview's draft queue (../draft/previewLists.ts). */
const addToQueue = previewSaves(async (_leagueId: unknown, playerId: number) => {
  listInPreview([listedFromScouting(previewPlayers.find(({ playerId: code }) => code === playerId)!)]);
  return null;
});

/** The stat race's teams (#800): the preview league's, each with made-up season totals in the first
 *  set's categories, a league that began at gameweek 1. */
const RACE_CATEGORIES = ["goals_scored", "assists", "clean_sheets", "goals_conceded", "saves", "penalties_saved", "penalties_missed", "yellow_cards", "red_cards", "own_goals"];
const raceTotals = (teamIndex: number): Stats =>
  Object.fromEntries(RACE_CATEGORIES.map((stat, index) => [stat, (teamIndex * 7 + index * 5) % 23]));
const previewRace = (stat: string): StatRace => ({
  categories: RACE_CATEGORIES,
  since: null,
  teams: raceOrder(
    previewTeamNames.map((name, index) => {
      const stats = raceTotals(index);
      return { teamId: previewIdOf(name), name, stats, stat: stats[stat] ?? 0 };
    }),
    mostFirst(stat),
  ),
});

/** The players list over `players`, filtered and sorted by the server's own rule, their clubs in
 *  the filter: Scouting's preview players, each with the points `pointsOf` gives (src/app/previewScoutingBeside.ts),
 *  and the draft room's, which adds its lists' (#1969). */
export const previewPlayersListOf =
  (players: readonly ListedPlayer[], pointsOf: (code: number, period: Period) => number | null = () => null): ScoutingSeam["usePlayersList"] =>
  (_leagueId, filters, sort, stat, period = DEFAULT_PERIOD, keep) => {
    const rows = players.map((player) => {
      const totals = totalsOf(period, player);
      return { ...player, seasonPoints: pointsOf(player.playerId, "season"), points: pointsOf(player.playerId, period), figures: listFigures(totals), stat: shownStat(withOwnStats(totals, PREVIEW_SET), stat) };
    });
    return {
      clubs: [...new Map(players.map(({ club }) => [club.clubId, club])).values()],
      ownStats: PREVIEW_SET.ownStats.map(({ stat, name, shortCode }) => ({ stat, name, shortCode })),
      scored: scoredStats(FIRST_SCORING),
      players: listOf(rows, filters, sort),
      pointsSeason: null,
      periodGameweeks: PREVIEW_PERIOD_GAMEWEEKS[period],
      mode: previewGameMode,
      ...(keep === undefined ? {} : { kept: rows.find(({ playerId }) => playerId === keep) ?? null }),
    };
  };

/** Scouting's own part of the preview; the app adds the player card's pickup and claim, whose
 *  preview reads these players, and the pending claims, whose waiver order reads the table, which
 *  the matchup scores from these players' cards (src/app/previewApp.tsx; #2478), and the list
 *  itself with what stands beside it, whose points are theirs too (src/app/previewScoutingBeside.ts). */
export const previewScouting: Omit<ScoutingSeam, keyof WaiverActionSeam | "usePendingClaims" | "useWaivers" | "useBesideList" | "usePlayersList"> = {
  ...previewShortlist,
  ...previewScouts,
  useAddToQueue: () => addToQueue,
  useAddShortlistToQueue: () => addPreviewShortlist,
  useDraftNotOver: () => true,
  useComparison: (_leagueId, codes, stat, period) => {
    if (codes === null) return undefined;
    const area = mainArea(previewPlayer(codes[0]).positions);
    const weighed = weigher(period);
    return codes.map((code) => {
      const totals = weighed(previewPlayer(code)).totals;
      const figures = area === null ? [] : per90FiguresIn(area, totals, previewPlayers.map(weighed), stat);
      return { ...previewPlayer(code), minutes: totalOf(totals, MINUTES_STAT), figures };
    });
  },
  usePer90: (_leagueId, playerId, stat, period) => per90PanelOf(weigher(period)(previewPlayer(playerId)), previewPlayers.map(weigher(period)), stat),
  useKeepPer90: () => {},
  // The preview manager's player at the same main position, as the server picks him with no lineup to read.
  useYourPlayer: (_leagueId, playerId) => {
    const main = cardOpensAt(previewPlayer(playerId).positions);
    const yours = previewPlayers.find((each) => each.ownerTeamName === proLeague.teamName && each.playerId !== playerId && main !== null && cardOpensAt(each.positions) === main);
    return { player: yours === undefined || main === null ? null : { position: main, playerId: yours.playerId, name: yours.name }, squadFull: false };
  },
  useStatRace: (_leagueId, stat) => previewRace(stat),
};
