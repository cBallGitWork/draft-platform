// The squads screen in the preview (src/app/preview.ts). The Pro League is full: each player
// Scouting's preview says a team owns, on that team here too (#2450), and more men to fill the
// rest, one team with no manager and short of the league's least. Mini beta has the odd cases: a
// player who has left the league, one the football data has lost, and a squad over its most.

import { MOST_IN_SQUAD } from "../../convex/leagues/leagueLimits";
import { positionRank, type Position } from "../../convex/positions/positionTables";
import { previewSeasonOf } from "../playerCard/preview";
import { previewClubUpcoming } from "../competition/preview";
import { previewSquad } from "../myTeam/tactics/preview";
import { previewListedPlayer, previewPlayers } from "../scouting/preview";
import { limitsTeamNames, miniBeta, previewAtLimits, previewClubs, previewManagerNames, previewPositions, previewSays, previewTeamNames } from "../shared/preview";
import { previewIdOf } from "../shared/previewDraw";
import { previewAutoTeam } from "../table/preview";
import type { SquadsSeam, SquadWithWarnings, TeamPlayer } from "./seam";

type Man = (typeof previewPlayers)[number];

/** The preview league's squad sizes, as My team's preview has them. */
const SIZE = { minimum: 13, maximum: previewAtLimits ? MOST_IN_SQUAD : 20 };
/** How many the team with no manager holds: one short of the least. */
const SHORT_SQUAD = SIZE.minimum - 1;

/** The men who fill the other teams, each "name club", by position. */
const FILL_MEN: Partial<Record<Position, string>> = {
  GK: "Ramsdale NEW,Turner NFO,Leno FUL,Donnarumma MCI,Steele BHA,Kelleher BRE,Petrovic BOU,Sels NFO,Areola WHU,Johnstone WOL,Lammens MUN,Perri LEE,Palmer IPS,Rushworth COV",
  CB: "Mings AVL,Guéhi CRY,Tarkowski EVE,Aké MCI,Romero TOT,Senesi BOU,Collins BRE,Burn NEW,De Ligt MUN,Konsa AVL,Dias MCI,Lacroix CRY,Milenkovic NFO,Van Hecke BHA,Chalobah CHE,Schär NEW,Toti WOL,Rodon LEE,Bassey FUL,O'Shea IPS,Thomas COV",
  FB: "Lewis MCI,Aina NFO,Robinson FUL,Digne AVL,Truffert BOU,Dalot MUN,Udogie TOT,Hall NEW,Calafiori ARS,Mitchell CRY,Mykolenko EVE,Lewis-Potter BRE,Davis IPS,Bogle LEE",
  CDM: "Caicedo CHE,Garner EVE,Anderson NFO,João Gomes WOL,Wharton CRY,Berge FUL,Ampadu LEE",
  CM: "Gravenberch LIV,Tielemans AVL,McGinn AVL,Mainoo MUN,Scott BOU,Janelt BRE,Baleba BHA,Joelinton NEW,Bentancur TOT,Dewsbury-Hall EVE,Souček WHU,Stach LEE,Morsy IPS,Sheaf COV",
  CAM: "Gibbs-White NFO,Elliott AVL,Smith Rowe FUL,Maddison TOT,Paquetá WHU,Cherki MCI,Damsgaard BRE",
  W: "Semenyo BOU,Kudus TOT,Ndiaye EVE,Iwobi FUL,Neto CHE,Madueke ARS,Barnes NEW,Minteh BHA,Schade BRE,Hudson-Odoi NFO,Summerville WHU,Gnonto LEE,Clarke IPS,Sakamoto COV",
  ST: "Isak LIV,Wood NFO,João Pedro CHE,Evanilson BOU,Beto EVE,Wissa NEW,Solanke TOT,Raúl Jiménez FUL,Strand Larsen WOL,Šeško MUN,Füllkrug WHU,Piroe LEE,Hirst IPS,Wright COV",
};
const FIRST_FILL_CODE = 200;

const owned = new Map(previewTeamNames.map((team) => [team, previewPlayers.filter(({ ownerTeamName }) => ownerTeamName === team)]));
/** The teams Scouting gives only a few men or none, dealt the men above in turn, but for those in
 *  the preview manager's squad, who are his on every screen (#4242). */
const filled = previewTeamNames.filter((team) => owned.get(team)!.length < SIZE.minimum);
const his = new Set(previewSquad.map(({ name, clubShortName }) => `${name} ${clubShortName}`));
const dealt: Man[] = Object.entries(FILL_MEN)
  .flatMap(([position, men]) =>
    men
      .split(",")
      .filter((man) => !his.has(man))
      .map((man, index) => ({ man, position: position as Position, team: filled[index % filled.length] })),
  )
  .map(({ man, position, team }, index) => {
    const [, name, shortName] = /^(.*) (\w{3})$/.exec(man)!;
    return previewListedPlayer(FIRST_FILL_CODE + index, name, name, previewClubs.find((club) => club.shortName === shortName)!, [position], team);
  });
/** At the league limits, more men to bring each of those teams to a full 25 (#2136). */
const FIRST_LIMITS_CODE = 1000;
const atLimits = (team: string, held: number): Man[] =>
  previewAtLimits
    ? Array.from({ length: MOST_IN_SQUAD - held }, (_, index) =>
        previewListedPlayer(FIRST_LIMITS_CODE + filled.indexOf(team) * MOST_IN_SQUAD + index, `Player ${index + 1}`, `Player ${index + 1}`, previewClubs[index % previewClubs.length], ["CM"], team),
      )
    : [];

/** Back to front, as the server sends a squad (convex/squads/teamSquad.ts, `bySquadOrder`). */
const backToFront = (one: Man, other: Man) => positionRank(one.positions[0] ?? null) - positionRank(other.positions[0] ?? null) || one.name.localeCompare(other.name);

function squadOf(team: string): Man[] {
  const named = [...owned.get(team)!, ...dealt.filter(({ ownerTeamName }) => ownerTeamName === team)];
  const men = [...named, ...(filled.includes(team) ? atLimits(team, named.length) : [])].toSorted(backToFront);
  return team === previewAutoTeam && !previewAtLimits ? men.slice(-SHORT_SQUAD) : men;
}
const proSquads = new Map(previewTeamNames.map((team) => [previewIdOf(team), { team, men: squadOf(team) }]));

/** A man's season points: his card's, or for one with no card made up from his id. */
const pointsOf = (code: number) => (previewPlayers.some((player) => player.playerId === code) ? previewSeasonOf(code).seasonPoints : 12 + ((code * 17) % 48));
/** His club's next match in Football's preview (#2455). */
function nextOf(clubId: number): TeamPlayer["next"] {
  const match = previewClubUpcoming(clubId)[0];
  if (match === undefined) return null;
  const home = match.home.clubId === clubId;
  return { opponent: home ? match.away : match.home, home };
}
const teamPlayer = ({ playerId, name, fullName, positions, club }: Man): TeamPlayer => ({ playerId, name, fullName, positions, club, gone: false, next: nextOf(club.clubId), seasonPoints: pointsOf(playerId) });

const proLeagueSquads: SquadWithWarnings[] = [...proSquads].map(([teamId, { team, men }]) => {
  const managed = team !== previewAutoTeam;
  return {
    teamId,
    teamName: team,
    players: men.map(({ playerId, name, club }) => ({ playerId, name, clubShortName: club.shortName, gone: false })),
    unheld: [],
    squadMaximum: SIZE.maximum,
    warnings: men.length < SIZE.minimum ? [{ kind: "underMinimum", players: men.length, minimum: SIZE.minimum }] : [],
    managerName: managed ? previewManagerNames[team] : null,
    managerEmail: managed ? `${previewManagerNames[team].toLowerCase().replaceAll(/\W/g, "")}@example.com` : null,
    // With no manager it is on Away mode until it is handed on.
    autoTeam: { on: !managed, endsAfter: null, byManager: false },
  };
});

/** Mini beta's second team holds one more than its league's most. */
const BIG_SQUAD = 15;
const miniPlayer = (code: number, name: string, clubShortName: string, gone = false) => ({ playerId: code, name, clubShortName, gone });
const miniBetaSquads: SquadWithWarnings[] = [
  {
    teamId: "preview-team-1" as SquadWithWarnings["teamId"],
    teamName: previewAtLimits ? limitsTeamNames[4] : "Team 1",
    players: [miniPlayer(1, "Saka", "ARS"), miniPlayer(2, "Palmer", "CHE"), miniPlayer(3, "Salah", "LIV"), miniPlayer(4, "Gone", "BRE", true)],
    // A squad row the football sync no longer holds a player for (#323).
    unheld: [9999],
    squadMaximum: BIG_SQUAD - 1,
    warnings: [],
    managerName: null,
    managerEmail: null,
    autoTeam: { on: true, endsAfter: null, byManager: false },
  },
  {
    teamId: "preview-team-2" as SquadWithWarnings["teamId"],
    teamName: previewAtLimits ? limitsTeamNames[0] : "Saka Potatoes",
    players: Array.from({ length: BIG_SQUAD }, (_, i) => miniPlayer(100 + i, `Player ${i + 1}`, ["ARS", "CHE", "LIV"][i % 3])),
    unheld: [],
    squadMaximum: BIG_SQUAD - 1,
    warnings: [{ kind: "overMaximum", players: BIG_SQUAD, maximum: BIG_SQUAD - 1 }],
    // Its manager's own switch, until a gameweek (the approved auto-team picture's Rovers XI).
    managerName: "sam",
    managerEmail: "sam@example.com",
    autoTeam: { on: true, endsAfter: 12, byManager: true },
  },
];
const miniBetaPlayers = (teamId: SquadWithWarnings["teamId"]): TeamPlayer[] =>
  miniBetaSquads
    .filter((squad) => squad.teamId === teamId)
    .flatMap(({ players }) => players)
    .map(({ playerId, name, clubShortName, gone }) => {
      const club = previewClubs.find(({ shortName }) => shortName === clubShortName)!;
      return { playerId, name, fullName: name, positions: previewPositions(["CM"]), club, gone, next: gone ? null : nextOf(club.clubId), seasonPoints: gone ? null : pointsOf(playerId) };
    });

const everyone = [...previewPlayers, ...dealt];
const heldIn = new Map([...proSquads.values()].flatMap(({ team, men }) => men.map(({ playerId }) => [playerId, team])));

export const previewSquads: SquadsSeam = {
  useSquads: (leagueId) => (leagueId === miniBeta.leagueId ? miniBetaSquads : proLeagueSquads),
  useTeamPlayers: (_leagueId, teamId) => proSquads.get(teamId)?.men.map(teamPlayer) ?? miniBetaPlayers(teamId),
  useFoundPlayers: (_leagueId, text) => {
    const asked = text.trim().toLowerCase();
    if (asked === "") return [];
    return everyone.filter(({ fullName }) => fullName.toLowerCase().includes(asked)).map(({ playerId, name, fullName }) => ({ playerId, name, fullName, teamName: heldIn.get(playerId) ?? null, released: false }));
  },
  assign: previewSays("no player was assigned"),
  move: previewSays("no player was moved"),
  release: previewSays("no player was released"),
  switchAutoTeam: previewSays("Away mode wasn't switched"),
  removeManager: previewSays("nobody was removed"),
};
