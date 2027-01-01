// The admin's dashboard in the preview (src/app/preview.ts): a new signing, a man no feed has placed, one whose starts wait, a
// position flagged and one removed, four clubs, one with no colours yet, a search that finds one player with positions
// from all three sources, one of them flagged, and a match moved into every gameweek, played, with a man missing stats and one to check. On the feeds page, the football sync late, match stats
// failing, a match behind and a correction after the lock. On the Availability tab, three players
// set by hand over the feed, and the one a search finds, set by none (the approved auto-team picture).

import { firstBookingLimits } from "../../convex/admin/bookingLimitDefaults";
import { FIRST_PLATFORM_SETTINGS } from "../../convex/admin/platformSettingDefaults";
import { FIRST_THRESHOLDS } from "../../convex/positions/positionChanges";
import { PREMIER_LEAGUE } from "../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../convex/shared/time";
import { miniBeta, previewSays, previewSeasonGameweeks, proLeague } from "../shared/preview";
import { ASSISTS, CLEAN_SHEETS, GOALS_CONCEDED, MINUTES_STAT, SAVES, YELLOW_CARDS } from "../../convex/stats/matchRecords";
import type { AdminSeam, AvailabilityRow, FeedsReport, GameweekMatch, MatchMoveLogRow, PlayedMatch, PlayerForAdmin, PlayerMatchStats, PositionsQueue } from "./seam";
import type { Position } from "../../convex/positions/positionTables";
import { previewDubiousGoals } from "./dubiousGoalsTab/preview";
import { previewTestLeague } from "./testLeague/preview";
import { previewTestGameweek } from "./testGameweek/preview";

const okafor = { code: 9, name: "Okafor", fullName: "Chidi Okafor", clubCode: 4 };
const queue: PositionsQueue = {
  newSignings: [{ code: 1, name: "Steur", fullName: "Jacob Steur", clubCode: 4, positions: ["CM"], label: "Central Midfield" }],
  unplaced: [{ ...okafor, positions: [] }],
  waiting: [{ code: 2, name: "Barnes", fullName: "Harvey Barnes", clubCode: 4, positions: ["W"], proposals: [{ position: "ST", starts: 4 }] }],
  flagged: [{ code: 3, name: "Woltemade", fullName: "Nick Woltemade", clubCode: 4, positions: ["CAM", "SS", "ST"], position: "ST", startsElsewhere: 4 }],
  removed: [{ code: 4, name: "Joelinton", fullName: "Joelinton Cássio Apolinário de Lira", clubCode: 4, positions: ["CM"], position: "ST" }],
  clubs: [
    { code: 3, name: "Arsenal", colours: { primary: "#E50107", secondary: "#FFFFFF", pattern: "plain" } },
    { code: 8, name: "Chelsea", colours: { primary: "#034694", secondary: "#FFFFFF", pattern: "plain" } },
    { code: 4, name: "Newcastle", colours: { primary: "#241F20", secondary: "#FFFFFF", pattern: "stripes" } },
    { code: 999, name: "Wrexham", colours: null },
  ],
  approveMode: "proposals",
  thresholds: FIRST_THRESHOLDS,
};

const now = Date.now();
const hullEverton = { fixtureCode: 2561902, match: { home: "Hull City", away: "Everton" } };
const feeds: FeedsReport = {
  now,
  feeds: [
    { feed: "sportmonks", competition: "Premier League", state: "late", stateSince: now - 3 * HOUR_MS, lastRunAt: now - 9 * HOUR_MS, lastSuccessAt: now - 9 * HOUR_MS, lastError: null, emailedAt: now - 2 * HOUR_MS },
    { feed: "sportmonksPositions", competition: "Premier League", state: "fine", stateSince: null, lastRunAt: now - 20 * HOUR_MS, lastSuccessAt: now - 20 * HOUR_MS, lastError: null, emailedAt: null },
    {
      feed: "matchStats",
      competition: "Premier League",
      state: "failing",
      stateSince: now - 50 * MINUTE_MS,
      lastRunAt: now - 10 * MINUTE_MS,
      lastSuccessAt: now - 3 * HOUR_MS,
      lastError: { at: now - 10 * MINUTE_MS, error: "Hull City 2-1 Everton: the goals sent for Hull City add up to 1", matches: [hullEverton] },
      emailedAt: now - 9 * MINUTE_MS,
    },
    { feed: "sportmonksLive", competition: "Premier League", state: "fine", stateSince: null, lastRunAt: now - 26 * HOUR_MS, lastSuccessAt: now - 26 * HOUR_MS, lastError: null, emailedAt: null },
  ],
  behind: [{ ...hullEverton, fullTimeAt: now - 3 * HOUR_MS, missing: ["Pickford"] }],
  moreBehind: false,
  moreCorrections: false,
  skippedLeagues: [],
  corrections: [
    {
      ...hullEverton,
      playerCode: 7,
      player: "Ndiaye",
      seenAt: now - 2 * HOUR_MS,
      changes: [{ stat: "assists", locked: 1, sent: 0 }],
    },
  ],
};

const setByHand: AvailabilityRow[] = [
  { code: 5, name: "Saka", clubShortName: "ARS", clubName: "Arsenal", positions: ["W"], feed: "doubtful", feedKind: null, set: "available", setKind: null },
  { code: 6, name: "Tonali", clubShortName: "NEW", clubName: "Newcastle", positions: ["CM"], feed: "available", feedKind: null, set: "out", setKind: "suspension" },
  { code: 8, name: "Watkins", clubShortName: "AVL", clubName: "Aston Villa", positions: ["ST"], feed: "out", feedKind: "injury", set: "doubtful", setKind: null },
];
const woltemade: AvailabilityRow = { code: 3, name: "Woltemade", clubShortName: "NEW", clubName: "Newcastle", positions: ["ST", "CAM", "SS"], feed: "available", feedKind: null, set: null, setKind: null };

const positionsOfWoltemade: PlayerForAdmin["positions"] = [
  { position: "ST", source: "starts", confirmed: true, flaggedElsewhere: 4 },
  { position: "CAM", source: "label", confirmed: false, flaggedElsewhere: null },
  { position: "SS", source: "admin", confirmed: true, flaggedElsewhere: null },
];

/** Any gameweek shows these: Arsenal v Spurs moved in from the gameweek before. */
const gameweekMatches: GameweekMatch[] = [
  { fixtureCode: 101, match: "Arsenal v Spurs", kickoff: now - DAY_MS, score: { home: "Arsenal", homeGoals: 1, away: "Spurs", awayGoals: 1 }, move: { unmoved: 13 } },
  { fixtureCode: 102, match: "Chelsea v Newcastle", kickoff: now + 2 * DAY_MS, score: null, move: null },
  { fixtureCode: 103, match: "Brentford v Fulham", kickoff: null, score: null, move: null },
];
/** Arsenal 1–1 Spurs, played: Sportmonks sent nothing for Solanke, Saka's minutes differ from the admin's,
 *  and the admin gave Saka's goal to Madueke (S07.18). */
const sentBySportmonks = { minutes: "sportmonks", goals: "sportmonks", assists: "sportmonks" } as const;
const man = { position: "CB" as const, started: true, minutes: 90, goals: 0, assists: 0, sources: sentBySportmonks, noStats: false, newer: false };
/** A man the admin can give a goal to. */
const pickable = (playerCode: number, name: string, position: Position) => ({ playerCode, name, position });
const arsenalSpurs: PlayedMatch = {
  state: "provisional",
  locksAt: now + 2 * HOUR_MS,
  goals: [
    {
      eventId: 1,
      minute: "41'",
      clubCode: 1,
      scorer: { playerCode: 22, name: "Madueke" },
      ownGoal: false,
      sportmonks: { playerCode: 21, name: "Saka" },
      moved: true,
      winner: false,
      answer: { men: [pickable(20, "Raya", "GK"), pickable(21, "Saka", "W"), pickable(22, "Madueke", "W")], otherMen: [pickable(30, "Kinsky", "GK")], canWin: false },
    },
    {
      eventId: 2,
      minute: "63'",
      clubCode: 6,
      scorer: { playerCode: 31, name: "Solanke" },
      ownGoal: false,
      sportmonks: { playerCode: 31, name: "Solanke" },
      moved: false,
      winner: false,
      answer: { men: [pickable(30, "Kinsky", "GK"), pickable(31, "Solanke", "ST")], otherMen: [pickable(20, "Raya", "GK"), pickable(21, "Saka", "W")], canWin: false },
    },
  ],
  sides: [
    {
      clubCode: 1,
      name: "Arsenal",
      marks: { noStats: 0, newer: 1 },
      men: [
        { ...man, playerCode: 20, name: "Raya", position: "GK" },
        { ...man, playerCode: 21, name: "Saka", position: "W", minutes: 78, goals: 0, sources: { ...sentBySportmonks, minutes: "yours", goals: "yours" }, newer: true },
        { ...man, playerCode: 22, name: "Madueke", position: "W", started: false, minutes: 12, goals: 1, sources: { ...sentBySportmonks, goals: "yours" } },
      ],
    },
    {
      clubCode: 6,
      name: "Spurs",
      marks: { noStats: 1, newer: 0 },
      men: [
        { ...man, playerCode: 30, name: "Kinsky", position: "GK" },
        { ...man, playerCode: 31, name: "Solanke", position: "ST", minutes: 88, goals: 1, assists: null, sources: { ...sentBySportmonks, minutes: "workedOut", goals: "workedOut" }, noStats: true },
      ],
    },
  ],
};
const notPlayed = (home: string, away: string): PlayedMatch => ({
  state: "provisional",
  locksAt: null,
  goals: [],
  sides: [home, away].map((name, clubCode) => ({ clubCode, name, marks: { noStats: 0, newer: 0 }, men: [] })),
});
/** Solanke's figures worked out at full time, and Saka's: Sportmonks' newer 79 minutes and no yellow
 *  beside the admin's 78 and 1 (the approved pictures). */
const figure = (stat: string, given: Partial<PlayerMatchStats["stats"][number]>) => ({ stat, sportmonks: null, workedOut: null, yours: null, newer: false, ...given });
const solanke: PlayerMatchStats = {
  locked: false,
  stats: [
    figure(MINUTES_STAT, { workedOut: 88 }),
    figure(ASSISTS, { workedOut: 0 }),
    figure(CLEAN_SHEETS, { workedOut: 0 }),
    figure(GOALS_CONCEDED, { workedOut: 1 }),
    figure(SAVES, {}),
    figure(YELLOW_CARDS, { workedOut: 1 }),
  ],
};
const saka: PlayerMatchStats = {
  locked: false,
  stats: [
    figure(MINUTES_STAT, { sportmonks: 79, yours: 78, newer: true }),
    figure(ASSISTS, { sportmonks: 0 }),
    figure(YELLOW_CARDS, { sportmonks: 0, yours: 1, newer: true }),
  ],
};
const playerMatchStats: Record<number, PlayerMatchStats> = { 21: saka, 31: solanke };
const playedMatches: Record<number, PlayedMatch> = { 101: arsenalSpurs, 102: notPlayed("Chelsea", "Newcastle"), 103: notPlayed("Brentford", "Fulham") };
const moveLog: MatchMoveLogRow[] =[{ fixtureCode: 101, match: "Arsenal v Spurs", from: 13, to: 14, at: now - 3 * HOUR_MS }];

const NO_FEED: PlayerForAdmin = { positions: [], proposals: [], removed: [], unknownFormations: [], unknownLabel: null, label: null, unplacedArea: null, wholeName: { feed: false, byHand: null }, starts: [] };
const last = (gameweek: number) => ({ kickoff: now - DAY_MS, gameweek });
/** Each man in the queue, as his panel shows him. */
const players: Record<number, PlayerForAdmin> = {
  1: { ...NO_FEED, label: "Central Midfield", positions: [{ position: "CM", source: "label", confirmed: false, flaggedElsewhere: null }] },
  2: {
    ...NO_FEED,
    label: "Left Wing",
    positions: [{ position: "W", source: "starts", confirmed: true, flaggedElsewhere: null }],
    proposals: ["ST"],
    starts: [{ position: "W", starts: 9, last: last(9) }, { position: "ST", starts: 4, last: last(13) }],
  },
  3: { ...NO_FEED, positions: positionsOfWoltemade, starts: [{ position: "ST", starts: 9, last: last(9) }, { position: "CAM", starts: 4, last: last(13) }] },
  4: {
    ...NO_FEED,
    positions: [{ position: "CM", source: "starts", confirmed: true, flaggedElsewhere: null }],
    removed: ["ST"],
    starts: [{ position: "CM", starts: 12, last: last(13) }, { position: "ST", starts: 3, last: last(2) }],
  },
};

export const previewAdmin: AdminSeam = {
  useQueue: () => queue,
  useFoundPlayers: (text) =>
    text.trim()
      ? [
          {
            code: 3,
            name: "Woltemade",
            fullName: "Nick Woltemade",
            clubCode: 4,
            positions: positionsOfWoltemade,
            unplacedArea: null,
          },
          { ...okafor, positions: [], unplacedArea: null },
        ]
      : [],
  usePlayer: (code) => players[code] ?? NO_FEED,
  useFeeds: () => feeds,
  useSetByHand: () => setByHand,
  useAvailabilityOf: (code) => [...setByHand, woltemade].find((row) => row.code === code),
  approvePlayer: previewSays("nobody was approved"),
  approveClub: previewSays("no club was approved"),
  setPosition: previewSays("no position was set"),
  removePosition: previewSays("no position was removed"),
  setUnplacedArea: previewSays("no player's area was set"),
  setNameByHand: previewSays("how his name shows didn't change"),
  setApproveMode: previewSays("how starts count didn't change"),
  setChangeThresholds: previewSays("the thresholds didn't change"),
  setClubColours: previewSays("no club's colours changed"),
  // Newcastle's total set by hand over Sportmonks' (the approved Clubs points picture); Wrexham not
  // in the table yet.
  useClubPoints: () => [
    { clubCode: 3, sportmonks: 41, setTo: null },
    { clubCode: 8, sportmonks: 32, setTo: null },
    { clubCode: 4, sportmonks: 23, setTo: 17 },
  ],
  setClubPoints: previewSays("no club's points changed"),
  setAvailability: previewSays("no player's availability changed"),
  usePlatformSettings: () => FIRST_PLATFORM_SETTINGS,
  savePlatformSettings: previewSays("the site's settings didn't change"),
  useBookingLimits: () => [{ competition: PREMIER_LEAGUE, name: "Premier League", limits: [...firstBookingLimits(PREMIER_LEAGUE)] }],
  saveBookingLimits: previewSays("the booking limits didn't change"),
  useGameweeks: () => ({ seasonGameweeks: previewSeasonGameweeks, firstKickoffs: [{ gameweek: 14, firstKickoff: now - DAY_MS }] }),
  useGameweekMatches: () => gameweekMatches,
  useMatchMoveLog: () => ({ rows: moveLog, more: false }),
  useMatchMarks: () => ({ total: { noStats: 1, newer: 1 }, matches: [{ fixtureCode: 101, marks: { noStats: 1, newer: 1 } }] }),
  useMatch: (fixtureCode) => (fixtureCode === null ? undefined : playedMatches[fixtureCode]),
  usePlayerMatchStats: (_fixtureCode, playerCode) => playerMatchStats[playerCode] ?? { locked: false, stats: [figure(MINUTES_STAT, { sportmonks: 90 })] },
  saveMatchStats: previewSays("no stat was saved"),
  moveGoal: previewSays("no goal was moved"),
  makeOwnGoal: previewSays("no goal was moved"),
  giveGoalBack: previewSays("no goal was given back"),
  tickWinningGoal: previewSays("no winning goal was ticked"),
  moveMatch: previewSays("no match moved"),
  moveLocks: async () => ({ leagues: [] }),
  useTestModeOn: () => true,
  setDeadline: previewSays("no deadline was set"),
  nextDeadline: previewSays("no gameweek was moved on"),
  useTestLeagues: () => ({ leagues: [miniBeta, proLeague].map(({ leagueId, name }) => ({ leagueId, name })), more: false }),
  resetLeague: previewSays("no league was reset"),
  nextWaiverRun: previewSays("no bids settled"),
  useDraftRanking: () => ({ ranked: 412, uploadedAt: now - 30 * DAY_MS }),
  uploadRanking: previewSays("the ranking didn't change"),
  playersToRank: async () => [
    { player: 1, name: "Bukayo Saka", club: "Arsenal" },
    { player: 3, name: "Nick Woltemade", club: "Newcastle" },
  ],
  dubiousGoals: previewDubiousGoals,
  testLeague: previewTestLeague,
  testGameweek: previewTestGameweek,
};
