// The Tactics tab in the preview (src/app/preview.ts): a squad of real players in a 4-2-3-1 with
// six on the bench (fourteen at the league limits, a full 25), under the first rules, set for the
// first gameweek the preview league's season (previewDraw.ts) hasn't locked, at its deadline, so
// My team and League home's strip read one season (#2652). A save is judged by the server's own
// check (lineup.ts) and said in its words, so a refusal shows as it would live. Saved plans start
// none. A role card prices made-up last matches as the server does (roleCardShape.ts).

import { useMemo, useSyncExternalStore } from "react";
import { cardRolesOf, pricedMatch, ROLE_CARD_MATCHES, type MatchToPrice } from "../../../convex/lineup/roleCardShape";
import { roleSeasonOf } from "../../../convex/lineup/roleSeasonFigures";
import { sumStats } from "../../../convex/stats/statTotals";
import { FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_RUNS } from "../../../convex/scoring/draftedRoleRuns";
import { lineupModeOf } from "../../../convex/lineup/lineup";
import { saveProblems } from "../../../convex/lineup/emptySlots";
import { PLANS_KEPT, planRefusals, problemWords } from "../../../convex/lineup/lineupWords";
import { CLUB_COLOURS } from "../../../convex/football/clubs/clubColours";
import { areasOf, type Cell } from "../../../convex/lineup/pitch";
import { playableRatings, ratedRoles } from "../../../convex/stars/stars";
import { NO_DATA, UNSURE, type RoleStars } from "../../../convex/shared/starsShape";
import type { ChipFlag } from "../../../convex/shared/playerAvailability";
import { reasonHeld } from "../../../convex/shared/sidelineReason";
import { LOCALE, LONDON_ZONE } from "../../../convex/shared/moments";
import type { Position } from "../../../convex/positions/positionTables";
import { lineOfPosition } from "../../../convex/positions/lines";
import { classicFormationsOf, FIRST_RULES, instructionsOf, lineLimitsOf } from "../../../convex/rules/firstRules";
import { keptOrSwitched } from "../../../convex/lineup/instructions";
import { instructionPointsOf } from "../../../convex/lineup/instructionsWords";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { nextByDeadlines } from "../../../convex/gameweeks/nextGameweek";
import { PREVIEW_DRAFT_BEFORE, previewAtLimits, previewClubName, previewDraftAsked, previewGameMode, previewLongNames, previewGameweek, previewRules, previewSaves } from "../../shared/preview";
import { previewFirstKickoffOf, previewSeason } from "../../shared/previewDraw";
import type { EditedLineup } from "./lineupEdits";
import type { Plan, PlanChanges, Tactics, TacticsSeam } from "./seam";

/** The gameweek being set: the first the preview season hasn't locked, the one after Football's. */
export const PREVIEW_GAMEWEEK = nextByDeadlines(previewSeason.gameweeks, previewSeason.deadlineOf, Date.now()) ?? (() => {
  throw new Error("The preview season has locked every gameweek: none is left to set (src/shared/previewDraw.ts).");
})();
const PREVIEW_DEADLINE = previewSeason.deadlineOf(PREVIEW_GAMEWEEK);

/** A club's FPL code by its short name, for its shirt's colours. */
const clubCodeOf = (shortName: string) => Number(Object.entries(CLUB_COLOURS).find(([, club]) => club.shortName === shortName)![0]);

type PreviewPlayer = readonly [number, string, string, Position[], Cell | null];

/** At the league limits (#2136), eight more on the bench, so the squad holds a Premier League
 *  squad's most; still no more than three from a club. Three as long as a one-word surname gets,
 *  so the matchup's bench shows each whole on one line (#4529). */
const LIMITS_BENCH: readonly PreviewPlayer[] = [
  [19, "Donnarumma", "MCI", ["GK"], null],
  [20, "Latibeaudiere", "COV", ["CB"], null],
  [21, "Herrington", "COV", ["FB", "WB"], null],
  [22, "Caicedo", "CHE", ["CDM", "CM"], null],
  [23, "Szoboszlai", "LIV", ["CM", "CAM"], null],
  [24, "Gibbs-White", "NFO", ["CAM", "CM"], null],
  [25, "Kudus", "TOT", ["W"], null],
  [26, "Semenyo", "BOU", ["W", "ST"], null],
];

/** Two of the back four, and the holding midfielder on the left, as the preview has them. */
const BACK: readonly PreviewPlayer[] = [
  [10, "Gabriel", "ARS", ["CB"], { area: "defence", lane: "leftCentre" }],
  [7, "Van Dijk", "LIV", ["CB"], { area: "defence", lane: "rightCentre" }],
];
const HOLDING_LEFT: readonly PreviewPlayer[] = [[12, "Guimarães", "NEW", ["CDM", "CM"], { area: "defensiveMidfield", lane: "leftCentre" }]];
/** With long names (#4544), three in the place of those, so five stand in the back line: Damsgaard
 *  and Latibeaudiere side by side, as long as a one-word surname gets. */
const LONG_NAMED_BACK: readonly PreviewPlayer[] = [
  [10, "Damsgaard", "BRE", ["CB"], { area: "defence", lane: "leftCentre" }],
  [12, "Latibeaudiere", "COV", ["CB"], { area: "defence", lane: "centre" }],
  [7, "Van Dijk", "LIV", ["CB"], { area: "defence", lane: "rightCentre" }],
];

/** Latibeaudiere with every tag a name can carry at once (S06.27), as wide as the Selection table's
 *  player column gets: no minutes, and two positions he could lose. */
const LONG_NAMED_AT_RISK = 12;
const AT_RISK: Extract<Tactics, { kind: "open" }>["squad"][number]["flagged"] = [
  { position: "CB", startsElsewhere: 4 },
  { position: "CDM", startsElsewhere: 4 },
];

/** The player with no match yet, so his role card and his season say so: Watkins. */
export const PREVIEW_UNPLAYED = 18;
/** The player with no match to rate, so his stars all say so: Murillo. */
const PREVIEW_UNRATED = 16;

/** Each player: his code, name, club and positions, and his cell, or none for the bench. One of
 *  Scouting's preview players (../../scouting/preview.ts) keeps his code there, so his Player card
 *  opens his own card (#2406); the rest take codes Scouting's players don't use. */
const PLAYERS: readonly PreviewPlayer[] = [
  [8, "Pickford", "EVE", ["GK"], { area: "goalkeeper", lane: "centre" }],
  [9, "Gvardiol", "MCI", ["CB", "FB", "WB"], { area: "defence", lane: "left" }],
  ...(previewLongNames ? LONG_NAMED_BACK : BACK),
  [11, "Muñoz", "CRY", ["FB", "WB"], { area: "defence", lane: "right" }],
  ...(previewLongNames ? [] : HOLDING_LEFT),
  [2, "Rice", "ARS", ["CDM", "CM"], { area: "defensiveMidfield", lane: "rightCentre" }],
  [13, "Rogers", "AVL", ["W", "CAM"], { area: "attackingMidfield", lane: "left" }],
  [4, "Palmer", "CHE", ["CAM", "CM", "W"], { area: "attackingMidfield", lane: "centre" }],
  [1, "Saka", "ARS", ["W"], { area: "attackingMidfield", lane: "right" }],
  [14, "Haaland", "MCI", ["ST"], { area: "attack", lane: "centre" }],
  [15, "Henderson", "CRY", ["GK"], null],
  [PREVIEW_UNRATED, "Murillo", "NFO", ["CB"], null],
  [17, "Mbeumo", "MUN", ["W", "ST"], null],
  [PREVIEW_UNPLAYED, "Watkins", "AVL", ["ST"], null],
  // The two men Signings has him take on (../preview.ts), so the squad holds every man signed (#4242).
  [29, "Calvert-Lewin", "LEE", ["ST"], null],
  [53, "Elanga", "NEW", ["W"], null],
  ...(previewAtLimits ? LIMITS_BENCH : []),
];

/** Made-up stars, as the preview's points are: a half-star step from his code and the role's place,
 *  for every role the site shows him in (playableRatings). Murillo has no
 *  match yet ("—") and Watkins too few to be sure ("?"). */
function previewStars(playerCode: number, positions: readonly Position[]): RoleStars[] {
  return playableRatings(
    positions,
    ratedRoles(positions).map(({ area, role }, index) => ({
      area,
      role,
      stars: playerCode === PREVIEW_UNRATED ? NO_DATA : playerCode === PREVIEW_UNPLAYED ? UNSURE : 0.5 + ((playerCode * 7 + index * 3) % 10) / 2,
    })),
  );
}

const AVAILABLE: ChipFlag = { availability: "available", availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null };
/** Saka's one injury, the same on his chip and in Mail's doubt letter (#4244). */
export const PREVIEW_SAKA_DOUBT = "Hamstring Injury";
/** Saliba, his opponent's centre-back: doubtful, so Mail's letter says it, and he still plays. */
export const PREVIEW_SALIBA = { playerCode: 33, reason: "Back Injury" };
/** When Watkins is due back: two gameweeks on, never a date gone by (#4244). */
const WATKINS_BACK = new Date(previewFirstKickoffOf(previewGameweek + 2)).toLocaleDateString(LOCALE, { day: "numeric", month: "short", timeZone: LONDON_ZONE });
/** Four of them with a chip, made up: Saka, a starter the admin has doubtful and one booking from a ban
 *  (S05.60), Watkins, on the bench, out as Sportmonks says it, Guimarães, fit but one booking from a
 *  ban (S12.63), and Saliba. Every club plays every gameweek of the preview, so nobody has No game. */
const FLAGS = new Map<number, ChipFlag>([
  [1, { ...AVAILABLE, availability: "doubtful", availabilityReason: PREVIEW_SAKA_DOUBT, oneBookingAway: { bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 } }],
  [PREVIEW_UNPLAYED, { ...AVAILABLE, availability: "out", availabilityReason: reasonHeld("Knee Injury", WATKINS_BACK), sidelineKind: "injury" }],
  [12, { ...AVAILABLE, oneBookingAway: { bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 } }],
  [PREVIEW_SALIBA.playerCode, { ...AVAILABLE, availability: "doubtful", availabilityReason: PREVIEW_SALIBA.reason }],
]);
/** The first lineup's starters, in the pitch's order, for League home's preview. */
export const previewStarterCodes = PLAYERS.flatMap(([playerCode, , , , cell]) => (cell === null ? [] : [playerCode]));
/** Whether a preview player can play, and why not, or has no game, the same on every screen. */
export const previewFlagOf = (playerCode: number): ChipFlag => FLAGS.get(playerCode) ?? AVAILABLE;

// Squad numbers are made up too: each player wears his place in the list, Watkins none yet (#13).
const squad = PLAYERS.map(([playerCode, name, clubShortName, positions], index) => ({
  playerCode,
  name,
  clubShortName,
  clubName: previewClubName(clubShortName),
  clubCode: clubCodeOf(clubShortName),
  unheld: false,
  gone: false,
  positions,
  ...(previewGameMode.classic && { line: lineOfPosition(positions[0]) }),
  flagged: previewLongNames && playerCode === LONG_NAMED_AT_RISK ? AT_RISK : [],
  number: playerCode === PREVIEW_UNPLAYED ? null : index + 1,
  stars: previewStars(playerCode, positions),
  ...previewFlagOf(playerCode),
  // Watkins has played nothing yet, so he carries the no-minutes tag (spec/05 `S05.83`).
  notPlaying: playerCode === PREVIEW_UNPLAYED || (previewLongNames && playerCode === LONG_NAMED_AT_RISK),
}));
/** The squad, for the Squad tab's preview (../preview.ts), so both tabs show the same players. */
export const previewSquad = squad;
const positionsOf = new Map(squad.map(({ playerCode, positions }) => [playerCode, positions]));
/** Each player's line, as a classic league judges him: his main position's. */
const linesOf = new Map(squad.map(({ playerCode, positions }) => [playerCode, lineOfPosition(positions[0])]));
const nameOf = (playerCode: number) => squad.find((member) => member.playerCode === playerCode)!.name;

const instructions = [...instructionsOf(FIRST_RULES)];
/** The first instructions' points, as the site's scoring holds them once they go in (spec/05 `S05.84`). */
const instructionPoints = instructionPointsOf({ ...FIRST_SCORING_WITH_ROLES, instructions: [...FIRST_INSTRUCTION_SCORING] });

const tacticsWith = ({ starters, bench, classicFormation, instructions: picked }: EditedLineup): Tactics => ({
  kind: "open",
  gameweek: PREVIEW_GAMEWEEK,
  deadline: PREVIEW_DEADLINE,
  areaLimits: FIRST_RULES.areaLimits,
  ...(previewGameMode.classic && { lineLimits: lineLimitsOf(previewRules) }),
  presets: FIRST_RULES.presets,
  classicFormations: classicFormationsOf(FIRST_RULES),
  instructions,
  picked: keptOrSwitched(picked, starters, FIRST_RULES.presets, instructions).pair,
  squad,
  lineup: {
    fromGameweek: PREVIEW_GAMEWEEK,
    starters: [...starters],
    bench: [...bench],
    leftSquad: [],
    joinedBench: [],
    vacated: [],
    ...(classicFormation && { classic: classicFormation }),
    ...(picked && { instructions: picked }),
  },
  sinceSet: { cameIn: [], droppedOut: [] },
  mode: previewGameMode,
  runs: [...FIRST_RUNS],
  instructionPoints,
});

/** The first lineup, each starter in his cell, then the bench: the matchup's preview plays it. */
export const previewFirstLineup = {
  starters: PLAYERS.flatMap(([playerCode, , , , cell]) => (cell === null ? [] : [{ playerCode, ...cell }])),
  bench: PLAYERS.flatMap(([playerCode, , , , cell]) => (cell === null ? [playerCode] : [])),
};

// A new object only when it changes, as useSyncExternalStore needs.
let tactics = tacticsWith(previewFirstLineup);
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const changes = {
  save: previewSaves(async (_leagueId: unknown, lineup: EditedLineup) => {
    const problems = saveProblems(lineup, positionsOf, { areaLimits: FIRST_RULES.areaLimits, mode: lineupModeOf(previewRules, linesOf) }, FIRST_RULES.presets, lineup.vacated);
    if (problems.length > 0) return problems.map((problem) => problemWords(problem, nameOf)).join(" ");
    tactics = tacticsWith(lineup);
    for (const listener of listeners) listener();
    return PREVIEW_GAMEWEEK;
  }),
};

/** The preview's saved plans, kept as the server would: up to 5, a name it has replaced. */
let plans: readonly Plan[] = [];
const planChanges: PlanChanges = {
  save: previewSaves(async (...[, name, slots, instructions]: Parameters<PlanChanges["save"]>) => {
    const kept = plans.some((plan) => plan.name === name);
    if (!kept && plans.length >= PLANS_KEPT) return planRefusals.full;
    const saved = { name, slots, instructions };
    plans = kept ? plans.map((plan) => (plan.name === name ? saved : plan)) : [...plans, saved];
    for (const listener of listeners) listener();
    return null;
  }),
  remove: previewSaves(async (...[, name]: Parameters<PlanChanges["remove"]>) => {
    plans = plans.filter((plan) => plan.name !== name);
    for (const listener of listeners) listener();
    return null;
  }),
};

/** The role card prices the preview's matches under the roles' first values. */
const ROLE_SET = FIRST_SCORING_WITH_ROLES;

/** One of his matches as the role card takes it, newest first: his player card's (#4244). */
export type PreviewRoleMatch = Pick<MatchToPrice, "opponent" | "stats"> & { gameweek: number };
/** His card's record, with made-up passes, recoveries and duels from his code and the gameweek
 *  beside it for the roles to read: none of those scores a base point, so his base is his card's. */
const withRoleStats = (playerCode: number, { gameweek, stats }: PreviewRoleMatch) => {
  const step = (playerCode * 5 + gameweek * 3) % 7;
  return { accurate_pass: 20 + step * 6, fwd_pass: 8 + step * 2, ball_recovery: step, interception: step % 3, aerial_won: step % 4, won_tackle: step % 3, ...stats };
};

/** The role card and the role season on `matchesOf`, his card's matches (src/myTeam/preview.ts
 *  hands them in, as the card's preview reads this file). */
export function previewRoleReadsOf(matchesOf: (playerCode: number) => readonly PreviewRoleMatch[]): Pick<TacticsSeam, "useRoleCard" | "useRoleSeason"> {
  const toPrice = (playerCode: number): MatchToPrice[] => matchesOf(playerCode).map((match) => ({ ...match, stats: withRoleStats(playerCode, match), set: ROLE_SET, pastSeason: null }));
  return {
    useRoleCard: (_leagueId, playerCode, cell, formation) =>
      useMemo(() => {
        const positions = squad.find((member) => member.playerCode === playerCode)?.positions ?? [];
        const roles = cardRolesOf(cell, formation, positions, ROLE_SET);
        return { roles, matches: toPrice(playerCode).slice(0, ROLE_CARD_MATCHES).map((match) => pricedMatch(match, cell, roles.map(({ key }) => key))) };
        // A cell and a formation are new objects each render: their contents say whether the card changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [playerCode, JSON.stringify(cell), JSON.stringify(formation)]),
    // Everyone in the squad who plays the area, on his matches added up.
    useRoleSeason: (_leagueId, playerCode, area) =>
      useMemo(() => {
        const totalsOf = (code: number) => sumStats(toPrice(code).map(({ stats }) => stats));
        const peers = squad.filter((member) => areasOf(member.positions).includes(area)).map((member) => totalsOf(member.playerCode));
        return roleSeasonOf({ totals: totalsOf(playerCode), ranked: true }, peers, (ROLE_SET.roles ?? []).map(({ role }) => role), ROLE_SET);
      }, [playerCode, area]),
  };
}

/** Tactics before the draft, as `?draft=before` shows it (S05.106). */
const SHUT: Tactics = { kind: "stillToDraft", gameweek: PREVIEW_GAMEWEEK, deadline: PREVIEW_DEADLINE };

export const previewTactics: Omit<TacticsSeam, "useRoleCard" | "useRoleSeason"> = {
  useTactics: () => useSyncExternalStore(subscribe, () => (previewDraftAsked() === PREVIEW_DRAFT_BEFORE ? SHUT : tactics)),
  useLineupChanges: () => changes,
  usePlans: () => useSyncExternalStore(subscribe, () => plans),
  usePlanChanges: () => planChanges,
  useTacticsOpened: () => {},
  useFormationDescriptions: () => [],
};
