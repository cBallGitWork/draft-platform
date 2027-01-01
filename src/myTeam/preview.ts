// My team's tabs in the preview (src/app/preview.ts): the preview manager's team in the table
// preview's league, so the Fixtures tab and the table and fixtures screen show the same draw and
// scores, the approved picture's history on its Transactions tab, and on its Squad tab
// the Tactics tab's squad, each player's season his card's, and Mail's preview letters.

import { seasonGameweeks } from "../../convex/gameweeks/usedGameweeks";
import { adminByline } from "../../convex/mail/letterWords";
import { DAY_MS, HOUR_MS } from "../../convex/shared/time";
import { ASSISTS, CLEAN_SHEETS, GOALS, MINUTES_STAT, RED_CARDS, SAVES, YELLOW_CARDS } from "../../convex/stats/matchRecords";
import type { GameweekMatch } from "../competition/seam";
import { previewClubMatch, previewClubUpcoming } from "../competition/preview";
import { previewSeasonOf } from "../playerCard/preview";
import type { PlayedMatch } from "../playerCard/seam";
import { NEXT_MATCHES_SHOWN, SCHEDULE_GAMEWEEKS } from "../../convex/squads/squadLimits";
import { squadLimits } from "../../convex/squads/squadRulesView";
import { usePreviewLatestMail } from "../mail/preview";
import { MOST_IN_SQUAD } from "../../convex/leagues/leagueLimits";
import { previewManOf } from "../scouting/movedMen/preview";
import { previewAtLimits, previewAway, previewDone, previewGameMode, previewGameweek, previewPositions, previewSeasonGameweeks, previewTeamColours, previewTeamNames } from "../shared/preview";
import { teamFixturesOf } from "../table/drawnTable";
import { previewScored, previewTable } from "../table/preview";
import { previewIdOf } from "../shared/previewDraw";
import { PREVIEW_GAMEWEEK, previewFlagOf, previewRoleReadsOf, previewSquad, previewTactics } from "./tactics/preview";
import { previewClaims } from "./claims/preview";
import { previewLastGameweek } from "../matchup/preview";
import type { MyAutoTeam, MyTeamSeam, TeamSettings, TeamSquad, TeamTransactions } from "./seam";

const [previewTeam, otherTeam] = previewTeamNames;
const fixtures = teamFixturesOf(previewTeamNames, previewTeam, previewScored);

const commissioner = "commish";
/** The men in the transactions below, each the one man by his name on every preview screen (#4242):
 *  the ones he takes on are in his squad, the ones he let go aren't. */
const MOVED = ["Palmer", "Kerkez", "Martínez", "Wan-Bissaka", "Mbeumo", "Livramento", "Konsa", "Calvert-Lewin", "Kamara", "Elanga"].map(previewManOf);
const man = (name: string) => {
  const { code } = MOVED.find((moved) => moved.name === name)!;
  return { playerCode: code, playerName: name };
};
const transactions: TeamTransactions = {
  transactions: [
    {
      at: Date.now() - 2 * HOUR_MS,
      kind: "traded",
      in: { players: [man("Palmer")], picks: [] },
      out: { players: [man("Kerkez"), man("Martínez")], picks: [] },
      otherTeamName: otherTeam,
      by: commissioner,
      yours: false,
    },
    { at: Date.now() - 26 * HOUR_MS, kind: "movedOut", ...man("Wan-Bissaka"), otherTeamName: otherTeam, dropped: null, by: commissioner, yours: false },
    { at: Date.now() - 50 * HOUR_MS, kind: "claimed", ...man("Mbeumo"), otherTeamName: null, dropped: man("Livramento"), by: commissioner, yours: true },
    { at: Date.now() - 4 * DAY_MS, kind: "dropped", ...man("Konsa"), otherTeamName: null, dropped: null, by: commissioner, yours: true },
    { at: Date.now() - 6 * DAY_MS, kind: "pickedUp", ...man("Calvert-Lewin"), otherTeamName: null, dropped: man("Kamara"), by: commissioner, yours: true },
    { at: Date.now() - 8 * DAY_MS, kind: "assigned", ...man("Elanga"), otherTeamName: null, dropped: null, by: adminByline, yours: false },
    {
      at: Date.now() - 10 * DAY_MS,
      kind: "traded",
      in: { players: [], picks: [{ round: 4, teamId: previewIdOf(otherTeam), teamName: otherTeam }] },
      out: { players: [], picks: [{ round: 6, teamId: previewIdOf(previewTeam), teamName: previewTeam }] },
      otherTeamName: otherTeam,
      by: commissioner,
      yours: false,
    },
  ],
  players: MOVED.map(({ code, name, positions, club }) => ({ code, name, position: positions[0]!, club, gone: false })),
  cut: false,
};
/** His team's signings, Signings' own, which League home's News tells too. */
export const previewTransactions = transactions.transactions;

/** A match of his club's in Football's preview as a squad row reads it: its opponent and whether
 *  at home. */
const fromHisSide = (clubCode: number, { gameweek, kickoff, home, away }: Pick<GameweekMatch, "kickoff" | "home" | "away"> & { gameweek: number }) => ({
  gameweek,
  kickoff: kickoff ?? 0,
  opponent: home.code === clubCode ? away : home,
  home: home.code === clubCode,
});
/** His club's next three matches in Football's preview, as his card has them (#2455). */
const nextMatches = (clubCode: number) => previewClubUpcoming(clubCode).slice(0, NEXT_MATCHES_SHOWN).map((match) => fromHisSide(clubCode, match));

/** The Schedule view's gameweeks, from the one being set (squadSchedule.ts's six). */
const scheduleGameweeks = Array.from({ length: SCHEDULE_GAMEWEEKS }, (_, week) => PREVIEW_GAMEWEEK + week);
/** His club's matches in those gameweeks, Football's preview's: one in each. */
const scheduleOf = (clubCode: number) =>
  scheduleGameweeks.flatMap((gameweek) => {
    const match = previewClubMatch(gameweek, clubCode);
    return match === undefined ? [] : [fromHisSide(clubCode, { ...match, gameweek })];
  });

/** His season's totals from his card's matches. */
const totalOf = (matches: readonly PlayedMatch[], stat: string) => matches.reduce((sum, { stats }) => sum + (stats?.[stat] ?? 0), 0);
/** The preview league's squad limits, for the Rules view: at the league limits, its squads hold a
 *  Premier League squad's most. */
const PREVIEW_SQUAD_RULES = {
  size: { minimum: 13, maximum: previewAtLimits ? MOST_IN_SQUAD : 20 },
  minimumByArea: { goalkeeper: 2, defence: 5, defensiveMidfield: 0, midfield: 4, attackingMidfield: 0, attack: 2 },
  maxPerClub: 3,
};


/** Each of the Tactics tab's players' season, his card's (../playerCard/preview.ts) added up, so
 *  the card and this tab tell the same minutes, points and next matches (#2455); the last one has
 *  played nothing yet, and two are flagged. */
const LAST_GAMEWEEK = previewGameweek - 1;
const players: TeamSquad["players"] = previewSquad.map(({ playerCode: code, name, clubCode, clubName, clubShortName, positions, number, notPlaying }) => {
  const { matches, seasonPoints, pointsIn, form } = previewSeasonOf(code);
  return {
    code,
    name,
    fullName: name,
    positions: previewPositions(positions),
    club: { code: clubCode, name: clubName, shortName: clubShortName },
    gone: false,
    notPlaying,
    number,
    nextFixtures: nextMatches(clubCode),
    schedule: scheduleOf(clubCode),
    seasonPoints,
    lastGameweekPoints: pointsIn(LAST_GAMEWEEK),
    form,
    started: matches.filter(({ minutes }) => (minutes ?? 0) >= 60).length,
    rolePoints: matches.length > 0 ? (code % 7) - 2 : null,
    // One who hasn't played has nothing counted, as his totals row would hold (seasonStats.ts).
    stats: {
      appearances: matches.length,
      minutes: totalOf(matches, MINUTES_STAT),
      goals: totalOf(matches, GOALS),
      assists: totalOf(matches, ASSISTS),
      cleanSheets: totalOf(matches, CLEAN_SHEETS),
      saves: totalOf(matches, SAVES),
      yellowCards: totalOf(matches, YELLOW_CARDS),
      redCards: totalOf(matches, RED_CARDS),
    },
    ...previewFlagOf(code),
  };
});
const squad: TeamSquad = {
  teamName: previewTeam,
  lastGameweek: LAST_GAMEWEEK,
  unheld: [],
  squadMaximum: PREVIEW_SQUAD_RULES.size.maximum,
  players,
  scheduleGameweeks,
  mode: previewGameMode,
  limits: squadLimits(players.map((player, index) => ({ ...player, positions: previewSquad[index]!.positions })), 0, PREVIEW_SQUAD_RULES),
};

/** The preview holds no server: a number changed there is taken, and goes when the page reloads. */
const previewNumbers = { set: previewDone };
const previewAutoTeam: MyAutoTeam = {
  teamId: previewIdOf(previewTeam),
  on: previewAway,
  endsAfter: null,
  endGameweeks: seasonGameweeks(previewSeasonGameweeks).filter((gameweek) => gameweek >= scheduleGameweeks[0]!),
};
const previewAutoTeamChanges = { set: previewDone };
const previewSettingsOf = (name: string, coloursChosen: boolean): TeamSettings => {
  const teams = previewTeamNames.map((team, index) => ({ name: team, colours: [...(previewTeamColours[index] ?? [])] }));
  return {
    teamId: previewIdOf(name),
    name,
    colours: teams.find((team) => team.name === name)?.colours ?? [],
    coloursChosen,
    others: teams.filter((team) => team.name !== name),
  };
};
/** A new team's random colours, not saved yet, as the approved picture draws them (1440-settings.png). */
const previewTeamSettings = previewSettingsOf(previewTeam, false);
/** The team an address names, or another when it names none. */
const previewNameOf = (teamId: string) => previewTeamNames.find((team) => previewIdOf(team) === teamId) ?? otherTeam;
const previewTeamSettingsChanges = { rename: previewDone, setColours: previewDone };

/** His card's matches as the role card takes them, so its points are the Squad tab's (#4244). */
const roleMatchesOf = (code: number) =>
  previewSeasonOf(code).matches.map(({ gameweek, home, away, stats }) => {
    const atHome = home.code === previewSquad.find(({ playerCode }) => playerCode === code)!.clubCode;
    return { gameweek: gameweek!, opponent: { club: atHome ? away : home, home: atHome }, stats: { ...stats } };
  });

export const previewMyTeam: MyTeamSeam = {
  ...previewTactics,
  ...previewRoleReadsOf(roleMatchesOf),
  ...previewTable,
  ...previewClaims,
  useTeamFixtures: () => fixtures,
  useTeamTransactions: () => transactions,
  useTeamSquad: () => squad,
  // Any team's squad, read-only, is the preview manager's own players under the asked team's name.
  useOtherSquad: (_leagueId, teamId) => ({
    teamName: previewNameOf(teamId),
    colours: ["yellow", "navy"],
    players: players.map(({ code, name, fullName, positions, club, gone, seasonPoints }) => ({ code, name, fullName, positions, club, gone, seasonPoints })),
    awards: [],
  }),
  useLastGameweek: (_leagueId, playerCode) => (playerCode === null ? undefined : previewLastGameweek(playerCode)),
  useSquadNumbers: () => previewNumbers,
  useLatestMail: usePreviewLatestMail,
  // Off, as the approved picture draws it; the preview holds no server, so a switch goes nowhere.
  useMyAwards: () => [],
  useMyAutoTeam: () => previewAutoTeam,
  useAutoTeamChanges: () => previewAutoTeamChanges,
  useTeamSettings: () => previewTeamSettings,
  // Another team's, chosen already, as the approved picture draws the admin's (1440-settings-admin.png).
  useOtherTeamSettings: (_leagueId, teamId) => previewSettingsOf(previewNameOf(teamId), true),
  useTeamSettingsChanges: () => previewTeamSettingsChanges,
  // The preview manager runs a team, so no button shows; the preview holds no server.
  useOwnTeamRoom: () => null,
  useMakeOwnTeam: () => async () => null,
};
