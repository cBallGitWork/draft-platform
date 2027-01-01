// Football's match pages in the preview (src/competition/preview.ts), with the current gameweek's
// match at full time, Arsenal 3–2 Wolves, told in full (#4245): both sheets, every man's record and
// points, his player card's where he has one, so its scorers and figures are his card's; its goals
// at the matchup's minutes (src/matchup/previewMatches.ts); its scorers and substitutions read from
// its lines by the server's own rules (matchScorers.ts, matchSubs.ts); its team stats its men's.
// The rest of each sheet is made up and in no team, as no other preview names those men. Here, not
// in src/competition/, as it reads the card's preview, which reads Football's (as
// previewScoutingBeside.ts does), and added to Football's by the app (previewApp.tsx).

import { FEED_TYPE, fullTimeWords, halfTimeWords, kickOffWords, minuteOf } from "../../convex/football/matches/commentary";
import type { StoredCommentary } from "../../convex/football/matches/matchCommentary";
import { areasOf } from "../../convex/lineup/pitch";
import { marksOf } from "../../convex/match/matchMarks";
import { scorersOf } from "../../convex/match/matchScorers";
import { MATCH_STAT_KEYS, statLineOf, statPointsOf } from "../../convex/match/matchStatLine";
import { NO_SUB, subsOf } from "../../convex/match/matchSubs";
import type { OtherPoints } from "../../convex/match/otherPoints";
import { categoryName } from "../../convex/scoring/categories";
import { bySheetOrder } from "../../convex/match/sheetOrder";
import { basePoints, cardSet } from "../../convex/playerCard/cardPoints";
import type { Position } from "../../convex/positions/positionTables";
import type { CategoryPoints } from "../../convex/scoring/scoring";
import { FIRST_SCORING } from "../../convex/scoring/firstScoring";
import { SHOTS_ON_TARGET } from "../../convex/scoring/statKeys";
import type { MatchStats } from "../../convex/scoring/values";
import { signedWords } from "../../convex/shared/numberWords";
import { HALF_MINUTES } from "../../convex/shared/time";
import { ASSISTS, GOALS, GOALS_CONCEDED, MINUTES_STAT, SAVES, YELLOW_CARDS } from "../../convex/stats/matchRecords";
import { FORMATION, previewMatch } from "../competition/matchPreview";
import { previewCompetition } from "../competition/preview";
import type { CompetitionSeam, GameweekMatch, MatchMan, MatchPageData } from "../competition/seam";
import type { Man } from "../matchup/previewMen";
import { goalsOf } from "../matchup/previewMatches";
import { previewSeasonOf } from "../playerCard/preview";
import { previewPlayers } from "../scouting/preview";
import { previewGameMode, previewGameweek, previewLineOf, proLeague } from "../shared/preview";

type Side = "home" | "away";
const SIDES = ["home", "away"] as const;

/** Each side's sheet: its eleven by line and place from its right, as matchPreview.ts's PLACES are,
 *  then its bench. Scouting's men at the club go by the names Scouting gives them. */
type Listed = readonly [name: string, position: Position, line?: number, place?: number];
const SHEETS: Record<Side, readonly Listed[]> = {
  home: [
    ["Kepa", "GK", 0, 0], ["Timber", "FB", 1, 0], ["Gabriel", "CB", 1, 1], ["Hincapié", "CB", 1, 2], ["Lewis-Skelly", "FB", 1, 3],
    ["Rice", "CDM", 2, 0], ["Zubimendi", "CDM", 2, 1], ["Saka", "W", 3, 0], ["Ødegaard", "CAM", 3, 1], ["Eze", "CAM", 3, 2], ["Havertz", "ST", 4, 0],
    ["Raya", "GK"], ["White", "FB"], ["Kiwior", "CB"], ["Merino", "CM"], ["Nørgaard", "CDM"], ["Trossard", "W"],
  ],
  away: [
    ["Sá", "GK", 0, 0], ["Doherty", "FB", 1, 0], ["Agbadou", "CB", 1, 1], ["Mosquera", "CB", 1, 2], ["Hoever", "FB", 1, 3],
    ["André", "CDM", 2, 0], ["Bellegarde", "CDM", 2, 1], ["Hwang", "W", 3, 0], ["Munetsi", "CAM", 3, 1], ["Arias", "W", 3, 2], ["Arokodare", "ST", 4, 0],
    ["Bentley", "GK"], ["Bueno", "CB"], ["Lemina", "CM"], ["Mané", "W"], ["Chiwome", "ST"],
  ],
};
/** Its substitutions: the man on, the man off, and the minute; a carded man goes off when his card
 *  has him go off. */
const SUBS: readonly [on: string, off: string, minute?: number][] = [
  ["Trossard", "Saka"], ["White", "Timber"], ["Kiwior", "Gabriel"], ["Merino", "Rice"],
  ["Chiwome", "Arokodare", 70], ["Mané", "Arias", 75], ["Bueno", "Agbadou", 81],
];
/** Who scored the goals no card has, in turn, and who set up those the cards' assists leave. */
const MADE_UP_SCORERS: Record<Side, readonly string[]> = { home: ["Havertz"], away: ["Hwang", "Arokodare"] };
const MADE_UP_ASSISTERS: Record<Side, readonly string[]> = { home: [], away: ["Munetsi"] };
/** Its bookings, by minute: no carded man's card has one. */
const YELLOWS: readonly [number, string][] = [[44, "André"], [83, "Mosquera"]];
/** Each side's shots beyond its men's shots on target, its possession, its corners and its keeper's
 *  saves. */
const MADE_UP_STATS: Record<Side, { moreShots: number; possession: number; corners: number; saves: number }> = {
  home: { moreShots: 8, possession: 58.3, corners: 7, saves: 2 },
  away: { moreShots: 5, possession: 41.7, corners: 3, saves: 4 },
};
/** Made-up men's codes, clear of every other preview's. */
const FIRST_MADE_UP_CODE = 800000;
/** His card's set, which the made-up men are priced by too. */
const CARD_SET = cardSet(FIRST_SCORING, previewGameMode.classic);

/** A made-up man's record: his minutes, goals, assists and booking as the lines give them, a
 *  keeper's saves, and the goals his side let in for a keeper or defender on for an hour. */
function madeUpRecord(position: Position, minutes: number, events: { goals: number; assists: number; yellows: number }, side: Side, conceded: number): MatchStats {
  const record: Record<string, number> = { [MINUTES_STAT]: minutes };
  if (events.goals > 0) record[GOALS] = record[SHOTS_ON_TARGET] = events.goals;
  if (events.assists > 0) record[ASSISTS] = events.assists;
  if (events.yellows > 0) record[YELLOW_CARDS] = events.yellows;
  if (position === "GK") record[SAVES] = MADE_UP_STATS[side].saves;
  if (["GK", "CB", "FB"].includes(position) && minutes >= 60 && conceded > 0) record[GOALS_CONCEDED] = conceded;
  return record;
}

/** A man's match as the page prices it: his record, points and categories, and whether overridden. */
type Priced = { record: MatchStats; points: number | null; categories: readonly CategoryPoints[]; overridden: boolean };

/** The rest of his points, a line each, as the server's otherPoints.ts gives them (which reads the
 *  schema, so not in the browser's preview): each category his stat line leaves out, and an
 *  override's difference. */
const LINE_STATS: ReadonlySet<string> = new Set(Object.values(MATCH_STAT_KEYS));
function otherPointsOf({ points, categories, overridden }: Priced): OtherPoints {
  const fromStats = categories.reduce((sum, each) => sum + (each.points ?? 0), 0);
  const others = categories.flatMap(({ stat, points: earned }) => (LINE_STATS.has(stat) ? [] : [{ from: "stat" as const, name: categoryName(stat), points: earned ?? 0 }]));
  return [...others, ...(overridden ? [{ from: "override" as const, name: "", points: (points ?? 0) - fromStats }] : [])].filter((each) => each.points !== 0);
}

function finishedMatch(match: GameweekMatch, gameweek: number): MatchPageData {
  const { fixtureCode, home, away, score } = match;
  const [homeGoals, awayGoals] = [score?.homeGoals ?? 0, score?.awayGoals ?? 0];
  const clubs = { home, away };
  const listed = SIDES.flatMap((side) => SHEETS[side].map(([name, position, line, place]) => ({ name, position, line, place, side })));
  const carded = listed.flatMap(({ name, side }) => {
    const player = previewPlayers.find((each) => each.name === name && each.club.code === clubs[side].code);
    return player === undefined ? [] : [{ name, side, player, card: previewSeasonOf(player.code).matches.find((each) => each.gameweek === gameweek) ?? null }];
  });
  const cardOf = (name: string) => carded.find((each) => each.name === name);
  const codeOf = (name: string) => cardOf(name)?.player.code ?? FIRST_MADE_UP_CODE + listed.findIndex((man) => man.name === name);

  // Its goals: the cards' scorers at the matchup's minutes, the rest the made-up scorers'; each
  // assist the cards' first, then the made-up ones, never the scorer's own.
  const scorerMen: Man[] = carded.map(({ player }) => ({ code: player.code, name: player.name, clubCode: player.club.code, number: null, area: areasOf(player.ownPositions)[0]!, position: player.ownPositions[0] ?? null, cell: null, line: previewLineOf(player.ownPositions) }));
  const scorersLeft = { home: [...MADE_UP_SCORERS.home], away: [...MADE_UP_SCORERS.away] };
  const assistersOf = (side: Side) => [...carded.flatMap(({ name, card, side: his }) => (his === side ? Array.from({ length: card?.stats?.[ASSISTS] ?? 0 }, () => name) : [])), ...MADE_UP_ASSISTERS[side]];
  const assistersLeft = { home: assistersOf("home"), away: assistersOf("away") };
  const goals = goalsOf({ ...match, fullTime: [homeGoals, awayGoals] }, scorerMen, (man) => cardOf(man.name)?.card?.stats?.[GOALS] ?? 0).map(({ minute, club, scorer }) => {
    const side: Side = club.code === home.code ? "home" : "away";
    const name = scorer?.name ?? scorersLeft[side].shift()!;
    const at = assistersLeft[side].findIndex((each) => each !== name);
    return { minute, side, name, assister: at === -1 ? null : assistersLeft[side].splice(at, 1)[0]! };
  });

  // Each man's minutes: a carded man's his card's, the rest's by the subs.
  const offAt = (name: string) => cardOf(name)?.card?.minutes ?? SUBS.find(([, off]) => off === name)?.[2] ?? 90;
  const minutesOf = ({ name, line }: (typeof listed)[number]) => {
    const on = SUBS.find(([each]) => each === name);
    return line !== undefined ? offAt(name) : on === undefined ? 0 : 90 - offAt(on[1]);
  };
  const conceded = { home: awayGoals, away: homeGoals };
  const pricedOf = (man: (typeof listed)[number]): Priced | null => {
    const withCard = cardOf(man.name);
    if (withCard !== undefined) {
      const { card, player } = withCard;
      return card === null ? null : { record: card.stats ?? {}, points: previewSeasonOf(player.code).pointsIn(gameweek), categories: card.points[0]!.categories, overridden: card.override !== null };
    }
    const minutes = minutesOf(man);
    if (minutes === 0) return null;
    const events = { goals: goals.filter(({ name }) => name === man.name).length, assists: goals.filter(({ assister }) => assister === man.name).length, yellows: YELLOWS.filter(([, name]) => name === man.name).length };
    const record = madeUpRecord(man.position, minutes, events, man.side, conceded[man.side]);
    const { total, categories } = basePoints(record, CARD_SET, [man.position], previewLineOf([man.position]))[0]!;
    return { record, points: total, categories, overridden: false };
  };
  const men = listed.map((man, index): MatchMan => {
    const priced = pricedOf(man);
    const player = cardOf(man.name)?.player;
    const owner = player?.ownerTeamName ?? null;
    const started = man.line !== undefined;
    return {
      playerCode: codeOf(man.name),
      name: man.name,
      clubNumber: index + 1,
      position: man.position,
      side: man.side,
      started,
      formationPlace: started ? { formation: FORMATION, line: man.line!, place: man.place! } : null,
      played: priced !== null,
      sub: NO_SUB,
      ownerTeamName: owner,
      onWaivers: owner === null && player?.onWaivers != null,
      mine: owner === proLeague.teamName,
      marks: marksOf(priced?.record),
      statLine: statLineOf(priced?.record),
      statPoints: priced === null ? null : statPointsOf(priced.categories),
      otherPoints: priced === null ? [] : otherPointsOf(priced),
      points: priced?.points ?? null,
      counts: owner !== null,
    };
  });

  // Its lines, newest first, as the feed's.
  const header = { home: home.shortName, away: away.shortName };
  const atHalfTime = (side: Side) => goals.filter((goal) => goal.side === side && goal.minute <= HALF_MINUTES).length;
  const said: Omit<StoredCommentary["lines"][number], "sourceId">[] = [
    { text: kickOffWords(header), minute: 0, type: FEED_TYPE.start, playerCodes: [] },
    ...goals.map(({ minute, name, assister }) => ({
      text: `${minuteOf(minute, null)} GOAL ${name}${assister === null ? "" : `, assist ${assister}`}`,
      minute,
      type: FEED_TYPE.goal,
      playerCodes: [codeOf(name), ...(assister === null ? [] : [codeOf(assister)])],
    })),
    ...YELLOWS.map(([minute, name]) => ({ text: `${minuteOf(minute, null)} YELLOW ${name}`, minute, type: FEED_TYPE.yellowCard, playerCodes: [codeOf(name)] })),
    ...SUBS.map(([on, off]) => ({ text: `${minuteOf(offAt(off), null)} SUB ${on} on, ${off} off`, minute: offAt(off), type: FEED_TYPE.substitution, playerCodes: [codeOf(on), codeOf(off)] })),
    {
      text: halfTimeWords({ minute: HALF_MINUTES, addedMinute: 2, type: FEED_TYPE.end1 }, { ...header, homeGoals: atHalfTime("home"), awayGoals: atHalfTime("away") }),
      minute: HALF_MINUTES,
      addedMinute: 2,
      type: FEED_TYPE.end1,
      playerCodes: [],
    },
    { text: fullTimeWords({ ...header, homeGoals, awayGoals }), minute: 90, addedMinute: 5, type: FEED_TYPE.matchEnds, playerCodes: [] },
  ];
  const lines = said.map((line, index) => ({ ...line, sourceId: index })).toSorted((one, other) => (other.minute ?? 0) - (one.minute ?? 0) || (other.addedMinute ?? 0) - (one.addedMinute ?? 0));
  const label = `Match ${fixtureCode}`;
  const subs = subsOf(lines, label);
  const sheetMen = men.map((man) => ({ ...man, sub: subs.get(man.playerCode) ?? NO_SUB })).toSorted(bySheetOrder);

  // What a line is worth to the owned men it names, each his points for the stat it moves.
  const worth = (code: number, stat: string) => {
    const man = sheetMen.find((each) => each.playerCode === code);
    const category = carded.find(({ player }) => player.code === code)?.card?.points[0]!.categories.find((each) => each.stat === stat);
    return man?.ownerTeamName == null || category?.points == null || category.why.actions === 0 ? [] : [{ name: man.name, points: category.points / category.why.actions }];
  };
  const pointsOfLine = ({ type, playerCodes = [] }: (typeof lines)[number]) => {
    const stats = type === FEED_TYPE.goal ? [GOALS, ASSISTS] : type === FEED_TYPE.yellowCard ? [YELLOW_CARDS] : [];
    const priced = stats.flatMap((stat, index) => (playerCodes[index] == null ? [] : worth(playerCodes[index]!, stat)));
    if (priced.length === 0) return null;
    return priced.length === 1 ? signedWords(priced[0]!.points) : priced.map(({ name, points }) => `${name} ${signedWords(points)}`).join(", ");
  };
  const sideStats = (side: Side) => {
    const sum = (count: (man: MatchMan) => number) => sheetMen.filter((man) => man.side === side).reduce((total, man) => total + count(man), 0);
    const onTarget = sum((man) => man.statLine?.shotsOnTarget ?? 0);
    const { moreShots, possession, corners } = MADE_UP_STATS[side];
    return { shots: onTarget + moreShots, shotsOnTarget: onTarget, possession, corners, yellowCards: sum((man) => man.marks.yellowCards), redCards: sum((man) => man.marks.redCards) };
  };

  return {
    ...previewMatch,
    fixtureCode,
    gameweek,
    kickoff: match.kickoff,
    home,
    away,
    score,
    men: sheetMen,
    scorers: scorersOf(lines, new Map(sheetMen.map((man) => [man.playerCode, man])), label),
    // Its gameweek is still under way, so its points are provisional.
    provisional: true,
    teamStats: { home: sideStats("home"), away: sideStats("away") },
    commentary: { kind: "read", lines: lines.map((line) => ({ key: `${fixtureCode}:${line.sourceId}`, text: line.text, points: pointsOfLine(line) })), delayed: false },
  };
}

const FULL_TIME = previewCompetition.useGameweekMatches(previewGameweek)!.find(({ score }) => score?.state === "fullTime")!;
const FINISHED = finishedMatch(FULL_TIME, previewGameweek);
/** Football's match pages, the current gameweek's finished match in full. */
export const previewMatchPage: CompetitionSeam["useMatch"] = (leagueId, now, fixtureCode) => {
  const page = previewCompetition.useMatch(leagueId, now, fixtureCode);
  return fixtureCode === FINISHED.fixtureCode ? FINISHED : page;
};
