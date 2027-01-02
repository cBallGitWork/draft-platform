// The Draft tab in the preview (src/table/preview.ts): the approved picture's test draft, nine teams
// over 16 rounds (docs/design/approved/table/1440-draft.png), drafted by the Pro League's teams, the
// reader's Saka Potatoes fifth in the order as the picture's own team is. The picture's points are
// this season's; last season's are made up, with none for the clubs promoted since.

import type { Position } from "../../convex/positions/positionTables";
import type { BoardPick, DraftBoard, DraftState } from "../draft/seam";
import { previewClubName, previewManagerNames, previewPositions, previewTeamNames } from "../shared/preview";
import { previewLeagueDraftAt, previewSeason } from "../shared/previewDraw";
import { idOf } from "./drawnTable";
import type { DraftReport, DraftTabSeam, ReportSeason } from "./seam";

const ROUNDS = 16;
const ORDER_NAMES = [1, 2, 3, 4, 0, 5, 6, 7, 8].map((index) => previewTeamNames[index]!);
const order = ORDER_NAMES.map((name) => ({ teamId: idOf(name), name, managerName: previewManagerNames[name] ?? name }));

/** Each round's picks, left to right across the board as the picture draws them: position, name as
 *  the board shows it, club, this season's points, and "a" for a pick the draft made. */
const ROWS = [
  "ST E.Haaland MCI 105; CAM B.Fernandes MUN 75; W A.Semenyo MCI 48a; FB K.Lewis-Potter BRE 101; W M.Rogers CHE 80; W B.Mbeumo MUN 60; W H.Barnes NEW 88; CAM M.Gibbs-White NFO 61; ST I.Thiago BRE 39a",
  "CB L.Vuskovic BHA 77; CAM C.Palmer CHE 68; FB N.O'Reilly MCI 35a; GK D.Raya ARS 72; ST João Pedro CHE 47; W B.Saka ARS 36; CAM F.Wirtz LIV 78; ST D.Calvert-Lewin LEE 83; CB Gabriel ARS 68a",
  "GK B.Verbruggen BHA 86; FB J.Bogle LEE 71; W H.Wilson LEE 29a; W M.Tavernier BOU 67; FB R.Calafiori ARS 68; CB V.Van Dijk LIV 43; CM P.Groß BHA 78; GK C.Kelleher BRE 71; CB M.Guéhi MCI 45a",
  "W M.Cunha MUN 59; CM D.Rice ARS 55; CM E.Fernández MCI 50a; ST Evanilson BOU 72; WM D.Gómez BHA 78; GK J.Pickford EVE 48; FB T.Hume SUN 62; FB A.Truffert BOU 45; FB J.Timber ARS 32",
  "CB J.Van Hecke TOT 58; WM M.De Cuyper BHA 69; GK G.Donnarumma MCI 55a; CB R.Dias MCI 43; ST A.Isak LIV 65; ST V.Gyökeres ARS 21; ST N.Jackson AVL 69; FB M.Nunes MCI 35a; W C.Gakpo LIV 48a",
  "CAM K.Dewsbury-Hall EVE 60; CAM M.Ødegaard ARS 68; GK R.Roefs SUN 56a; CM D.Szoboszlai LIV 50; W P.Neto CHE 64; CAM P.Foden MCI 29; FB J.Justin LEE 65; CM B.Guimarães ARS 43; GK D.Henderson CRY 24a",
  "CAM R.Cherki MCI 54; FB J.Gvardiol MCI 61; GK D.Petrovic BOU 51a; CB J.Tarkowski EVE 39; FB M.Kayode BRE 61; CB W.Saliba ARS 9; GK J.Trafford LEE 69; FB D.Muñoz NFO 30; W J.Anthony BRE 54a",
  "FB T.Mitchell CRY 29a; GK K.Tzolakis HUL 69; CM E.Fée SUN 45a; ST J.Mateta CRY 33; GK Alisson LIV 64; CAM E.Eze ARS 31; CB O.Boscagli BHA 66; GK B.Leno FUL 56; W K.Schade BRE 57a",
  "CB T.Muharemović LEE 62; GK A.Kinský TOT 59; CAM B.Aaronson LEE 24a; GK M.Sels NFO 38; ST T.Barry EVE 68; GK Emiliano Martínez CHE 35; W C.Kostoulas BHA 67; CDM E.Anderson MCI 46; W D.Ouattara BRE 54a",
  "WM J.McGinn AVL 58; CB J.Hill BOU 55a; CDM M.Zubimendi ARS 11a; CB N.Mukiele SUN 47; FB G.Gudmundsson LEE 54; CDM R.Gravenberch LIV 16; FB A.Robertson TOT 53; FB F.Kadıoğlu BHA 54; ST D.Welbeck CHE 17a",
  "GK L.Hornicek NEW 50; FB L.Hall NEW 51a; W I.Ndiaye MCI 51a; CDM J.Garner EVE 34; FB B.White ARS 53; CB M.Van de Ven TOT 39; GK Z.Suzuki AVL 49; W I.Sarr CRY 2a; FB M.Cash AVL 25a",
  "CM Y.Ayari BHA 56; CAM J.Kluivert BOU 56a; FB N.Williams NFO 43a; W J.Doku MCI 39a; W Alysson AVL 64; CB M.Lacroix CHE 15; CB S.Ajayi HUL 58; ST Richarlison TOT 6a; CB M.Senesi TOT 12a",
  "ST K.Havertz ARS 56; CB J.O'Brien EVE 23a; FB L.Shaw MUN 21a; CM M.Fernandes TOT 28a; GK S.Lammens MUN 32; ST H.Ekitiké LIV 6; ST O.McBurnie HUL 62; CB C.Richards CRY 19a; W Y.Minteh BHA 13a",
  "CB M.Keane EVE 10a; CDM A.Stach LEE 36a; CB A.Scott BOU 33a; W N.Okafor LEE 48a; W M.Belloumi HUL 63; FB R.James CHE 10; CAM J.Manzambi AVL 61; ST I.Jesus NFO 24a; CB O.Alderete SUN 5a",
  "CB K.Ajer BRE 53; CAM M.Damsgaard BRE 31; ST Z.Flemming IPS 23a; FB E.Diouf BRE 12a; CAM J.Rudoni CVC 62; ST B.Sesko MUN 10; W Y.Pino CRY 56; ST J.Kroupi BOU 14; CDM G.Xhaka SUN 22a",
  "CB António Silva BOU 49; CAM E.Buendía AVL 44a; FB M.Gusto CHE 12a; CB M.Thiaw NEW 41a; CAM J.Enciso IPS 50; CM A.Mac Allister LIV 35; ST L.Delap NFO 45; FB P.Porro TOT 29; GK N.Pope NEW 0",
];

/** Clubs up from the Championship since last season, so their men hold no points for it. */
const PROMOTED = new Set(["SUN", "LEE", "HUL", "IPS", "CVC"]);

/** The names of those the previews' own matches leave out. */
const MORE_CLUBS: Partial<Record<string, string>> = { SUN: "Sunderland", HUL: "Hull City", CVC: "Coventry City" };

type Drafted = { pick: BoardPick; thisSeason: number; lastSeason: number | null };

/** Each pick, first first: its place on the snake, and both seasons' points. */
const DRAFTED: readonly Drafted[] = ROWS.flatMap((row, roundIndex) =>
  row.split("; ").map((entry, column) => {
    const words = entry.split(" ");
    const [position, club, figure] = [words[0] as Position, words.at(-2)!, words.at(-1)!];
    const pick = roundIndex * order.length + (roundIndex % 2 === 0 ? column + 1 : order.length - column);
    const thisSeason = Number.parseInt(figure, 10);
    const player = { playerId: 9500 + pick, name: words.slice(1, -2).join(" "), wholeName: true as const, clubShortName: club, clubName: MORE_CLUBS[club] ?? previewClubName(club), position: previewPositions([position])[0]! };
    return { pick: { pick, teamId: order[column]!.teamId, auto: figure.endsWith("a"), player }, thisSeason, lastSeason: PROMOTED.has(club) ? null : (thisSeason * 7 + pick * 3) % 140 };
  }),
).toSorted((one, other) => one.pick.pick - other.pick.pick);

const draft: DraftState = { status: "over", startedAt: previewLeagueDraftAt, rounds: ROUNDS, order, picksMade: DRAFTED.length };
const board: DraftBoard = {
  picks: DRAFTED.map(({ pick }) => pick),
  yourTeamId: idOf(previewTeamNames[0]!),
  pickSeconds: 90,
  yourAutoPick: null,
  tradedPicks: [],
  maxPerClub: null,
  lastPickAt: previewLeagueDraftAt,
  stillNeed: [],
  stillNeedForEleven: [],
};

/** This season's squads, the picture's, by the column each team drafts in: best XI, keeper, defence,
 *  midfield, attack, whole squad, and what it is short of. */
const SQUADS: readonly [number, number, number, number, number, number, number, DraftReport["squads"][number]["shortOf"]][] = [
  [6, 765, 69, 193, 78, 425, 1026, ["midfielders"]],
  [0, 731, 86, 197, 114, 334, 922, []],
  [4, 729, 64, 183, 78, 404, 973, ["centreBack", "midfielders"]],
  [1, 698, 69, 238, 124, 267, 891, ["striker"]],
  [3, 619, 72, 271, 50, 226, 764, []],
  [7, 521, 71, 193, 89, 168, 618, []],
  [8, 468, 24, 170, 22, 252, 515, ["midfielders"]],
  [2, 435, 56, 99, 128, 152, 587, ["centreBack"]],
  [5, 373, 48, 97, 51, 177, 443, []],
];
/** Last season's, made up from this season's, in its own order. */
const LAST_SQUADS = SQUADS.map(([column, , keeper, defence, midfield, attack, whole, shortOf]) => {
  const [k, d, m, a] = [keeper, defence, midfield, attack].map((figure, index) => (figure * (5 + ((column + index) % 4))) % 300);
  return [column, k! + d! + m! + a!, k!, d!, m!, a!, whole - 150 + column * 20, shortOf] as const;
}).toSorted((one, other) => other[1] - one[1]);

/** Steals then Too early, each pick by number with its points and rank: this season's the picture's,
 *  last season's as the report's sum finds them from the made-up points. */
const LISTS = {
  this: { steals: [[131, 62, 37], [122, 63, 33], [120, 61, 41]], tooEarly: [[21, 29, 112], [13, 36, 98], [9, 39, 93]] },
  last: { steals: [[136, 128, 6], [139, 102, 22], [142, 90, 35]], tooEarly: [[5, 15, 107], [13, 11, 112], [4, 19, 101]] },
} as const;

const listed = (rows: readonly (readonly [number, number, number])[]) =>
  rows.map(([pick, points, rank]) => {
    const made = DRAFTED[pick - 1]!.pick;
    return { pick, teamId: made.teamId, playerId: made.player!.playerId, points, rank };
  });

/** The report for `season`: the picture's test draft, last season's made up. */
const reportOf = (season: ReportSeason): DraftReport => ({
  opensOn: "this",
  season,
  seasons: { this: previewSeason.season, last: previewSeason.season - 1 },
  // The preview league drafted four days before the season's first kickoff.
  drafted: { at: previewLeagueDraftAt, beforeGameweek: 1 },
  squads: (season === "this" ? SQUADS : LAST_SQUADS).map(([column, bestEleven, keeper, defence, midfield, attack, wholeSquad, shortOf]) => ({
    teamId: order[column]!.teamId,
    bestEleven,
    keeper,
    defence,
    midfield,
    attack,
    wholeSquad,
    shortOf: [...shortOf],
  })),
  steals: listed(LISTS[season].steals),
  tooEarly: listed(LISTS[season].tooEarly),
  board: DRAFTED.map(({ pick, thisSeason, lastSeason }) => ({ pick: pick.pick, points: season === "this" ? thisSeason : lastSeason })),
});

export const previewDraftTab: DraftTabSeam = {
  useDraftReport: (_leagueId, season) => reportOf(season ?? "this"),
  useDraft: () => draft,
  useBoard: () => board,
};
