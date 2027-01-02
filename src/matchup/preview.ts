// The matchup in the preview (src/app/preview.ts): My team's first lineup against the draw's
// opponent for the gameweek, his men Scouting's. Each man plays his club's match in Football's
// gameweek, so its clubs, score and clock are Football's and his fixture opens its page (#2455), and
// scores his player card's points in it (#2478); each side's total is the table's score, so League
// home, the table and the matchup agree (#2450). It opens as Football stands: a match over, one
// live, one at half-time, the rest to come, the result provisional. `?minute=replay` replays the
// gameweek: its matches kick off half an hour apart by Football's kickoff order and play out a
// minute every half second, so every man moves from yet to play, through his minute, his card's
// record coming in, to finished on his card's points; the bench keeper comes on where the
// manager's keeper's card has him sitting his match out; then the result is final, and the replay
// starts again. `?minute=N` holds it at minute N of the replay, `?minute=final` at the end, for
// screenshots.

import { useEffect, useMemo, useState } from "react";
import { LINE_CELL, areasOf, type Area, type Cell, type Lane } from "../../convex/lineup/pitch";
import { namedRole, roleIn, starterLabelOf } from "../../convex/lineup/roles";
import { marksInOrder, marksOf } from "../../convex/match/matchMarks";
import type { MatchStats } from "../../convex/scoring/values";
import { signedWords } from "../../convex/shared/numberWords";
import type { HomeCommentary, MatchBreakdown, MatchupSide, MatchupBenchSlot, MatchupSlot, MatchupStarter } from "../../convex/matchup/matchupShape";
import type { LastGameweek } from "../../convex/matchup/lastGameweek";
import { MINUTE_MS } from "../../convex/shared/time";
import { previewClubMatch, previewFullTimeGoals, previewGameweekMatches } from "../competition/preview";
import type { GameweekMatch } from "../competition/seam";
import { FIRST_RUNS } from "../../convex/scoring/draftedRoleRuns";
import { previewClubs, previewDone, previewGameMode, previewGameweek, previewLineOf, previewManagerNames, previewTeamColours, previewTeamNames } from "../shared/preview";
import { previewIdOf, previewOpponent, previewOpponentOf, previewSeason } from "../shared/previewDraw";
import { previewFirstLineup, previewSquad } from "../myTeam/tactics/preview";
import { previewPlayers } from "../scouting/preview";
import { GOALS } from "../../convex/stats/matchRecords";
import { previewCardGoalWorth, previewCardMatchIn, previewCardPriced, previewCardScore, PREVIEW_STAT_COLUMNS, previewMinutesOf } from "../playerCard/preview";
import { THEIR_AREAS, type Man, type Men } from "./previewMen";
import { goalsOf, kickoffsOf, KICKOFF_GAP, linesOf, MATCH_MINUTES, recordAt, SAT_OUT, scoreAt, type Clock, type ReplayMatch } from "./previewMatches";
import type { Matchup, MatchupSeam } from "./seam";

/** The replay's last minute of play, then a minute at full time before the result is final. */
const LAST_MINUTE = (kickoffsOf(previewGameweekMatches(previewGameweek)).length - 1) * KICKOFF_GAP + MATCH_MINUTES;
const FINAL_MINUTE = LAST_MINUTE + 2;
const TICK_MS = 500;

const [MINE] = previewTeamNames;

/** The manager's men: My team's first lineup (../myTeam/tactics/preview.ts), each in his cell. */
function myMan(playerId: number, cell: Cell | null): Man {
  const { name, clubId, number, positions } = previewSquad.find((each) => each.playerId === playerId)!;
  return { playerId, name, clubId, number, area: cell?.area ?? areasOf(positions)[0], position: positions[0] ?? null, cell, line: previewLineOf(positions) };
}
const MY_MEN: Men = {
  starters: previewFirstLineup.starters.map(({ playerId, area, lane }) => myMan(playerId, { area, lane })),
  bench: previewFirstLineup.bench.map((playerId) => myMan(playerId, null)),
};
/** The opponent's men: Scouting's for his team (../scouting/preview.ts), so each is owned by him there. */
const THEIR_MEN: Men = (() => {
  const men = previewPlayers
    .filter(({ ownerTeamName }) => ownerTeamName === previewOpponent)
    .map(({ playerId, name, club, ownPositions }, index): Man => ({
      playerId,
      name,
      clubId: club.clubId,
      number: index + 1,
      area: THEIR_AREAS[index] ?? areasOf(ownPositions)[0],
      position: ownPositions[0] ?? null,
      cell: null,
      line: previewLineOf(ownPositions),
    }));
  return { starters: men.slice(0, THEIR_AREAS.length), bench: men.slice(THEIR_AREAS.length) };
})();
const EVERY_MAN = [...MY_MEN.starters, ...MY_MEN.bench, ...THEIR_MEN.starters, ...THEIR_MEN.bench];

/** The manager's keeper, and the bench keeper who comes on for him where his card has him sitting
 *  his match out. */
const STARTING_KEEPER = MY_MEN.starters.find(({ area }) => area === "goalkeeper")!;
const BENCH_KEEPER = MY_MEN.bench.find(({ area }) => area === "goalkeeper")!;

/** The gameweek's matches the men play, and each one's minutes played at `clock`: Football's
 *  clock now (past full time once over, below nothing before kickoff), or the replay's. */
function gameweekAt(gameweek: number, clock: Clock) {
  const matches = previewGameweekMatches(gameweek);
  const kickoffs = kickoffsOf(matches);
  const matchOf = (clubId: number): ReplayMatch => {
    const match = previewClubMatch(gameweek, clubId)!;
    return { ...match, fullTime: previewFullTimeGoals(match) };
  };
  const playedIn = (match: GameweekMatch): number => {
    if (clock.kind === "replay") return clock.minute - kickoffs.indexOf(match.kickoff) * KICKOFF_GAP;
    const { score } = match;
    if (score === null || score.state === "upcoming") return -1;
    return score.state === "fullTime" ? MATCH_MINUTES + 1 : (score.minutes ?? 0);
  };
  /** When a moment of a match falls, to put the lines in order: the replay's minute, or the time. */
  const when = (match: GameweekMatch, minute: number) =>
    clock.kind === "replay" ? kickoffs.indexOf(match.kickoff) * KICKOFF_GAP + minute : (match.kickoff ?? 0) + minute * MINUTE_MS;
  const played = new Map(EVERY_MAN.map(({ clubId }) => matchOf(clubId)).map((match) => [match.fixtureId, match]));
  /** Each match's goals, worked out once from the men's cards at full time (#2478). */
  const goalsBy = (man: Man) => previewCardMatchIn(man.playerId, gameweek, true)?.stats?.[GOALS] ?? 0;
  const goals = new Map([...played.values()].map((match) => [match.fixtureId, goalsOf(match, EVERY_MAN, goalsBy)]));
  const goalsIn = (match: GameweekMatch) => goals.get(match.fixtureId)!;
  return { gameweek, clock, matchOf, playedIn, when, goalsIn, played: [...played.values()] };
}
type GameweekAt = ReturnType<typeof gameweekAt>;

/** His goals, assists and cards in a match, as the server sends them (slotParts.ts): absent for none. */
const marked = (stats: MatchStats | null): Pick<MatchBreakdown, "marks"> => {
  const marks = marksOf(stats ?? undefined);
  return marksInOrder(marks).length > 0 ? { marks } : {};
};

/** A man's points and breakdown `played` minutes into his match at `at`, his player card's (#2478):
 *  none before kickoff; his card's match as Football stands now, or at the replay's full time,
 *  nothing where he sits it out; in the replay before then, his card's full-time record so far,
 *  his goals at their lines' minutes. */
function cardScoreAt(code: number, match: GameweekMatch, played: number, at: GameweekAt): Pick<MatchBreakdown, "points" | "categories" | "override" | "marks"> {
  if (played < 0) return previewCardPriced(code, null);
  const card = previewCardMatchIn(code, at.gameweek, at.clock.kind === "replay");
  if (at.clock.kind === "now" || played > MATCH_MINUTES) return card === null ? previewCardPriced(code, SAT_OUT) : { ...previewCardScore(card), ...marked(card.stats) };
  const soFar = recordAt(card?.stats ?? SAT_OUT, played, at.goalsIn(match), code);
  return { ...previewCardPriced(code, soFar), ...marked(soFar) };
}

/** A man in his club's match at `at`. */
function slotAt({ playerId, name, area, clubId, number, line }: Man, at: GameweekAt, onBench: boolean): MatchupSlot {
  const match = at.matchOf(clubId);
  const { fixtureId, kickoff } = match;
  const played = at.playedIn(match);
  const score = scoreAt(match, played, at.clock);
  const status: MatchupSlot["status"] =
    played < 0
      ? { kind: "yetToPlay", fixtureId, kickoff }
      : played <= MATCH_MINUTES
        ? { kind: "playing", fixtureId, state: score?.state === "halfTime" ? "halfTime" : "live", minute: Math.min(played, MATCH_MINUTES) }
        : { kind: "finished", fixtureId };
  const scored = cardScoreAt(playerId, match, played, at);
  const satOut = playerId === STARTING_KEEPER.playerId && status.kind === "finished" && previewCardMatchIn(playerId, at.gameweek, true) === null;
  const didNotPlay = status.kind === "finished" && previewMinutesOf(scored.categories) === 0;
  const autoSub = satOut ? { kind: "off" as const, playerId: BENCH_KEEPER.playerId, playerName: BENCH_KEEPER.name } : null;
  const breakdown: MatchBreakdown = { fixtureId, kickoff, home: match.home.shortName, away: match.away.shortName, homeName: match.home.name, awayName: match.away.name, score, minutes: previewMinutesOf(scored.categories), counted: true, ...(didNotPlay && { didNotPlay }), ...scored };
  const club = previewClubs.find((each) => each.clubId === clubId) ?? null;
  return { playerId, name, area: line == null ? area : LINE_CELL[line].area, ...(line !== undefined && { line }), clubId, club, number, points: scored.points, counts: !onBench, provisional: true, overridden: scored.override !== null, status, autoSub, breakdown: [breakdown] };
}

/** A man in `cell`, in its first role. */
const slotOf = (cell: Cell): Pick<MatchupStarter, "role" | "place"> => ({
  role: previewGameMode.scoresRoles ? namedRole(roleIn(cell, undefined)) : null,
  place: { lane: cell.lane, label: starterLabelOf(cell) },
});

/** A man playing his area's centre slot. */
export const centreSlotOf = (area: Area) => slotOf({ area, lane: "centre" });

/** The lanes an area's men stand in, left to right, by how many there are, so each has his own slot
 *  on the pitch (#850). */
const LANES_BY_COUNT: Record<number, readonly Lane[]> = {
  1: ["centre"],
  2: ["leftCentre", "rightCentre"],
  3: ["leftCentre", "centre", "rightCentre"],
  4: ["left", "leftCentre", "rightCentre", "right"],
};

/** A side's starters at `at`, each in his cell, or one of his area's own, in its first role. */
function startersAt(men: Man[], at: GameweekAt): MatchupStarter[] {
  return men.map((man) => {
    const inArea = men.filter(({ area }) => area === man.area);
    const cell = man.cell ?? { area: man.area, lane: LANES_BY_COUNT[inArea.length][inArea.indexOf(man)] };
    return { ...slotAt(man, at, false), ...slotOf(cell) };
  });
}

/** A side at `at`: the keeper's auto-sub once his match is over, in his slot, then the total, its
 *  counting men's points, the table's score for it (#2450, #2478). */
function sideAt(teamName: string, men: Men, at: GameweekAt): MatchupSide {
  const starters = startersAt(men.starters, at);
  const bench: MatchupBenchSlot[] = men.bench.map((man) => ({ ...slotAt(man, at, true), role: null, place: null, position: man.position }));
  const slots = [...starters, ...bench];
  const off = starters.find((slot) => slot.autoSub?.kind === "off");
  if (off !== undefined) {
    off.counts = false;
    const on = bench.find((slot) => slot.playerId === BENCH_KEEPER.playerId)!;
    Object.assign(on, { counts: true, autoSub: { kind: "on", playerId: off.playerId, playerName: off.name }, ...slotOf({ area: off.area, lane: off.place.lane }) });
  }
  const counting = slots.filter((slot) => slot.counts);
  const final = at.clock.kind === "replay" && at.clock.minute >= FINAL_MINUTE;
  for (const slot of slots) slot.provisional = !final;
  return {
    kind: "team",
    teamId: previewIdOf(teamName),
    teamName,
    managerName: previewManagerNames[teamName] ?? null, colours: [...(previewTeamColours[previewTeamNames.indexOf(teamName)] ?? [])],
    points: counting.reduce((sum, slot) => sum + (slot.points ?? 0), 0),
    provisional: !final,
    overridden: false, autoTeam: false,
    lineup: { starters, bench },
    formation: null,
    runs: [...FIRST_RUNS],
  };
}

/** The replay's minutes the commentary is delayed for, so the note shows. */
const DELAYED_FROM = 70;
const DELAYED_UNTIL = 75;

/** The men in a match, each with his points at full time; null for one who sat it out. */
const menIn = (match: ReplayMatch, at: GameweekAt) =>
  EVERY_MAN.filter(({ clubId }) => clubId === match.home.clubId || clubId === match.away.clubId).map(({ playerId, name }) => {
    const { points, categories } = cardScoreAt(playerId, match, MATCH_MINUTES + 1, at);
    return { playerId, name, points: (previewMinutesOf(categories) ?? 0) === 0 ? null : points };
  });

/** The lines of the men's matches so far at `at`, newest first, each with its match (S12.37). A goal
 *  line is worth to its scorer what a goal is on his card (#2478), and moves the column of the side
 *  he counts for, team then opponent, as the server's (readCommentary.ts): a bench man not on moves
 *  none (#2466). */
function commentaryAt(at: GameweekAt, sides: readonly MatchupSide[]) {
  const counting = sides.map((side) => (side.kind === "team" ? new Set([...side.lineup.starters, ...side.lineup.bench].filter((slot) => slot.counts).map((slot) => slot.playerId)) : new Set<number>()));
  const benched = new Set(sides.flatMap((side) => (side.kind === "team" ? side.lineup.bench.filter((slot) => !slot.counts).map((slot) => slot.playerId) : [])));
  const priced = (scorer: number | null) => {
    const goalWorth = scorer === null ? null : previewCardGoalWorth(previewCardMatchIn(scorer, at.gameweek, true));
    const worth = goalWorth === null ? null : signedWords(goalWorth);
    const bench = worth === null ? [] : EVERY_MAN.filter(({ playerId }) => playerId === scorer && benched.has(playerId)).map(({ name }) => name);
    return { points: worth, columns: counting.map((counts) => (scorer !== null && counts.has(scorer) ? worth : null)), bench };
  };
  const lines = at.played
    .flatMap((match) =>
      linesOf(match, at.goalsIn(match), menIn(match, at))
        .map(({ minute, text, about, scorer, score = null }, index) => ({ minute, when: at.when(match, minute), line: { key: `${match.fixtureId}-${index}`, fixtureId: match.fixtureId, text, about, score, ...priced(scorer) } }))
        .filter(({ minute }) => minute <= at.playedIn(match)),
    )
    .sort((one, other) => other.when - one.when)
    .map(({ line }) => line);
  const delayed = at.clock.kind === "replay" && at.clock.minute >= DELAYED_FROM && at.clock.minute < DELAYED_UNTIL;
  return { kind: "read" as const, lines, delayed };
}

/** The gameweek's game at `clock`: the draw's opponent, both sides, the manager's first, and their
 *  commentary. */
function gameAt(clock: Clock, gameweek: number) {
  const opponent = previewOpponentOf(gameweek) ?? previewOpponent;
  const at = gameweekAt(gameweek, clock);
  const sides = [sideAt(MINE, MY_MEN, at), sideAt(opponent, THEIR_MEN, at)] as const;
  return { opponent, sides, commentary: commentaryAt(at, sides) };
}

/** The manager's and his opponent's points in a gameweek as Football stands, the table's scores
 *  for them (../table/preview.ts), so League home, the table and the matchup agree (#2450, #2478):
 *  only the manager's in a gameweek the draw gives him no team to play. */
export function previewGamePoints(gameweek: number): { teamName: string; points: number }[] {
  const drawn = previewOpponentOf(gameweek);
  const [mine, theirs] = gameAt({ kind: "now" }, gameweek).sides.map((side) => (side.kind === "team" ? side.points : 0));
  return [{ teamName: MINE, points: mine }, ...(drawn === null ? [] : [{ teamName: drawn, points: theirs }])];
}

/** The gameweek's matchup at `clock`: the manager against the draw's opponent, each side's total
 *  the table's for the gameweek (#2450). His opponent's men are Scouting's for this gameweek's
 *  opponent, whichever week is asked. */
function matchupAt(clock: Clock, gameweek: number): Matchup {
  const { opponent, sides, commentary } = gameAt(clock, gameweek);
  return {
    kind: "headToHead",
    teamId: previewIdOf(MINE),
    teamName: MINE,
    colours: sides[0].kind === "team" ? sides[0].colours : [],
    gameweeks: [...previewSeason.gameweeks],
    gameweek,
    deadline: previewSeason.deadlineOf(gameweek),
    gameNumber: 1,
    games: [{ kind: "team", teamName: opponent }],
    // A gameweek after the preview's own hasn't begun: who the team meets, and no lineup yet.
    game:
      gameweek > previewGameweek
        ? { kind: "notBegun", opponent: { kind: "team", teamId: previewIdOf(opponent), teamName: opponent, colours: sides[1].kind === "team" ? sides[1].colours : [] } }
        : {
            kind: "scored",
            team: sides[0],
            opponent: sides[1],
            commentary,
            pointsDelayed: false,
            version: null,
            stats: PREVIEW_STAT_COLUMNS,
          },
    mode: previewGameMode,
  };
}

/** League home's matchday Vidiprinter (#2466): the matchup's lines as Football's gameweek stands,
 *  each priced only where it moves a man whose points count, as the server's matchday reads only
 *  those men (home/matchday.ts). */
export function previewMatchdayLines(gameweek: number): HomeCommentary {
  const { commentary } = gameAt({ kind: "now" }, gameweek);
  const named = (about: readonly number[]) => EVERY_MAN.filter(({ playerId }) => about.includes(playerId)).map(({ playerId, name }) => ({ playerId, name }));
  const lines = commentary.lines.map(({ columns, about, score: _score, bench: _bench, ...line }) => ({ ...line, points: columns.some((column) => column !== null) ? line.points : null, men: named(about) }));
  return { ...commentary, lines };
}

/** Where `?minute=` holds the matchup, or null to run the replay (`?minute=replay`); with none,
 *  as Football stands now, so its matches and League home's score agree (#2450, #2455). */
function heldClock(): Clock | null {
  const asked = new URLSearchParams(window.location.search).get("minute");
  if (asked === null) return { kind: "now" };
  if (asked === "final") return { kind: "replay", minute: FINAL_MINUTE };
  return /^\d+$/.test(asked) ? { kind: "replay", minute: Number(asked) } : null;
}

/** The clock `?minute=` holds, or null while the replay runs, and the replay's minute, a minute a
 *  tick, from the first kickoff to the final result and round again. */
function useClock(): [Clock | null, number] {
  const [held] = useState(heldClock);
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    if (held !== null) return;
    const timer = setInterval(() => setMinute((current) => (current >= FINAL_MINUTE + 4 ? 0 : current + 1)), TICK_MS);
    return () => clearInterval(timer);
  }, [held]);
  return [held, minute];
}

/** The matchup, the same object until the clock or the gameweek moves, as Convex's live query
 *  holds its result: the screen keeps the last one it was given. */
function usePreviewMatchup(gameweek: number): Matchup {
  const [held, minute] = useClock();
  return useMemo(() => matchupAt(held ?? { kind: "replay", minute }, gameweek), [held, minute, gameweek]);
}

/** One of the manager's men in the preview's gameweek once it is over, as My team's Last GW block
 *  reads him (S12.44): his breakdown on the matchup's own side; one not in its lineup has none. */
export function previewLastGameweek(playerId: number): LastGameweek {
  const matchup = matchupAt({ kind: "replay", minute: FINAL_MINUTE }, previewGameweek);
  const game = matchup.kind === "headToHead" ? matchup.game : null;
  if (game?.kind !== "scored" || game.team.kind !== "team") return { kind: "notBegun" };
  const slot = [...game.team.lineup.starters, ...game.team.lineup.bench].find((each) => each.playerId === playerId);
  return slot === undefined
    ? { kind: "notInLineup", gameweek: previewGameweek }
    : { kind: "scored", gameweek: previewGameweek, version: game.version, breakdown: slot.breakdown };
}

/** The preview saves nothing: a team override is taken and forgotten. */
const overrideNothing = previewDone;

export const previewMatchup: MatchupSeam = {
  useMatchup: (_leagueId, _now, asked) => usePreviewMatchup(asked.gameweek ?? previewGameweek),
  useOverrideTeam: () => overrideNothing,
  useRemoveTeamOverride: () => overrideNothing,
};
