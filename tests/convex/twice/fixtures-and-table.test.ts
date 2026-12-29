import { describe, expect, test, vi } from "vitest";
import * as ref from "/private/tmp/claude-501/s/430005243856/scratchpad/r4/ref/draft-fixtures-and-table";
import { usedGameweeksOf, scoredGameweeksOf } from "../../../convex/gameweeks/usedGameweeks";
import { startAfterUntick } from "../../../convex/gameweeks/scoringStart";
import { shownRows } from "../../../convex/home/glance";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { FIRST_RULES, tieBreaksOf } from "../../../convex/rules/firstRules";
import { checkGamesFor } from "../../../convex/rules/leagueRulesCheck";
import { managerOfTheMonth, monthOf, monthsToAward } from "../../../convex/table/awards";
import { swapSides } from "../../../convex/table/fixtureEdits";
import { playersOfTheSeason } from "../../../convex/table/playerOfTheSeason";
import { drawFixtures, LEAGUE_AVERAGE, type Fixture, type GameweekFixtures } from "../../../convex/table/roundRobin";
import { tableOf } from "../../../convex/table/sentTables";
import { formOf, teamsInGameweek, TIE_BREAKS, type GameweekScores, type TieBreak } from "../../../convex/table/standings";
import { gameScore, lastGameLive, type SideScore } from "../../../convex/table/teamGames";
import { swapped } from "../../../src/shared/swapped";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { startAfterDraft } from "../../../convex/gameweeks/scoringStart";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { changeRules, holdGameweeks, latestRules, setUsed } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, COMMISSIONER, freshLeague, managersNamed, type TestConvex } from "../../support/convex/leagues.harness";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { leagueSettingsOf } from "../../../convex/rules/leagueSettingsPart";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { seededRandom } from "../../support/seededDraw";

// The league's fixtures, table and awards held to a second writing-out of the rules from the spec
// alone (r4/ref/draft-fixtures-and-table.ts). A case the spec doesn't settle ("silent: ...") is
// counted, not compared. Every run draws the same cases, from SEED.

const SEED = 20261229;
const CASES = 4000;
const DAY = 86_400_000;
const SLOW = { timeout: 60_000 };
type Draw = ReturnType<typeof seededRandom>;

/** What the reference says, or the gap it names. */
function asked<T>(ask: () => T): { is: T } | { silent: string } {
  try {
    return { is: ask() };
  } catch (error) {
    const { message } = error as Error;
    if (message.startsWith("silent: ")) return { silent: message };
    throw error;
  }
}

/** Runs `cases`, each giving null (alike), a gap's name or the difference, and says how it went. */
function hold(name: string, cases: number, each: (draw: Draw, index: number) => { silent: string } | { differs: unknown } | null) {
  const draw = seededRandom(SEED);
  const silent = new Map<string, number>();
  const differs: { size: number; text: string }[] = [];
  let alike = 0;
  for (let index = 0; index < cases; index += 1) {
    const got = each(draw, index);
    if (got === null) alike += 1;
    else if ("silent" in got) silent.set(got.silent, (silent.get(got.silent) ?? 0) + 1);
    else {
      const text = JSON.stringify(got.differs);
      differs.push({ size: text.length, text });
    }
  }
  const smallest = differs.toSorted((a, b) => a.size - b.size)[0]?.text;
  process.stdout.write(`${name}: ${cases} cases, ${alike} alike, ${differs.length} differ, silent ${JSON.stringify([...silent])}\n${smallest ? `  smallest: ${smallest}\n` : ""}`);
  expect(smallest).toBeUndefined();
}

const names = (count: number) => Array.from({ length: count }, (_, index) => String.fromCharCode(65 + index));
const asGame = ({ team, opponent }: Fixture<string>): ref.Game => [team, opponent === LEAGUE_AVERAGE ? ref.AVERAGE : opponent];
const asDraw = (schedule: readonly GameweekFixtures<string>[]): ref.Draw => new Map(schedule.map(({ gameweek, fixtures }) => [gameweek, fixtures.map(asGame)]));
const shuffled = <T,>(draw: Draw, items: readonly T[]): T[] => items.map((item) => ({ item, at: draw.next() })).toSorted((a, b) => a.at - b.at).map(({ item }) => item);

describe("the round robin", () => {
  test("every team count, games a gameweek, ticked gameweeks and start", () => {
    hold("round robin", 1500, (draw) => {
      const teams = names(draw.between(2, 20));
      const games = draw.oneOf([1, 1, 1, 2, 3, draw.between(1, 6)]);
      const count = draw.oneOf([38, 34]);
      const slots = Array.from({ length: count }, (_, index) => ({ gw: index + 1, ticked: draw.next() > 0.15, deadline: (index + 1) * 7 * DAY }));
      const scoringStart = draw.oneOf([undefined, draw.between(1, count)]);
      const unusedGameweeks = slots.filter(({ ticked }) => !ticked).map(({ gw }) => gw);
      const gameweeks = scoredGameweeksOf({ unusedGameweeks, scoringStart }, count);
      const wanted = ref.roundRobinGameweeks(slots, scoringStart ?? null, 0);
      if (JSON.stringify(gameweeks) !== JSON.stringify(wanted)) return { differs: { slots, scoringStart, gameweeks, wanted } };
      const schedule = drawFixtures(teams, gameweeks, () => ({ gamesPerGameweek: games }), `league-${draw.next()}`);
      const problems = asked(() => ref.drawProblems(teams, gameweeks, games, asDraw(schedule)));
      if ("silent" in problems) {
        if (!problems.silent.includes("who plays the league's average")) return problems;
        // Two or more games a gameweek with an odd team out: who has the average isn't settled, but
        // each gameweek's games and the evenness of who meets whom still are.
        const met = [...ref.meetings(teams, asDraw(schedule)).values()];
        const odd = schedule.flatMap(({ fixtures }) => ref.gameweekProblems(teams, games, fixtures.map(asGame)));
        return odd.length > 0 || Math.max(...met) - Math.min(...met) > 1 ? { differs: { teams: teams.length, games, odd: odd.slice(0, 3), met } } : null;
      }
      return problems.is.length === 0 ? null : { differs: { teams: teams.length, games, problems: problems.is.slice(0, 3) } };
    });
  });

  test("a change of games a gameweek, or a gameweek ticked or unticked, moves none before it", () => {
    hold("redraw", 1500, (draw) => {
      const teams = names(draw.between(2, 14));
      const most = teams.length % 2 === 0 ? teams.length - 1 : teams.length;
      const [first, then] = [draw.between(1, Math.min(3, most)), draw.between(1, Math.min(3, most))];
      const from = draw.between(2, 20);
      const all = Array.from({ length: 24 }, (_, index) => index + 1);
      const unusedBefore = all.filter(() => draw.next() < 0.2);
      const unusedAfter = [...unusedBefore.filter((gw) => gw < from), ...all.filter((gw) => gw >= from && draw.next() < 0.2)];
      const seed = `league-${draw.next()}`;
      const drawnOver = (unusedGameweeks: number[], rules: (gw: number) => number) =>
        asDraw(drawFixtures(teams, usedGameweeksOf({ unusedGameweeks }, 24), (gw) => ({ gamesPerGameweek: rules(gw) }), seed));
      const gamesFor = (gw: number) => (gw < from ? first : then);
      const [before, after] = [drawnOver(unusedBefore, () => first), drawnOver(unusedAfter, gamesFor)];
      const played = usedGameweeksOf({ unusedGameweeks: unusedAfter }, 24);
      const problems = asked(() => ref.redrawProblems(teams, before, after, played.filter((gw) => gw < from), played.filter((gw) => gw >= from), gamesFor));
      if ("silent" in problems) return problems;
      return problems.is.length === 0 ? null : { differs: { teams: teams.length, first, then, from, problems: problems.is.slice(0, 3) } };
    });
  });

  test("the most games a gameweek for a league's maximum of teams", () => {
    const differs: unknown[] = [];
    for (let teams = 2; teams <= 20; teams += 1) {
      for (let games = 1; games <= 22; games += 1) {
        const wanted = asked(() => ref.gamesAGameweekAllowed(games, teams));
        let allowed = true;
        try { checkGamesFor(games, teams); } catch { allowed = false; }
        if ("is" in wanted && wanted.is !== allowed) differs.push({ teams, games, allowed });
      }
    }
    expect(differs).toEqual([]);
  });

  test("a side swapped between two games", () => {
    hold("swap", CASES, (draw) => {
      const teams = names(draw.between(3, 9));
      const games = draw.oneOf([1, 1, Math.min(2, teams.length - 1)]);
      const [{ fixtures }] = drawFixtures(teams, [1], () => ({ gamesPerGameweek: games }), `league-${draw.next()}`);
      if (fixtures.length < 2) return null;
      const [i, j] = shuffled(draw, fixtures.map((_, index) => index));
      const [sideI, sideJ] = [draw.oneOf([0, 1] as const), draw.oneOf([0, 1] as const)];
      const picked = (game: number, side: 0 | 1) => {
        const pair = [fixtures[game].team, fixtures[game].opponent];
        return { moves: pair[side], against: pair[1 - side] };
      };
      const wanted = asked(() => ref.swapSides(fixtures.map(asGame), { game: i, side: sideI }, { game: j, side: sideJ }, { deadline: 1 }, 0));
      if ("silent" in wanted) return wanted;
      const got = swapSides(fixtures, picked(i, sideI), picked(j, sideJ));
      const pairs = (all: readonly ref.Game[]) => JSON.stringify(all.map(([a, b]) => [a, b].toSorted()));
      const same = "games" in got && pairs(got.games.map(asGame)) === pairs(wanted.is!);
      return same ? null : { differs: { fixtures, i, j, sideI, sideJ, got, wanted } };
    });
  });
});

/** A season so far: its schedule, each team's points and whether they are final. Points are few
 *  and small often enough that teams finish level on everything but the last tie-break. */
function season(draw: Draw, { oneGame = false } = {}) {
  const teams = names(draw.between(2, draw.oneOf([4, 6, 11, 20])));
  const games = oneGame ? 1 : Math.min(draw.oneOf([1, 1, 1, 2]), teams.length - 1);
  const played = draw.between(0, draw.oneOf([2, 5, 12, 38]));
  const schedule = drawFixtures(teams, Array.from({ length: Math.max(played, 1) }, (_, index) => index + 1), () => ({ gamesPerGameweek: games }), `league-${draw.next()}`);
  const spread = draw.oneOf(["tiny", "few", "real", "below"]);
  const points = () => {
    if (spread === "tiny") return draw.between(0, 2);
    if (spread === "few") return draw.between(0, 6) * 0.5;
    if (spread === "below") return draw.between(-30, 30) / 10;
    return draw.between(0, 1200) / 10;
  };
  const live = played > 0 && draw.next() < 0.4;
  const results = new Map<number, Map<string, SideScore>>();
  for (let gw = 1; gw <= played; gw += 1) results.set(gw, new Map(teams.map((team) => [team, { points: points(), provisional: live && gw === played }])));
  const scores: GameweekScores<string> = new Map([...results].map(([gw, each]) => [gw, new Map([...each].map(([team, side]) => [team, side.points]))]));
  const gameweeks: ref.PlayedGameweek[] = [...scores].map(([gw, totals]) => ({
    gw,
    state: live && gw === played ? "live" : "final",
    totals,
    games: schedule.find(({ gameweek }) => gameweek === gw)!.fixtures.map(asGame),
  }));
  return { teams, games, schedule, results, scores, gameweeks, tieBreaks: shuffled(draw, TIE_BREAKS) };
}
const READ: ref.Readings = { pointsAgainst: "fewerIsBetter", formWithinGameweek: "drawnOrder" };
/** `rows` cut into `tiers`' sizes, each piece's teams sorted: alike when only level teams move. */
function inTiers(rows: readonly string[], tiers: readonly (readonly { team: string }[])[]) {
  let at = 0;
  return tiers.map((tier) => rows.slice(at, (at += tier.length)).toSorted());
}
const teamsOfTiers = (tiers: readonly (readonly { team: string }[])[]) => tiers.map((tier) => tier.map(({ team }) => team).toSorted());

describe("the table", () => {
  test("head-to-head: every figure and place, the tie-breaks in every order", () => {
    hold("head-to-head table", CASES, (draw) => {
      const { teams, schedule, scores, gameweeks, tieBreaks } = season(draw);
      const wanted = asked(() => ref.headToHeadTable(teams, gameweeks, tieBreaks, READ));
      if ("silent" in wanted) return wanted;
      const order = shuffled(draw, teams);
      const rows = tableOf("headToHead", order as never, schedule as never, scores as never, tieBreaks) as unknown as ({ team: string } & Record<string, number>)[];
      const figures = new Map(wanted.is.flat().map((row) => [row.team, row]));
      for (const { team, played, won, drawn, lost, pointsFor, pointsAgainst, difference, points } of rows) {
        const got = { team, played, won, drawn, lost, pointsFor, pointsAgainst, difference, tablePoints: points };
        // Against the league's average the reference holds the average exactly; the code to a tenth
        // (spec-silent), so its sums may part by a rounding a game.
        const near = (a: number, b: number) => Math.abs(a - b) <= (teams.length % 2 === 0 ? 1e-9 : 0.05 * played + 1e-9 + 0.05);
        const row = figures.get(team)!;
        const alike = got.played === row.played && got.won === row.won && got.drawn === row.drawn && got.lost === row.lost && got.tablePoints === row.tablePoints
          && Math.abs(got.pointsFor - row.pointsFor) < 1e-9 && near(got.pointsAgainst, row.pointsAgainst) && near(got.difference, row.difference);
        if (!alike) return { differs: { scores: gameweeks.map((g) => ({ games: g.games, totals: [...g.totals] })), got, row } };
      }
      const got = inTiers(rows.map(({ team }) => team), wanted.is);
      if (JSON.stringify(got) !== JSON.stringify(teamsOfTiers(wanted.is))) {
        return { differs: { tieBreaks, scores: gameweeks.map((g) => ({ games: g.games, totals: [...g.totals] })), got, wanted: teamsOfTiers(wanted.is) } };
      }
      // Reverse table order (S08.18): the table built in the draft order, turned over.
      const reversed = ref.reverseTableOrder(wanted.is, order);
      return JSON.stringify(rows.map(({ team }) => team).toReversed()) === JSON.stringify(reversed) ? null : { differs: { order, rows: rows.map(({ team }) => team), reversed } };
    });
  });

  test("total points: played, points and places", () => {
    hold("total-points table", CASES, (draw) => {
      const { teams, scores, gameweeks } = season(draw);
      const wanted = ref.totalPointsTable(teams, gameweeks);
      const rows = tableOf("totalPoints", teams as never, [], scores as never, ["pointsFor"]) as unknown as { team: string; played: number; points: number }[];
      const figures = new Map(wanted.flat().map((row) => [row.team, row]));
      const wrong = rows.find(({ team, played, points }) => figures.get(team)!.played !== played || Math.abs(figures.get(team)!.points - points) > 1e-9);
      if (wrong) return { differs: { wrong, wanted: figures.get(wrong.team) } };
      return JSON.stringify(inTiers(rows.map(({ team }) => team), wanted)) === JSON.stringify(teamsOfTiers(wanted)) ? null : { differs: { rows, wanted } };
    });
  });

  test("form: the last five, oldest first, the live ones not final", () => {
    const code = { won: "W", drawn: "D", lost: "L" } as const;
    hold("form", CASES, (draw) => {
      const { teams, schedule, scores, results, gameweeks } = season(draw, { oneGame: true });
      const got = formOf(gameModeOf({ format: "headToHead" }), teams, schedule, scores);
      for (const team of teams) {
        const wanted = asked(() => ref.form(team, "headToHead", gameweeks, READ));
        if ("silent" in wanted) return wanted;
        const live = lastGameLive(schedule, results, team);
        const mine = got.get(team)!.map((result, index, all) => ({ outcome: code[result], final: !(live && index === all.length - 1) }));
        if (JSON.stringify(mine) !== JSON.stringify(wanted.is)) return { differs: { team, mine, wanted: wanted.is } };
      }
      return null;
    });
  });

  test("two games a gameweek: every live result is not final", () => {
    const draw = seededRandom(SEED);
    let differ = 0, all = 0;
    let smallest: { size: number; what: unknown } | undefined;
    for (let index = 0; index < 1500; index += 1) {
      const { teams, games, schedule, scores, results, gameweeks } = season(draw);
      if (games < 2) continue;
      for (const team of teams) {
        const wanted = asked(() => ref.form(team, "headToHead", gameweeks, READ));
        if ("silent" in wanted) continue;
        all += 1;
        const live = lastGameLive(schedule, results, team);
        const finals = formOf(gameModeOf({ format: "headToHead" }), teams, schedule, scores).get(team)!.map((_, at, form) => !(live && at === form.length - 1));
        const want = wanted.is.map(({ final }) => final);
        if (JSON.stringify(finals) === JSON.stringify(want)) continue;
        differ += 1;
        const size = teams.length * 100 + gameweeks.length;
        if (smallest === undefined || size < smallest.size) smallest = { size, what: { teams: teams.length, gameweeks: gameweeks.length, team, finals, want } };
      }
    }
    process.stdout.write(`form, two games a gameweek: ${differ} of ${all} differ ${JSON.stringify(smallest?.what)}\n`);
  });

  test("the league's average, as shown", () => {
    hold("league average", CASES, (draw) => {
      const { schedule, results, scores } = season(draw);
      for (const drawn of schedule) {
        const scored = results.get(drawn.gameweek);
        const odd = drawn.fixtures.find(({ opponent }) => opponent === LEAGUE_AVERAGE);
        if (scored === undefined || odd === undefined) continue;
        const got = gameScore(teamsInGameweek(drawn), scored, drawn.gameweek, odd.team, LEAGUE_AVERAGE).opponent;
        const wanted = ref.leagueAverageShown(scores.get(drawn.gameweek)! as Map<string, number>);
        if (Math.abs(got - wanted) > 1e-9) return { differs: { totals: [...scored], got, wanted } };
      }
      return null;
    });
  });

  test("Home's rows of it", () => {
    hold("Home's table", 500, (draw) => {
      const teams = names(draw.between(1, 20));
      const mine = draw.oneOf([null, draw.oneOf(teams)]);
      const got = shownRows(teams.map((teamId) => ({ teamId })), mine).map(({ teamId }) => teamId);
      const wanted = ref.homeTable(teams, mine);
      return JSON.stringify(got) === JSON.stringify(wanted) ? null : { differs: { teams, mine, got, wanted } };
    });
  });

  test("the tie-breaks: all three, and Up and Down", () => {
    hold("tie-breaks", 500, (draw) => {
      const saved = shuffled(draw, TIE_BREAKS).slice(0, draw.between(0, 3)) as TieBreak[];
      const whole = tieBreaksOf({ ...FIRST_RULES, tieBreaks: saved });
      if (JSON.stringify(whole) !== JSON.stringify(ref.completeTieBreaks(saved))) return { differs: { saved, whole } };
      const at = draw.between(0, 2);
      const by = draw.oneOf(["up", "down"] as const);
      const to = by === "up" ? at - 1 : at + 1;
      const moved = to < 0 || to > 2 ? whole : swapped(whole, at, to);
      return JSON.stringify(moved) === JSON.stringify(ref.moveTieBreak(whole, whole[at], by)) ? null : { differs: { whole, at, by } };
    });
  });
});

describe("awards", () => {
  test("a moment's month on UK time, round the clock changes and month ends", () => {
    hold("UK month", CASES, (draw) => {
      const edge = Date.UTC(draw.between(2025, 2028), draw.between(0, 11), 1) + draw.between(-180, 180) * 60_000;
      return monthOf(edge) === ref.ukMonth(edge) ? null : { differs: { edge } };
    });
  });

  test("Manager of the Month: which months are ready, and who won each", SLOW, () => {
    let level = 0;
    hold("Manager of the Month", 1500, (draw) => {
      const { teams, schedule, scores, gameweeks, tieBreaks } = season(draw, { oneGame: true });
      const format = draw.oneOf(["headToHead", "totalPoints"] as const);
      const start = Date.UTC(2026, 9, draw.between(1, 28), draw.between(0, 23), 30);
      let at = start;
      const deadlines = new Map(schedule.map(({ gameweek }) => [gameweek, (at += draw.oneOf([3, 4, 7, 7, 7, 14, 33]) * DAY)]));
      const all = schedule.map(({ gameweek }) => gameweek);
      const isFinal = (gw: number) => gameweeks.some((g) => g.gw === gw && g.state === "final");
      const inTime = gameweeks.map((g): ref.MonthGameweek => ({ ...g, games: format === "headToHead" ? g.games : [], deadline: deadlines.get(g.gw)!, windowOpens: deadlines.get(g.gw)! }));
      const ready = monthsToAward(all, (gw) => deadlines.get(gw) ?? null, isFinal);
      const months = [...new Set(all.filter((gw) => scores.has(gw)).map((gw) => ref.ukMonth(deadlines.get(gw)!)))];
      for (const month of months) {
        const wanted = asked(() => ref.managerOfTheMonth(month, format, teams, inTime, tieBreaks, READ));
        const award = ready.find((each) => each.month === month);
        // The reference only sees the gameweeks played, so a month with one still to come waits.
        const stillToCome = all.some((gw) => !scores.has(gw) && ref.ukMonth(deadlines.get(gw)!) === month);
        if ("is" in wanted && (wanted.is === "not final" || stillToCome) !== (award === undefined)) return { differs: { month, wanted, award } };
        if (award === undefined) continue;
        const winner = managerOfTheMonth(format, teams, schedule, scores, tieBreaks, award.gameweeks)!;
        if ("silent" in wanted) {
          if (wanted.silent.includes("still level after every tie-break")) level += 1;
          continue;
        }
        if (winner.team !== wanted.is) return { differs: { month, format, tieBreaks, wanted, winner, games: inTime.map((g) => ({ ...g, totals: [...g.totals] })) } };
      }
      return null;
    });
    process.stdout.write(`  months level after every tie-break: ${level}\n`);
  });

  test("Player of the Season: most points, then points a game, then shared", () => {
    hold("Player of the Season", CASES, (draw) => {
      const players = new Map(names(draw.between(1, 8)).map((name) => [name, Array.from({ length: draw.between(0, 6) }, (): ref.SeasonMatch => {
        const minutes = draw.oneOf([0, 1, 90]);
        return { gw: draw.between(1, 6), minutes, points: minutes === 0 ? 0 : draw.between(-4, 10) / draw.oneOf([1, 2, 10].slice(0, 2)) };
      })]));
      const from = draw.between(1, 3);
      const league = [1, 2, 3, 4, 5, 6].filter((gw) => gw >= from);
      const tallies = [...players].flatMap(([name, matches], index) => {
        const his = matches.filter(({ gw, minutes }) => minutes > 0 && league.includes(gw));
        return his.length === 0 ? [] : [{ name, playerCode: index, points: Math.round(his.reduce((sum, { points }) => sum + points, 0) * 10) / 10, games: his.length }];
      });
      // A man who never got on isn't in the running: no real season's best is below nought.
      const inIt = new Map([...players].filter(([name]) => tallies.some((each) => each.name === name)));
      const wanted = asked(() => ref.playerOfTheSeason(inIt, league, true));
      if ("silent" in wanted) return wanted;
      const got = playersOfTheSeason(tallies).map(({ playerCode }) => tallies.find((each) => each.playerCode === playerCode)!.name).toSorted();
      // Everyone on the bench all season: the code names no one, the reference has only noughts.
      if (tallies.length === 0) return null;
      return JSON.stringify(got) === JSON.stringify(wanted.is) ? null : { differs: { players: [...players], league, got, wanted: wanted.is } };
    });
  });
});

describe("the scoring start", () => {
  test("unticking it moves it to the next ticked gameweek", () => {
    hold("start after untick", CASES, (draw) => {
      const unused = Array.from({ length: 38 }, (_, index) => index + 1).filter(() => draw.next() < 0.3);
      const used = usedGameweeksOf({ unusedGameweeks: unused }, 38);
      const start = draw.oneOf(used), gone = draw.oneOf([start, draw.oneOf(used)]);
      const got = startAfterUntick({ unusedGameweeks: unused, scoringStart: start }, gone, 38);
      const slots = Array.from({ length: 38 }, (_, index) => ({ gw: index + 1, ticked: used.includes(index + 1) && index + 1 !== gone, deadline: index * DAY }));
      const wanted = asked(() => ref.scoringStart(slots, start, null));
      if ("silent" in wanted) return got === null ? wanted : { differs: { start, gone, got } };
      return got === wanted.is ? null : { differs: { start, gone, got, wanted } };
    });
  });
});

describe("a league's season through its real buttons", () => {
  const GAMEWEEKS = 38;
  const STEPS = 16;
  let unticked = 0;
  type TeamId = Id<"teams">;

  /** One season of random steps by the commissioner, held to the reference after each. */
  async function playSeason(seed: number, found: (kind: string, what: unknown) => void): Promise<void> {
    const draw = seededRandom(seed);
    const emails = managersNamed(12);
    const start = draw.between(2, 8);
    const { t, leagueId, teams } = await freshLeague({ managers: emails.slice(0, start), maxTeams: 12 });
    const firstKickoff = Date.now() + 2 * HOUR_MS;
    await holdGameweeks(t, { next: 1, kicksOffIn: 2 * HOUR_MS });
    const madeAt = (await t.run((ctx) => ctx.db.get("leagues", leagueId)))!._creationTime;
    const slots = Array.from({ length: GAMEWEEKS }, (_, index) => ({ gw: index + 1, ticked: true, deadline: firstKickoff + index * WEEK_MS - 15 * MINUTE_MS }));
    const deadlines = slots.map(({ deadline }) => deadline);
    let scoringStart: number | null = null;
    let joined = start;
    const startingBreaks = (await latestRules(t, leagueId)).rules.tieBreaks;
    const breakChanges: { savedAt: number; value: ref.TieBreak[] }[] = [];
    const gameChanges: { savedAt: number; value: number }[] = [];
    const totals = new Map<number, Map<string, number>>();
    const fixedGames = new Map<number, readonly ref.Game[]>();
    const steps: string[] = [];
    const commissioner = await actingAs(t, COMMISSIONER);
    const table = async () => (await actingAs(t, emails[0])).query(api.table.leagueTable.ofLeague, { leagueId });
    const worked = async (doing: Promise<unknown>) => {
      try { await doing; return true; } catch { return false; }
    };
    const plays = () => ref.roundRobinGameweeks(slots, scoringStart, madeAt);
    const scoredBegun = () => plays().filter((gw) => ref.hasBegun(slots[gw - 1], Date.now()));

    for (let step = 0; step < STEPS; step += 1) {
      const now = Date.now();
      const next = slots.find((slot) => !ref.hasBegun(slot, now));
      if (next === undefined) break;
      const gw = Math.min(GAMEWEEKS, Math.max(1, next.gw + draw.between(-1, 4)));
      const what = draw.oneOf(["time", "time", "time", "tick", "tick", "start", "games", "swap", "swap", "join", "draftEnds", "breaks"]);
      let said = what;
      if (what === "time") {
        const to = slots[Math.min(GAMEWEEKS, next.gw + draw.between(0, 2)) - 1];
        vi.setSystemTime(to.deadline + draw.oneOf([-1, 0, 1, 30 * MINUTE_MS]));
        await t.run((ctx) => recordPassedDeadlines(ctx));
        said = `to GW${to.gw} ${Date.now() - to.deadline}`;
      } else if (what === "tick") {
        const slot = slots[gw - 1];
        const may = ref.canChangeTick(slots, gw, now);
        const after = slots.map((each) => (each.gw === gw ? { ...each, ticked: !each.ticked } : each));
        const moved = asked(() => (scoringStart === null || slot.ticked === false ? scoringStart : ref.scoringStart(after, scoringStart, null)));
        const did = await worked(setUsed(t, leagueId, gw, !slot.ticked));
        said = `${slot.ticked ? "untick" : "tick"} GW${gw}`;
        if (did !== (may && "is" in moved)) found("tick", { steps, said, did, may, moved });
        if (did) {
          slot.ticked = !slot.ticked;
          if ("is" in moved) scoringStart = moved.is;
        }
      } else if (what === "start") {
        const may = ref.canSetScoringStart(slots, scoringStart, gw, scoringStart === null && scoredBegun().length > 0, now);
        const did = await worked(commissioner.mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId, gameweek: gw }));
        said = `start GW${gw}`;
        if (did !== may) found("start", { steps, said, did, may });
        if (did) scoringStart = gw;
      } else if (what === "draftEnds") {
        const wanted = asked(() => ref.scoringStart(slots, scoringStart, now));
        await t.run(async (ctx) => startAfterDraft(ctx, (await ctx.db.get("leagues", leagueId))!, now));
        const got = (await t.run((ctx) => ctx.db.get("leagues", leagueId)))!.scoringStart ?? null;
        if ("is" in wanted && got !== wanted.is) found("draftEnds", { steps, got, wanted });
        scoringStart = got;
      } else if (what === "games") {
        const games = draw.between(1, 3);
        const { rules } = await latestRules(t, leagueId);
        await changeRules(t, leagueId, { ...rules, gamesPerGameweek: games });
        gameChanges.push({ savedAt: now, value: games });
        said = `games ${games}`;
      } else if (what === "breaks") {
        const { rules } = await latestRules(t, leagueId);
        const tieBreaks = shuffled(draw, TIE_BREAKS);
        await changeRules(t, leagueId, { ...rules, tieBreaks });
        breakChanges.push({ savedAt: now, value: tieBreaks });
        said = `breaks ${tieBreaks}`;
      } else if (what === "join") {
        if (joined < 12) {
          teams.push(await addManager(t, leagueId, emails[joined]));
          joined += 1;
        }
      } else {
        const read = (await table()).gameweeks.find((each) => each.gameweek === gw);
        if (read !== undefined && read.fixtures.length > 1) {
          const [one, other] = shuffled(draw, read.fixtures.map((_, index) => index));
          const [sideOne, sideOther] = [draw.oneOf([0, 1] as const), draw.oneOf([0, 1] as const)];
          const drawnGames = read.fixtures.map(({ teamId, opponentId }): ref.Game => [teamId, opponentId ?? ref.AVERAGE]);
          const wanted = asked(() => ref.swapSides(drawnGames, { game: one, side: sideOne }, { game: other, side: sideOther }, slots[gw - 1], now));
          const side = (game: number, at: 0 | 1) => {
            const pair = drawnGames[game].map((each) => (each === ref.AVERAGE ? LEAGUE_AVERAGE : (each as TeamId)));
            return { moves: pair[at], against: pair[1 - at] } as { moves: TeamId | typeof LEAGUE_AVERAGE; against: TeamId | typeof LEAGUE_AVERAGE };
          };
          said = `swap GW${gw}`;
          if ("is" in wanted) {
            const before = await table();
            const did = await worked(commissioner.mutation(api.table.fixtureEdits.swap, { leagueId, gameweek: gw, one: side(one, sideOne), other: side(other, sideOther) }));
            if (did !== (wanted.is !== null)) found("swap", { steps, said, did });
            const after = await table();
            const pairs = (all: readonly ref.Game[]) => JSON.stringify(all.map(([a, b]) => [a, b].toSorted()));
            const gamesOf = (all: typeof after, at: number) => (all.gameweeks.find((each) => each.gameweek === at)?.fixtures ?? []).map(({ teamId, opponentId }): ref.Game => [teamId, opponentId ?? ref.AVERAGE]);
            if (did && pairs(gamesOf(after, gw)) !== pairs(wanted.is!)) found("swapped", { steps, said });
            for (const { gameweek } of before.gameweeks) if (gameweek !== gw && pairs(gamesOf(before, gameweek)) !== pairs(gamesOf(after, gameweek))) found("swap moved another", { steps, said, gameweek });
          }
        }
      }
      steps.push(said);

      // Every team's total in each gameweek begun, set as the commissioner may (S14.3).
      const at = Date.now();
      await t.run(async (ctx) => {
        for (const gameweek of scoredBegun()) {
          if (totals.has(gameweek)) continue;
          const each = new Map<string, number>();
          const wide = draw.oneOf([2, 6, 900]);
          for (const teamId of teams) {
            const points = draw.between(0, wide) / 10;
            each.set(teamId, points);
            await ctx.db.insert("teamOverrides", { leagueId, gameweek, teamId, points, reason: "set", by: COMMISSIONER, at });
          }
          totals.set(gameweek, each);
        }
      });

      const read = await table();
      const drawn = new Map(read.gameweeks.map(({ gameweek, fixtures }) => [gameweek, fixtures.map(({ teamId, opponentId }): ref.Game => [teamId, opponentId ?? ref.AVERAGE])]));
      if (JSON.stringify([...drawn.keys()]) !== JSON.stringify(plays())) found("gameweeks played", { steps, got: [...drawn.keys()], wanted: plays() });
      const gamesIn = (gameweek: number) => ref.ruleInForce(1, gameChanges, deadlines, slots[gameweek - 1].deadline);
      for (const [gameweek, games] of drawn) {
        const begun = ref.hasBegun(slots[gameweek - 1], at);
        if (begun) {
          const fixed = fixedGames.get(gameweek);
          if (fixed === undefined) fixedGames.set(gameweek, games);
          else if (JSON.stringify(fixed) !== JSON.stringify(games)) found("a begun gameweek moved", { steps, gameweek });
          continue;
        }
        const wrong = asked(() => ref.gameweekProblems(teams, gamesIn(gameweek), games));
        if ("is" in wrong && wrong.is.length > 0) found("a gameweek to come", { steps, gameweek, wrong: wrong.is });
      }

      const played = scoredBegun().map((gameweek): ref.PlayedGameweek => {
        const games = drawn.get(gameweek) ?? [];
        const inIt = new Set(games.flat());
        return { gw: gameweek, state: "live", totals: new Map([...totals.get(gameweek)!].filter(([team]) => inIt.has(team))), games };
      });
      const order = ref.ruleInForce(startingBreaks as ref.TieBreak[], breakChanges, deadlines, at);
      const wanted = asked(() => ref.headToHeadTable(teams, played, order, READ));
      if ("is" in wanted) {
        const got = inTiers(read.table.map(({ teamId }) => teamId), wanted.is);
        if (JSON.stringify(got) !== JSON.stringify(teamsOfTiers(wanted.is))) {
          // The one way it parts is held below ("S03.9"): the code waits for a gameweek it scores.
          const codes = ref.ruleInForce(startingBreaks as ref.TieBreak[], breakChanges, scoredBegun().map((gameweek) => deadlines[gameweek - 1]), at);
          const known = asked(() => ref.headToHeadTable(teams, played, codes, READ));
          if ("is" in known && JSON.stringify(inTiers(read.table.map(({ teamId }) => teamId), known.is)) === JSON.stringify(teamsOfTiers(known.is))) unticked += 1;
          else found("table order", { steps, order, breakChanges: breakChanges.length });
        }
        for (const row of wanted.is.flat()) {
          const mine = read.table.find(({ teamId }) => teamId === row.team)!;
          if (mine.points !== row.tablePoints || mine.played !== row.played || Math.abs(mine.pointsFor - row.pointsFor) > 1e-9) found("table row", { steps, mine, row });
        }
      }
    }
    // Last, the format: it changes until the first scored gameweek begins (S03.1).
    const first = plays()[0];
    const may = ref.canChangeFormat(first === undefined ? null : deadlines[first - 1], Date.now());
    const { rules } = await latestRules(t, leagueId);
    const did = await worked(changeRules(t, leagueId, { ...rules, format: "totalPoints" }));
    if (did !== may) found("format", { steps, first, did, may });
  }

  test("fixtures, ticks, the start, swaps, joins and the table agree after every step", SLOW, async () => {
    const kinds = new Map<string, { count: number; smallest: string }>();
    const SEASONS = Number(process.env.SEASONS ?? 40);
    for (let index = 0; index < SEASONS; index += 1) {
      await playSeason(SEED + index, (kind, what) => {
        const text = JSON.stringify({ seed: SEED + index, ...(what as object) });
        const held = kinds.get(kind);
        kinds.set(kind, { count: (held?.count ?? 0) + 1, smallest: held === undefined || text.length < held.smallest.length ? text : held.smallest });
      });
    }
    process.stdout.write(`seasons: ${SEASONS} of ${STEPS} steps, ${unticked} tables on the old tie-breaks past an unticked gameweek's deadline\n${[...kinds].map(([kind, { count, smallest }]) => `  ${kind}: ${count}, ${smallest.slice(0, 1200)}\n`).join("")}`);
    expect([...kinds.keys()]).toEqual([]);
  });
});

// The differences left standing, each its smallest case through the real functions. They fail until
// settled. Two are not a broken rule but a case the spec doesn't settle: the month's level teams, and
// a league still to draft (S04.12 has a league with no start score every ticked gameweek).
describe("differences left standing", () => {
  type TeamId = Id<"teams">;
  async function league(managers: number, { kicksOffIn = 2 * HOUR_MS, morning = undefined as number | undefined } = {}) {
    const emails = managersNamed(managers);
    const made = await freshLeague({ managers: emails, maxTeams: Math.max(managers, 4), morning });
    fakeClaude();
    const firstKickoff = Date.now() + kicksOffIn;
    await holdGameweeks(made.t, { next: 1, kicksOffIn });
    const deadlineOf = (gw: number) => firstKickoff + (gw - 1) * WEEK_MS - 15 * MINUTE_MS;
    const passes = async (gw: number, after = 0) => {
      vi.setSystemTime(deadlineOf(gw) + after);
      await made.t.run((ctx) => recordPassedDeadlines(ctx));
    };
    const table = async () => (await actingAs(made.t, emails[0])).query(api.table.leagueTable.ofLeague, { leagueId: made.leagueId });
    const setTotals = (gameweek: number, points: Map<TeamId, number>) => made.t.run(async (ctx) => {
      for (const [teamId, each] of points) await ctx.db.insert("teamOverrides", { leagueId: made.leagueId, gameweek, teamId, points: each, reason: "set", by: COMMISSIONER, at: Date.now() });
    });
    /** The gameweek's one match locked, then the league's own store of its final scores. */
    const finishes = async (gameweek: number) => {
      const fullTimeAt = deadlineOf(gameweek) + 2 * HOUR_MS;
      vi.setSystemTime(fullTimeAt + 2 * HOUR_MS);
      await made.t.run((ctx) => ctx.db.insert("matchStatsStatus", { fixtureCode: gameweek, competition: PREMIER_LEAGUE, state: "locked", fullTimeAt, completeAt: fullTimeAt, lockedAt: fullTimeAt + HOUR_MS, lastReadAt: fullTimeAt }));
      await made.t.mutation(internal.table.finalScores.storeLeague, { leagueId: made.leagueId });
    };
    const awards = () => made.t.run(async (ctx) => (await ctx.db.query("awards").collect()).flatMap((award) => ("month" in award ? [award] : [])));
    return { ...made, emails, passes, table, setTotals, finishes, awards };
  }
  const say = (name: string, what: unknown) => process.stdout.write(`${name}: ${JSON.stringify(what)}\n`);

  test("S03.9: a new tie-break order counts from the next deadline, the next gameweek being unticked", SLOW, async () => {
    const { t, leagueId, teams, passes, table, setTotals } = await league(4);
    await passes(1);
    const [one, other] = (await table()).gameweeks[0].fixtures.map(({ teamId, opponentId }) => [teamId, opponentId!]);
    await setTotals(1, new Map([[one[0], 50], [one[1], 49], [other[0], 40], [other[1], 10]]));
    const { rules } = await latestRules(t, leagueId);
    await setUsed(t, leagueId, 2, false);
    const from = await changeRules(t, leagueId, { ...rules, tieBreaks: ["pointsAgainst", "pointsFor", "headToHead"] });
    const top = async () => (await table()).table[0].teamId;
    const before = await top();
    await passes(2);
    const after = await top();
    await passes(3);
    const nameOf = (teamId: TeamId) => (teamId === one[0] ? "won 50-49" : teamId === other[0] ? "won 40-10" : `team ${teams.indexOf(teamId)}`);
    say("tie-breaks and an unticked gameweek", { savedToCountFrom: from, topBefore: nameOf(before), topAfterGw2Deadline: nameOf(after), specTopAfterGw2Deadline: "won 40-10", topAfterGw3Deadline: nameOf(await top()) });
    expect(after).toBe(other[0]);
  });

  test("S09.5, S09.6: level after every tie-break, the Table's top team and the month's winner are the same", SLOW, async () => {
    const { t, leagueId, teams, passes, table, setTotals, finishes, awards } = await league(4, { morning: Date.parse("2026-08-28T09:00:00Z") });
    const { rules } = await latestRules(t, leagueId);
    await changeRules(t, leagueId, { ...rules, format: "totalPoints" });
    await (await actingAs(t, COMMISSIONER)).mutation(api.draft.draftOrder.setTeamOrder, { leagueId, teamIds: teams.toReversed() });
    await passes(1);
    await setTotals(1, new Map([[teams[0], 61.5], [teams[1], 40], [teams[2], 35], [teams[3], 61.5]]));
    await finishes(1);
    const [award] = await awards();
    const top = (await table()).table[0];
    say("Manager of the Month, level", { month: award?.month, wonBy: `Team ${teams.indexOf(award.teamId) + 1}`, tableTop: top.teamName, points: [award.points, top.points] });
    expect(award.teamId).toBe(top.teamId);
  });

  test("the approved table picture (1440-live.png): with two games a gameweek, every live result in the form is not final", () => {
    const schedule = drawFixtures(["A", "B", "C"], [1], () => ({ gamesPerGameweek: 2 }), "league");
    const results = new Map([[1, new Map(["A", "B", "C"].map((team, index) => [team, { points: index * 10, provisional: true }]))]]);
    const form = formOf(gameModeOf({ format: "headToHead" }), ["A", "B", "C"], schedule, new Map([[1, new Map([["A", 0], ["B", 10], ["C", 20]])]])).get("C")!;
    const live = lastGameLive(schedule, results, "C");
    // ui/FormChips.tsx outlines only the last chip while `live`.
    const shownLive = form.map((_, index) => live && index === form.length - 1);
    say("form, two live games", { form, shownLive, wanted: form.map(() => true) });
    expect(shownLive).toEqual(form.map(() => true));
  });

  test("S04.12, S09.5: a league still to draft scores no gameweek, wins no award, and can choose its start", SLOW, async () => {
    const { t, leagueId, teams, passes, table, finishes, awards } = await league(4, { morning: Date.parse("2026-08-28T09:00:00Z") });
    // The draft is set for gameweek 3's week; two gameweeks go by first.
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.draft.draftStart.setStart, { leagueId, startsAt: Date.now() + 16 * 24 * HOUR_MS });
    await passes(1);
    await finishes(1);
    const read = await table();
    const [award] = await awards();
    const letters = await t.run(async (ctx) => (await ctx.db.query("letters").collect()).map(({ subject, body }) => ({ subject, body })).filter(({ subject, body }) => /Manager of the Month|Gameweek 1/.test(subject + body)));
    const refused = await commissioner.mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId, gameweek: 5 }).then(() => "saved", (error: { data?: unknown; message: string }) => JSON.stringify(error.data ?? error.message));
    // The draft ends: its start is set, and the table empties. The award stays.
    await t.run(async (ctx) => startAfterDraft(ctx, (await ctx.db.get("leagues", leagueId))!, Date.now()));
    const after = await table();
    say("before the draft", {
      table: read.table.map(({ teamName, played, drawn, points }) => `${teamName} P${played} D${drawn} ${points}pts`),
      award: award && { month: award.month, team: teams.indexOf(award.teamId) + 1, points: award.points },
      letters: [...new Set(letters.map(({ subject, body }) => `${subject} | ${body}`))].slice(0, 4),
      startAtGw5: refused,
      afterDraft: { played: after.table[0].played, awardsKept: (await awards()).length },
    });
    expect({ played: read.table[0].played, awards: award === undefined ? 0 : 1, start: refused }).toEqual({ played: 0, awards: 0, start: "saved" });
  });

  test("S03.1: the format changes until the first gameweek begins, whatever the deadline is changed to", SLOW, async () => {
    const { t, leagueId } = await league(4, { kicksOffIn: 10 * HOUR_MS });
    const commissioner = await actingAs(t, COMMISSIONER);
    const latest = await latestRules(t, leagueId);
    const settings = { ...leagueSettingsOf(latest.rules), format: "totalPoints" as const, deadline: { minutesBeforeFirstKickoff: 24 * 60 } };
    const got = await commissioner.mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings, revision: latest.revision }).then((from) => `saved from ${from}`, (error: { data?: unknown; message: string }) => JSON.stringify(error.data ?? error.message));
    // The control: the same format change with the deadline left alone.
    const alone = await commissioner.mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings: { ...settings, deadline: leagueSettingsOf(latest.rules).deadline }, revision: (await latestRules(t, leagueId)).revision }).then((from) => `saved from ${from}`, (error: { data?: unknown; message: string }) => JSON.stringify(error.data ?? error.message));
    say("format and deadline saved together 10 hours before gameweek 1", { got, formatAlone: alone, canChangeFormat: ref.canChangeFormat(Date.now() + 10 * HOUR_MS - 15 * MINUTE_MS, Date.now()) });
    expect(got).toMatch(/^saved/);
  });

  test("a gameweek past its deadline, before any match kicks off", SLOW, async () => {
    const { passes, table } = await league(4);
    await passes(1);
    say("deadline gone, 15 minutes to kickoff", (await table()).table.map(({ teamName, played, drawn, points }) => `${teamName} P${played} D${drawn} ${points}pts`));
  });
});
