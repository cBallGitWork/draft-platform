// Deadlines and gameweeks worked out twice: by the site (gameweeks/, home/homeAt.ts, trades/tradeShut.ts,
// stats/), and by a version written afresh from the spec by someone who never saw the code
// (draft-calendar.ts). Seeded, so every run gives the same cases. A test whose name starts DIFFERENCE
// holds the smallest case of a difference still standing, and fails on purpose. Put right on 30 Dec 2026
// against that day's main and spec.

import { describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { kickoffOf } from "../../../convex/football/feed/sportmonks";
import { SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import type { RawFixture, SportmonksPayloads } from "../../../convex/football/feed/sportmonksRaw";
import { latestBegun, leagueDeadline, nextDeadline, type LeagueDeadlines } from "../../../convex/gameweeks/deadline";
import { gameweekEnd } from "../../../convex/gameweeks/gameweekEnd";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { changesFromAt, nextByDeadlines, nextGameweekAt, thisGameweekAt, type GameweekDeadline } from "../../../convex/gameweeks/nextGameweek";
import { windowGameweek, windowOpenings } from "../../../convex/gameweeks/roundStarts";
import { moveGameweekOf } from "../../../convex/home/glance";
import { clockAt, flaggedStartersAt } from "../../../convex/home/homeAt";
import { matchdayAt } from "../../../convex/home/matchday";
import { lineupDueAt } from "../../../convex/lineup/lineupDueAt";
import { finishedGameweeks } from "../../../convex/scouting/period";
import { nextFixturesAt } from "../../../convex/scouting/nextFixturesAt";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import { isGameweekFinal } from "../../../convex/stats/gameweekFinals";
import { lockTime } from "../../../convex/stats/matchRecords";
import { lockAtNow, lockIfDue } from "../../../convex/stats/matchStats";
import { statusOf } from "../../../convex/stats/matchRecordReads";
import { offerCloses } from "../../../convex/trades/tradeShut";
import { openingGameweek } from "../../../src/shared/openingGameweek";
import { seededRandom } from "../../support/seededDraw";
import { matchesOf, recordedKickoffs, seasonRounds } from "../../support/recorded/season.payloads";
import { insertClubs, insertRound } from "../../support/convex/footballRows.harness";
import { changeEveryRules, setUsed } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { lineupsLeague, NEXT, SQUAD_CLUB } from "../../support/convex/lineupSquad.harness";
import { leagueHomeOf, tacticsOf } from "../../support/convex/screenReads.harness";
import { syncWith } from "../../support/convex/seasonSync.harness";
import * as ref from "../../support/twice/draft-calendar";

const SEED = 20261229;
const SLOW = { timeout: 55_000 };
type Draw = ReturnType<typeof seededRandom>;
const chance = (draw: Draw, share: number) => draw.next() < share;
const iso = (at: number | null | undefined) => (at === null || at === undefined ? String(at) : new Date(at).toISOString().slice(0, 16));
/** What the reference gives, or the words it says the spec is silent with. */
function settled<Out>(work: () => Out): { out: Out } | { silent: string } {
  try {
    return { out: work() };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("silent: ")) return { silent: error.message };
    throw error;
  }
}
/** Counts what was compared and what the spec left open, and the smallest differences. */
function tally<Diff extends { size: number }>() {
  const diffs: Diff[] = [];
  const silent = new Map<string, number>();
  let compared = 0;
  return {
    silentWith: (why: string) => silent.set(why, (silent.get(why) ?? 0) + 1),
    judged: (diff: Diff | null) => {
      compared += 1;
      if (diff !== null) diffs.push(diff);
    },
    done: (what: string) => {
      console.info(`${what}: ${compared} compared, ${diffs.length} differ, silent ${JSON.stringify([...silent])}`);
      return { compared, shown: [...diffs].sort((one, other) => one.size - other.size).slice(0, 4) };
    },
  };
}

// --- Windows, and the gameweek a match counts in ------------------------------------------------

/** London days a season's rounds are laid over: the clocks go back 25 Oct 2026, forward 28 Mar 2027. */
const SEASON_OPENS = { year: 2026, month: 8, day: 14 }; // A Friday.
const SLOTS = [[12, 30], [14, 0], [15, 0], [17, 30], [19, 30], [20, 0], [20, 15]] as const;
const at = (day: number, [hour, minute]: readonly [number, number]) => ref.londonInstant(SEASON_OPENS.year, SEASON_OPENS.month, SEASON_OPENS.day + day, hour, minute);

/** A season's rounds as first scheduled: most weekly from a Friday to Monday, some midweek, and a few
 *  packed close as at Christmas, the next starting a day or two after the last. */
function drawRounds(draw: Draw, { packed }: { packed: number }): ref.Round[] {
  const rounds: ref.Round[] = [];
  let day = 0; // The Friday, day 0.
  let lastDay = -1;
  const count = draw.between(4, 12);
  for (let n = 1; n <= count; n += 1) {
    let first: number;
    if (n > 1 && chance(draw, packed)) first = lastDay + draw.between(1, 2);
    else {
      const midweek = chance(draw, 0.25);
      while (day + (midweek ? 4 : 0) <= lastDay) day += 7;
      if (chance(draw, 0.15)) day += 7; // An international break.
      first = day + (midweek ? 4 + draw.between(0, 2) : draw.oneOf([0, 0, 1, 1, 1, 2, 3]));
      if (first <= lastDay) first = lastDay + 1;
    }
    // Friday to Monday, or Tuesday to Thursday, unless packed close.
    const weekday = ((first % 7) + 7) % 7; // 0 is Friday, 4 Tuesday.
    const room = packed > 0 && chance(draw, 0.5) ? 2 : weekday <= 3 ? 3 - weekday : 6 - weekday;
    const last = first + draw.between(0, Math.min(room, 3));
    const days = [first, last, ...Array.from({ length: 6 }, () => draw.between(first, last))];
    rounds.push({ n, firstScheduled: days.map((each) => at(each, draw.oneOf(SLOTS))) });
    lastDay = last;
    while (day <= first) day += 7;
  }
  return rounds;
}
const openingsOf = (rounds: readonly ref.Round[]) => windowOpenings(new Map(rounds.map(({ n, firstScheduled }) => [n, Math.min(...firstScheduled)])));

describe("which gameweek a match counts in", () => {
  type Diff = { size: number; what: string };
  /** One season: every window's start, then matches as first scheduled, moved by TV, and rearranged. */
  function compareSeason(draw: Draw, rounds: ref.Round[], seen: ReturnType<typeof tally<Diff>>) {
    const spec = settled(() => ref.windows(rounds));
    if ("silent" in spec) return void seen.silentWith(spec.silent);
    const openings = openingsOf(rounds);
    for (const [index, { n, start }] of spec.out.entries()) {
      const prior = rounds[index - 1];
      const own = openings.get(n)!;
      seen.judged(own === start ? null : { size: rounds.length, what: `GW${n} opens ${iso(own)} by the code, ${iso(start)} by the spec; GW${n - 1} ${prior?.firstScheduled.toSorted((a, b) => a - b).map(iso)}; GW${n} first ${iso(Math.min(...rounds[index].firstScheduled))}` });
    }
    for (let i = 0; i < 40; i += 1) {
      const { n, firstScheduled } = draw.oneOf(rounds);
      const first = draw.oneOf(firstScheduled);
      const kickoff = draw.oneOf([first, first + draw.between(-3, 3) * DAY_MS, first + draw.between(1, 60) * DAY_MS, spec.out[draw.between(0, rounds.length - 1)].start + draw.oneOf([-MINUTE_MS, 0, MINUTE_MS])]);
      const want = settled(() => ref.gameweekOfMatch({ status: "scheduled", kickoff }, spec.out));
      if ("silent" in want) { seen.silentWith(want.silent); continue; }
      const got = windowGameweek(kickoff, openings);
      seen.judged(got === want.out ? null : { size: rounds.length, what: `a round ${n} match at ${iso(kickoff)} counts in GW${got} by the code, GW${want.out} by the spec` });
    }
  }

  test("S05.22 S05.72 S07.15: windows and moved matches, 1500 ordinary seasons, less the cases below", () => {
    const draw = seededRandom(SEED);
    const seen = tally<Diff>();
    for (let i = 0; i < 1500; i += 1) {
      const rounds = drawRounds(draw, { packed: 0 });
      if (!rounds.some((round, index) => index > 0 && tooClose(rounds[index - 1], round))) compareSeason(draw, rounds, seen);
    }
    const { compared, shown } = seen.done("windows, ordinary seasons");
    expect(compared).toBeGreaterThan(40_000);
    expect(shown).toEqual([]);
  });

  test("S05.73: windows with rounds packed as at Christmas, 1500 seasons, less the case below", () => {
    const draw = seededRandom(SEED + 1);
    const seen = tally<Diff>();
    let set = 0;
    for (let i = 0; i < 1500; i += 1) {
      const rounds = drawRounds(draw, { packed: 0.35 });
      if (rounds.some((round, index) => index > 0 && tooClose(rounds[index - 1], round))) { set += 1; continue; }
      compareSeason(draw, rounds, seen);
    }
    const { compared, shown } = seen.done(`windows, packed seasons (${set} set aside for the case below)`);
    expect(compared).toBeGreaterThan(5_000);
    expect(shown).toEqual([]);
  });

  /** The site keeps only each round's first kickoff, so it tells whether a start reaches into the round
   *  before by that round having begun less than a day earlier, never by its last match. The two part
   *  where the round before began over a day earlier and still plays on, or began within the day and is done. */
  const tooClose = (before: ref.Round, round: ref.Round) => {
    const opens = openingsOf([round]).get(round.n)!;
    return Math.min(...before.firstScheduled) + DAY_MS <= opens === Math.max(...before.firstScheduled) >= opens;
  };

  test("the recorded 2026/27 season: every window and every match", () => {
    const rounds = seasonRounds(recordedKickoffs()).map(({ name, fixtures }) => ({ n: Number(name), firstScheduled: fixtures!.map((match) => kickoffOf(match)!) }));
    const openings = openingsOf(rounds);
    const differ: string[] = [];
    const open: string[] = [];
    for (const [index, round] of rounds.entries()) {
      const want = settled(() => ref.windowStart(round, rounds[index - 1] ?? null));
      if ("silent" in want) open.push(`GW${round.n}: ${want.silent}`);
      else if (want.out !== openings.get(round.n)) differ.push(`GW${round.n}: ${iso(openings.get(round.n))} by the code, ${iso(want.out)} by the spec`);
      for (const kickoff of round.firstScheduled) if (windowGameweek(kickoff, openings) !== round.n) differ.push(`a round ${round.n} match at ${iso(kickoff)} counts in GW${windowGameweek(kickoff, openings)}`);
    }
    console.info(`recorded season: ${rounds.length} rounds, silent ${JSON.stringify(open)}`);
    expect(differ).toEqual([]);
  });

  // The two below are one fault, and fail on purpose: the site knows only when the round before began, never
  // when it ends. No season held has either shape (the recorded season above).
  test("DIFFERENCE S05.73: a round from Sunday to Tuesday, the next from Thursday: Tuesday's match stays in the first", () => {
    // Boxing Day 2027 is a Sunday: GW18 Sun 26 to Tue 28 Dec, GW19 from Thu 30 Dec.
    const day = (date: number, hour: number) => Date.UTC(2027, 11, date, hour);
    const rounds = [{ n: 18, firstScheduled: [day(26, 15), day(28, 20)] }, { n: 19, firstScheduled: [day(30, 20)] }];
    const spec = ref.gameweekOfMatch({ status: "scheduled", kickoff: day(28, 20) }, ref.windows(rounds));
    expect({ countsIn: windowGameweek(day(28, 20), openingsOf(rounds)) }).toEqual({ countsIn: spec });
  });

  test("DIFFERENCE S05.72: a round all on a Thursday, the next from Saturday: Friday is the next one's", () => {
    // Boxing Day 2030 is a Thursday: GW18 all on Thu 26 Dec, GW19 from Sat 28 Dec, a GW19 match moved to Friday.
    const day = (date: number, hour: number) => Date.UTC(2030, 11, date, hour);
    const rounds = [{ n: 18, firstScheduled: [day(26, 15)] }, { n: 19, firstScheduled: [day(28, 15)] }];
    const spec = ref.gameweekOfMatch({ status: "scheduled", kickoff: day(27, 20) }, ref.windows(rounds));
    expect({ countsIn: windowGameweek(day(27, 20), openingsOf(rounds)) }).toEqual({ countsIn: spec });
  });
});

// --- Deadlines, and which gameweek is next, this, or a move's -------------------------------------

/** A season's gameweeks with their first kickoffs a few days apart, in order, a few with no date. */
function drawGameweeks(draw: Draw, { undated = 0 } = {}): { n: number; first: number | null }[] {
  let day = draw.oneOf([0, 60, 215]); // August, or across a clock change.
  return Array.from({ length: draw.between(1, 8) }, (_, index) => {
    day += draw.between(3, 8);
    return { n: index + 1, first: chance(draw, undated) ? null : at(day, draw.oneOf(SLOTS)) };
  });
}
const GAPS = [0, 1, 15, 15, 60, 90, 24 * 60, 48 * 60];
/** A moment worth asking at: on, or a millisecond or a minute either side of, one of these. */
const near = (draw: Draw, moments: readonly (number | null)[]) => {
  const known = moments.filter((each) => each !== null);
  if (known.length === 0) return at(30, [12, 30]);
  return draw.oneOf(known) + draw.oneOf([0, 0, -1, 1, -MINUTE_MS, MINUTE_MS, -HOUR_MS, 10 * MINUTE_MS, 2 * DAY_MS, -DAY_MS]);
};

describe("deadlines and the gameweek each page means", () => {
  test("S03.3 S03.7 S05.20 S05.25: a gameweek's deadline, 4000 cases", () => {
    const draw = seededRandom(SEED + 2);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 4000; i += 1) {
      const gap = draw.oneOf(GAPS);
      const kickoffs = Array.from({ length: draw.between(0, 5) }, () => at(draw.oneOf([72, 73, 226, 100]) + draw.between(-1, 1), draw.oneOf(SLOTS)));
      const matches = [...kickoffs.map((kickoff) => ({ gameweek: 5, kickoff })), { gameweek: 5, kickoff: null }, { gameweek: 4, kickoff: at(60, [15, 0]) }];
      const now = near(draw, kickoffs);
      const last = kickoffs.length > 0 && chance(draw, 0.4) ? near(draw, kickoffs) : null;
      const want = settled(() => ref.leagueDeadline({ now, firstKickoff: kickoffs.length === 0 ? null : Math.min(...kickoffs), minutesBefore: gap, lastDeadline: last, feedStillSendsIt: true }));
      if ("silent" in want) { seen.silentWith(want.silent); continue; }
      const got = leagueDeadline(5, matches, { minutesBeforeFirstKickoff: gap }, last !== null && now >= last ? last : null);
      seen.judged(got === want.out ? null : { size: kickoffs.length, what: `${iso(got)} by the code, ${iso(want.out)} by the spec` });
    }
    const { compared, shown } = seen.done("one deadline");
    expect(compared).toBeGreaterThan(3000);
    expect(shown).toEqual([]);
  });

  test("S05.25 S12.22 S12.38 S12.51 S08.7: next, this, News' and an offer's gameweek, 4000 leagues playing every gameweek", () => {
    const draw = seededRandom(SEED + 3);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 4000; i += 1) {
      const gap = draw.oneOf(GAPS);
      const gameweeks = drawGameweeks(draw, { undated: chance(draw, 0.2) ? 0.3 : 0 }).map(({ n, first }) => ({ n, deadline: first === null ? null : first - gap * MINUTE_MS }));
      const now = near(draw, gameweeks.map(({ deadline }) => deadline));
      const held: GameweekDeadline[] = gameweeks.map(({ n, deadline }) => ({ gameweek: n, deadline }));
      const deadlines: LeagueDeadlines = new Map(gameweeks.map(({ n, deadline }) => [n, deadline]));
      const size = gameweeks.length;
      const next = settled(() => ref.nextToLock(now, gameweeks));
      const say = (which: string, got: unknown, want: unknown) => seen.judged(got === want ? null : { size, what: `${which}: ${String(got)} by the code, ${String(want)} by the spec, ${JSON.stringify(gameweeks.map(({ n, deadline }) => [n, iso(deadline)]))} at ${iso(now)}` });
      if ("silent" in next) seen.silentWith(next.silent);
      else {
        say("next", nextByDeadlines(held, ({ deadline }) => deadline, now)?.gameweek ?? null, next.out?.n ?? null);
        say("a rule change's", nextGameweekAt(held, now), next.out?.n ?? size + 1);
        say("Home's line-up", clockAt({ gameweeks: held, margins: { beforeMs: 0, afterMs: 0 }, matches: [] }, now).lineupGameweek, next.out?.n ?? null);
        if (next.out !== null && next.out.deadline !== null) {
          say("News'", moveGameweekOf(deadlines)(now), next.out.n);
          say("the next deadline", nextDeadline(deadlines, now)?.at ?? null, next.out.deadline);
        }
        // Never one with no date behind a begun gameweek: trades have stopped, so no offer is made.
        const stops = gameweeks.filter(({ n, deadline }) => deadline !== null || !gameweeks.some((each) => each.n > n && ref.hasBegun(now, each.deadline)));
        const stop = stops.length > 0 && chance(draw, 0.5) ? draw.oneOf(stops) : null;
        const closes = settled(() => ref.offerCloses(now, gameweeks, stop === null ? null : { ...stop, lastMatchOver: null }));
        if ("silent" in closes) seen.silentWith(closes.silent);
        else {
          const got = offerCloses(deadlines, now, stop?.n ?? null, null); // Players only: a pick trade is the-draft.test.ts's.
          const want = closes.out;
          if ("at" in want) say("an offer closes", got?.at ?? null, want.at);
          else if ("afterLastMatchOf" in want) say("an offer closes after", got?.at === null ? got.gameweek : `at ${got?.at}`, want.afterLastMatchOf);
          else say("an offer with no deadline to come", got, null);
        }
      }
      const begun = gameweeks.filter(({ deadline }) => ref.hasBegun(now, deadline)).at(-1)?.n ?? null;
      say("begun", latestBegun(deadlines, now), begun);
      const home = settled(() => ref.homeGameweek(now, gameweeks.map((each) => ({ ...each, state: !ref.hasBegun(now, each.deadline) ? "not begun" : each.n === begun ? "under way" : "final" }))));
      if ("silent" in home) seen.silentWith(home.silent);
      else say("Home's", thisGameweekAt(held, now), home.out);
    }
    const { compared, shown } = seen.done("next, this, News', offers");
    expect(compared).toBeGreaterThan(15_000);
    expect(shown).toEqual([]);
  });

  test("S03.11: the gameweek a longer or shorter gap counts from, and the deadline it gives, 3000 changes", () => {
    const draw = seededRandom(SEED + 4);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 3000; i += 1) {
      const [oldMinutes, newMinutes] = [draw.oneOf(GAPS), draw.oneOf(GAPS)];
      const firsts = drawGameweeks(draw).map(({ n, first }) => ({ n, first: first! }));
      const under = (minutes: number): GameweekDeadline[] => firsts.map(({ n, first }) => ({ gameweek: n, deadline: first - minutes * MINUTE_MS }));
      const now = near(draw, [...under(oldMinutes), ...under(newMinutes)].map(({ deadline }) => deadline));
      const from = changesFromAt({ inForce: under(oldMinutes), own: under(newMinutes), waiting: 1 }, now);
      for (const { n, first } of firsts) {
        const want = settled(() => ref.deadlineAfterGapChange({ savedAt: now, firstKickoff: first, oldMinutes, newMinutes }));
        if ("silent" in want) { seen.silentWith(want.silent); continue; }
        const got = first - (n >= from ? newMinutes : oldMinutes) * MINUTE_MS;
        seen.judged(got === want.out ? null : { size: firsts.length, what: `GW${n} kicks off ${iso(first)}, ${oldMinutes} to ${newMinutes} minutes saved ${iso(now)}: ${iso(got)} by the code, ${iso(want.out)} by the spec` });
      }
    }
    const { compared, shown } = seen.done("a changed gap");
    expect(compared).toBeGreaterThan(8000);
    expect(shown).toEqual([]);
  });

  test("S16.8 S12.21: when Continue leads to Tactics, 3000 cases not yet opened", () => {
    const draw = seededRandom(SEED + 5);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 3000; i += 1) {
      const gameweeks = drawGameweeks(draw).map(({ n, first }) => ({ n, deadline: first! - 15 * MINUTE_MS }));
      const now = near(draw, gameweeks.flatMap(({ deadline }) => [deadline, deadline - DAY_MS]));
      const next = ref.nextToLock(now, gameweeks);
      const want = next !== null && ref.continueGoesToTactics({ now, deadline: next.deadline!, hasTeam: true, emptySlots: 1, startersOutOrDoubtful: 0, openedTacticsThisGameweek: false });
      const got = lineupDueAt({ deadlines: gameweeks.map(({ n, deadline }) => ({ gameweek: n, deadline })), lastGameweek: gameweeks.length, openedIn: null }, now);
      seen.judged(got === want ? null : { size: gameweeks.length, what: `${got} by the code, ${want} by the spec at ${iso(now)}` });
    }
    expect(seen.done("Continue").shown).toEqual([]);
  });

  test("spec/18 S07.9: the gameweek Football opens on, by the default deadline or the league's own, 6000 moments", () => {
    const draw = seededRandom(SEED + 6);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 6000; i += 1) {
      const rounds = drawRounds(draw, { packed: 0 });
      const windows = settled(() => ref.windows(rounds));
      if ("silent" in windows) { seen.silentWith(windows.silent); continue; }
      const firsts = rounds.map(({ n, firstScheduled }) => ({ gameweek: n, firstKickoff: Math.min(...firstScheduled) }));
      const gap = chance(draw, 0.5) ? draw.oneOf(GAPS) : null; // Null: no league, so the default 15 minutes.
      const gameweeks = firsts.map(({ gameweek, firstKickoff }) => ({ n: gameweek, deadline: firstKickoff - (gap ?? ref.DEFAULT_DEADLINE_MINUTES) * MINUTE_MS }));
      const now = near(draw, [...firsts.map(({ firstKickoff }) => firstKickoff), ...gameweeks.map(({ deadline }) => deadline)]);
      const want = settled(() => ref.footballOpensOn(now, windows.out, gameweeks));
      if ("silent" in want) { seen.silentWith(want.silent); continue; }
      const got = openingGameweek(firsts, now, gap === null ? null : gameweeks.map(({ n, deadline }) => ({ gameweek: n, deadline })));
      seen.judged(got === want.out ? null : { size: rounds.length, what: `at ${iso(now)}, gap ${gap}, opens on GW${got} by the code, GW${want.out} by the spec` });
    }
    const { compared, shown } = seen.done("Football opens on");
    expect(compared).toBeGreaterThan(3000);
    expect(shown).toEqual([]);
  });
  test("S07.9 #4437: from the deadline to the first kickoff, Football opens on the gameweek under way", () => {
    const firsts = [{ gameweek: 18, firstKickoff: Date.UTC(2026, 11, 29, 19, 30) }, { gameweek: 19, firstKickoff: Date.UTC(2027, 0, 1, 20) }];
    const now = Date.UTC(2027, 0, 1, 19, 50);
    const windows = ref.windows(firsts.map(({ gameweek, firstKickoff }) => ({ n: gameweek, firstScheduled: [firstKickoff] })));
    const spec = ref.footballOpensOn(now, windows, firsts.map(({ gameweek, firstKickoff }) => ({ n: gameweek, deadline: firstKickoff - 15 * MINUTE_MS })));
    expect({ opensOn: openingGameweek(firsts, now) }).toEqual({ opensOn: spec });
  });
});

// --- Matchday mode, flagged starters and next matches ---------------------------------------------

describe("the clock on Home and Scouting", () => {
  test("spec/12 matchday mode: open or quiet, 4000 moments", () => {
    const draw = seededRandom(SEED + 7);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 4000; i += 1) {
      const start = draw.oneOf([10, 72, 225]);
      const matches = Array.from({ length: draw.between(1, 6) }, (_, code) => ({ fixtureCode: code + 1, gameweek: 5, kickoff: at(start + draw.between(0, 3), draw.oneOf([...SLOTS, [21, 45], [0, 30]])) }));
      const lengths = matches.map(() => draw.between(105, 135) * MINUTE_MS);
      const now = near(draw, matches.flatMap(({ kickoff }, index) => [kickoff, kickoff - 3 * HOUR_MS, kickoff + lengths[index] + 2 * HOUR_MS]));
      const held = matches.map((match, index) => ({ ...match, fullTimeAt: match.kickoff + lengths[index] <= now ? match.kickoff + lengths[index] : null }));
      if (held.some(({ fullTimeAt }) => fullTimeAt !== null && fullTimeAt + 2 * HOUR_MS === now)) continue; // "To 2 hours after": its last instant.
      const days = new Map<number, typeof held>();
      for (const match of held) days.set(ref.londonDayStart(match.kickoff), [...(days.get(ref.londonDayStart(match.kickoff)) ?? []), match]);
      const want = [...days.values()].some((day) => ref.matchdayMode(now, day.map(({ kickoff, fullTimeAt }) => ({ status: fullTimeAt === null ? "live" : "finished", kickoff, fullTime: fullTimeAt }))));
      const margins = { beforeMs: 3 * HOUR_MS, afterMs: 2 * HOUR_MS };
      const say = (got: boolean, by: string) => seen.judged(got === want ? null : { size: matches.length, what: `${by}: ${got} by the code, ${want} by the spec at ${iso(now)}, ${held.map((match) => `${iso(match.kickoff)} to ${iso(match.fullTimeAt)}`)}` });
      say(matchdayAt(held, margins, now) !== null, "matchdayAt");
      say(clockAt({ gameweeks: [], margins, matches: held }, now).matchday !== null, "clockAt");
    }
    expect(seen.done("matchday mode").shown).toEqual([]);
  });

  test("spec/12 matchday mode, #4436: a day's early match over, its late one 3 hours off, Home stays live", () => {
    // Saturday 2 January 2027 with its 15:00s and 17:30 called off: 12:30 and 20:00 left.
    const day = (hour: number, minute = 0) => Date.UTC(2027, 0, 2, hour, minute);
    const [early, late] = [{ fixtureCode: 1, gameweek: 19, kickoff: day(12, 30), fullTimeAt: day(14, 25) }, { fixtureCode: 2, gameweek: 19, kickoff: day(20), fullTimeAt: null }];
    const now = day(16, 40);
    const spec = ref.matchdayMode(now, [{ status: "finished", kickoff: early.kickoff, fullTime: early.fullTimeAt }, { status: "scheduled", kickoff: late.kickoff }]);
    const clock = clockAt({ gameweeks: [], margins: { beforeMs: 3 * HOUR_MS, afterMs: 2 * HOUR_MS }, matches: [early, late] }, now);
    expect({ live: clock.matchday !== null }).toEqual({ live: spec });
  });

  test("the recorded season's days a match apart by over five hours, for the case above", () => {
    const days = Map.groupBy(matchesOf(recordedKickoffs()).map((match) => kickoffOf(match)!), (kickoff) => ref.londonDayStart(kickoff));
    const gaps = [...days.values()].flatMap((day) => day.toSorted((a, b) => a - b).flatMap((kickoff, index, all) => (index > 0 && kickoff - all[index - 1] > 6.9 * HOUR_MS ? [`${iso(all[index - 1])} then ${iso(kickoff)}`] : [])));
    console.info(`days with a quiet middle: ${JSON.stringify(gaps)}`);
  });

  test("S12.16 S12.34: a flagged starter leaves at his kickoff, and a next match is never one begun, 3000 cases", () => {
    const draw = seededRandom(SEED + 8);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 3000; i += 1) {
      const kickoffs = Array.from({ length: draw.between(0, 5) }, () => at(20 + draw.between(0, 6), draw.oneOf(SLOTS))).toSorted((a, b) => a - b);
      const now = near(draw, kickoffs);
      const his = kickoffs.slice(0, draw.between(0, 2));
      const still = settled(() => ref.flaggedStarterStillNamed(now, his));
      if ("silent" in still) seen.silentWith(still.silent);
      else seen.judged((flaggedStartersAt([{ kickoff: his[0] ?? null } as Parameters<typeof flaggedStartersAt>[0][number]], now).length === 1) === still.out ? null : { size: his.length, what: `flagged ${iso(now)} ${his.map(iso)}` });
      const next = ref.nextFixture(now, kickoffs.map((kickoff) => ({ status: "scheduled", kickoff })));
      const got = nextFixturesAt({ clubs: [{ clubCode: 1, nextFixtures: kickoffs.map((kickoff) => ({ kickoff })) }] } as unknown as Parameters<typeof nextFixturesAt>[0], now).get(1)![0];
      seen.judged((got?.kickoff ?? null) === (next?.kickoff ?? null) ? null : { size: kickoffs.length, what: `next match ${iso(got?.kickoff)} by the code, ${iso(next?.kickoff)} by the spec` });
    }
    expect(seen.done("flagged starters and next matches").shown).toEqual([]);
  });
});

// --- When a match locks, and a gameweek is over and final -----------------------------------------

/** A match's state in the made-up gameweeks below. */
type Played = { code: number; match: ref.Match; complete: number | null; waiting: boolean; workedOut: boolean };

describe("locks, last matches and final gameweeks", () => {
  test("S07.2: a match locks an hour after full time, or after its last record, 3000 matches", () => {
    const draw = seededRandom(SEED + 9);
    const seen = tally<{ size: number; what: string }>();
    for (let i = 0; i < 3000; i += 1) {
      const fullTime = at(30, [17, 0]);
      const record = fullTime + draw.oneOf([0, 59, 60, 61, 90, 119, 120, 179, draw.between(0, 179)]) * MINUTE_MS;
      const want = ref.matchLocksAt({ status: "finished", kickoff: fullTime - 2 * HOUR_MS, fullTime, lastRecordAt: record });
      const got = lockTime(fullTime, record, HOUR_MS);
      seen.judged(got === want ? null : { size: 1, what: `last record ${(record - fullTime) / MINUTE_MS} minutes on: ${iso(got)} by the code, ${iso(want)} by the spec` });
    }
    expect(seen.done("a match's lock").shown).toEqual([]);
  });

  test("S05.54 S05.6 S24.22 spec/08: gameweeks over, final and finished, 300 gameweeks in the database", SLOW, async () => {
    const draw = seededRandom(SEED + 10);
    const seen = tally<{ size: number; what: string }>();
    for (let season = 0; season < 10; season += 1) {
      const { t } = await freshLeague();
      const now = Date.now();
      const gameweeks = Array.from({ length: 30 }, (_, index) => {
        const n = index + 1;
        const kickoffs = now - draw.between(3, 9) * HOUR_MS;
        return {
          n,
          matches: Array.from({ length: draw.between(1, 4) }, (_, each): Played => {
            const code = 700_000 + n * 10 + each;
            const kickoff = kickoffs + each * MINUTE_MS;
            const kind = draw.oneOf(["finished", "finished", "finished", "finished", "live", "postponed", "abandoned", "scheduled"] as const);
            if (kind === "postponed") return { code, match: { status: "postponed", kickoff: null }, complete: null, waiting: false, workedOut: false };
            if (kind === "scheduled") return { code, match: { status: "scheduled", kickoff: now + DAY_MS }, complete: null, waiting: false, workedOut: false };
            if (kind !== "finished") return { code, match: { status: kind, kickoff }, complete: null, waiting: false, workedOut: false };
            const fullTime = Math.min(now, kickoff + 115 * MINUTE_MS);
            const workedOut = chance(draw, 0.15);
            const waiting = !workedOut && chance(draw, 0.2);
            const complete = workedOut ? null : Math.min(now, fullTime + draw.oneOf(waiting ? [0, 30] : [0, 30, 60, 90, 150]) * MINUTE_MS);
            return { code, match: { status: "finished", kickoff, fullTime, lastRecordAt: complete, dubiousGoal: waiting }, complete, waiting, workedOut };
          }),
        };
      });
      await t.run(async (ctx) => {
        await insertClubs(ctx, [{ code: 1, name: "Hull", shortName: "HUL" }, { code: 2, name: "Everton", shortName: "EVE" }]);
        for (const { n, matches } of gameweeks) {
          await insertRound(ctx, { season: 2026, number: n });
          await ctx.db.insert("gameweekStarts", { competition: PREMIER_LEAGUE, season: 2026, gameweek: n, firstKickoff: now - 9 * HOUR_MS, recordedAt: now });
          for (const { code, match, complete, waiting, workedOut } of matches) {
            await ctx.db.insert("fixtures", { code, gameweek: n, homeClubCode: 1, awayClubCode: 2, kickoff: match.kickoff });
            const score = { fixtureCode: code, homeGoals: 1, awayGoals: 0, readBy: "live" as const, readAt: now, competition: PREMIER_LEAGUE };
            if (match.status === "live") await ctx.db.insert("matchScores", { ...score, state: "live", minutes: 60 });
            if (match.status !== "finished") continue;
            await ctx.db.insert("matchScores", { ...score, state: "fullTime", minutes: 90, fullTimeAt: match.fullTime! });
            await ctx.db.insert("matchStatsStatus", { fixtureCode: code, competition: PREMIER_LEAGUE, state: workedOut ? "provisional" : "complete", fullTimeAt: match.fullTime!, ...(complete !== null && { completeAt: complete }), ...(workedOut && { workedOut: true as const }), lastReadAt: now });
            if (waiting) await ctx.db.insert("dubiousGoals", { fixtureCode: code, competition: PREMIER_LEAGUE, eventId: code, waiting: true, pick: { assisterId: null, rule: "none" } as never, said: [] });
          }
        }
      });
      for (const { matches } of gameweeks) for (const { code, match } of matches) if (match.status === "abandoned") expect(await t.mutation(internal.match.abandonedMatches.calledByFeed, { fixtureCode: code, called: "abandoned" })).toBe("marked");
      await t.run(async (ctx) => {
        const finalByCode: number[] = [];
        for (const { n, matches } of gameweeks) {
          const say = (which: string, got: unknown, want: unknown) => seen.judged(got === want ? null : { size: matches.length, what: `${which}: ${String(got)} by the code, ${String(want)} by the spec, ${JSON.stringify(matches)}` });
          for (const { code, match } of matches) {
            if (match.status !== "finished") continue;
            const want = settled(() => ref.matchLocksAt(match));
            if ("silent" in want) { seen.silentWith(want.silent); continue; }
            say("locks at", iso(await lockAtNow(ctx, (await statusOf(ctx, code))!)), iso(want.out));
            await lockIfDue(ctx, code, now);
          }
          const counting = matches.filter(({ match }) => !ref.countsAsNeverPlayed(match));
          const end = await gameweekEnd(ctx, n);
          const over = settled(() => ref.lastMatchOverAt(matches.map(({ match }) => match)));
          if ("silent" in over) seen.silentWith(over.silent);
          else {
            say("under way", end.underWay, over.out === null);
            if (!end.underWay && !matches.some(({ match }) => match.status === "abandoned")) say("last match over", end.endedAt, over.out);
          }
          if (matches.every(({ match }) => match.status === "postponed")) { seen.silentWith("a gameweek with every match postponed (#3570)"); continue; }
          const state = settled(() => ref.gameweekState({ now, deadline: now - 10 * HOUR_MS, matchesInIt: matches.map(({ match }) => match) }));
          if ("silent" in state) { seen.silentWith(state.silent); continue; }
          say("final", await isGameweekFinal(ctx, n, "a test"), state.out === "final");
          if (state.out === "final" && counting.length > 0) finalByCode.push(n);
        }
        // Scouting's finished gameweeks: every final one is in, and none with a match still to finish.
        const finished = new Set((await finishedGameweeks(ctx, 2026, () => false)).map(([gameweek]) => gameweek));
        for (const n of finalByCode) seen.judged(finished.has(n) ? null : { size: 1, what: `GW${n} is final but not finished` });
        for (const { n, matches } of gameweeks) {
          const open = matches.some(({ match }) => !ref.countsAsNeverPlayed(match) && match.fullTime === undefined);
          if (open) seen.judged(finished.has(n) ? { size: 1, what: `GW${n} is finished with a match still on` } : null);
        }
      });
    }
    const { compared, shown } = seen.done("gameweeks over and final");
    expect(compared).toBeGreaterThan(900);
    expect(shown).toEqual([]);
  });
});

// --- The feed moving matches over time, through the site's own sync --------------------------------

/** The recorded season from round 9 to 12, nothing played, for a few syncs in a row. */
const [FROM_ROUND, TO_ROUND] = [9, 12];
function fewRounds(): SportmonksPayloads {
  const payloads = recordedKickoffs();
  for (const stage of payloads.schedule) stage.rounds = stage.rounds?.filter(({ name }) => Number(name) >= FROM_ROUND && Number(name) <= TO_ROUND);
  return payloads;
}
const moveTo = (match: RawFixture, kickoff: number) => {
  match.state_id = SM_STATE.notStarted;
  match.starting_at_timestamp = kickoff / SECOND_MS;
};
const refRounds = (payloads: SportmonksPayloads): ref.Round[] => seasonRounds(payloads).map(({ name, fixtures }) => ({ n: Number(name), firstScheduled: fixtures!.map((match) => kickoffOf(match)!) }));

describe("deadlines as the feed moves matches", () => {
  const deadlinesIn = async (t: Awaited<ReturnType<typeof freshLeague>>["t"], leagueId: Id<"leagues">) => new Map(await t.run(async (ctx) => [...(await leagueDeadlines(ctx, leagueId))]));

  test("S05.25 S05.21 S05.72 S05.54: 12 seasons of six syncs, matches moved, postponed, given dates, and rounds left out and sent again", SLOW, async () => {
    const draw = seededRandom(SEED + 11);
    const seen = tally<{ size: number; what: string }>();
    for (let season = 0; season < 12; season += 1) {
      const { t, leagueId } = await freshLeague();
      const gap = draw.oneOf(GAPS);
      await changeEveryRules(t, leagueId, (rules) => ({ ...rules, deadline: { minutesBeforeFirstKickoff: gap } }));
      const payloads = fewRounds();
      const windows = ref.windows(refRounds(payloads));
      const last = new Map<number, number | null>(windows.map(({ n }) => [n, null]));
      let dropped: number | null = null;
      let putBack = () => {};
      const log: string[] = [];
      for (let step = 0; step < 6; step += 1) {
        if (step > 0) {
          vi.setSystemTime(Date.now() + draw.between(6, 6 * 24) * HOUR_MS);
          const toCome = matchesOf(payloads).filter((match) => (kickoffOf(match) ?? Infinity) > Date.now());
          for (let moves = draw.between(0, 3); moves > 0 && toCome.length > 0; moves -= 1) {
            const match = draw.oneOf(toCome);
            const from = kickoffOf(match);
            if (from !== null && chance(draw, 0.3)) match.state_id = SM_STATE.postponed;
            else {
              const to = (from ?? Date.now() + DAY_MS) + draw.between(-3, 12) * DAY_MS + draw.oneOf([0, -HOUR_MS, 2 * HOUR_MS]);
              if (to > Date.now()) moveTo(match, to - (to % MINUTE_MS));
            }
            log.push(`${iso(Date.now())} round match ${match.id} ${iso(from)} -> ${iso(kickoffOf(match))}`);
          }
          // The feed stops sending a round, and may send it again (#4426), its first match moved or not.
          if (dropped === null && chance(draw, 0.25)) {
            const out = draw.between(FROM_ROUND, TO_ROUND);
            const whole = payloads.schedule.map((stage) => stage.rounds);
            for (const stage of payloads.schedule) stage.rounds = stage.rounds?.filter(({ name }) => Number(name) !== out);
            putBack = () => payloads.schedule.forEach((stage, index) => { stage.rounds = whole[index]; });
            dropped = out;
            log.push(`${iso(Date.now())} round ${out} not sent`);
          } else if (dropped !== null && chance(draw, 0.5)) {
            putBack();
            const back = matchesOf(payloads).filter((match) => (kickoffOf(match) ?? 0) > Date.now() + 5 * HOUR_MS);
            const first = back.toSorted((one, other) => kickoffOf(one)! - kickoffOf(other)!)[0];
            if (first !== undefined && chance(draw, 0.5)) moveTo(first, kickoffOf(first)! - 4 * HOUR_MS);
            log.push(`${iso(Date.now())} round ${dropped} sent again${first === undefined ? "" : `, match ${first.id} now ${iso(kickoffOf(first))}`}`);
            dropped = null;
          }
        }
        expect(await syncWith(t, payloads)).toMatchObject({ ok: true });
        const now = Date.now();
        const matches = matchesOf(payloads).map((match): ref.Match => ({ status: match.state_id === SM_STATE.postponed ? "postponed" : "scheduled", kickoff: kickoffOf(match) }));
        const held = await deadlinesIn(t, leagueId);
        let open = false;
        for (const { n } of windows) {
          const want = settled(() => ref.leagueDeadline({ now, firstKickoff: ref.firstKickoff(n, matches, windows), minutesBefore: gap, lastDeadline: last.get(n)!, feedStillSendsIt: n !== dropped }));
          if ("silent" in want) { seen.silentWith(want.silent); open = true; continue; }
          last.set(n, want.out);
          const got = held.get(n) ?? null;
          seen.judged(got === want.out ? null : { size: log.length, what: `GW${n} at ${iso(now)}: ${iso(got)} by the code, ${iso(want.out)} by the spec, gap ${gap}; ${log.join("; ")}` });
        }
        const rows = await t.run((ctx) => ctx.db.query("fixtures").collect());
        for (const [index, match] of matchesOf(payloads).entries()) {
          const want = settled(() => ref.gameweekOfMatch(matches[index], windows));
          if ("silent" in want) { seen.silentWith(want.silent); continue; }
          const got = rows.find(({ code }) => code === match.id)!.gameweek;
          seen.judged(got === want.out ? null : { size: log.length, what: `match ${match.id} at ${iso(matches[index].kickoff)} in GW${got} by the code, GW${want.out} by the spec` });
        }
        if (open) break;
      }
    }
    const { compared, shown } = seen.done("deadlines over syncs");
    expect(compared).toBeGreaterThan(1500);
    expect(shown).toEqual([]);
  });

  test("S05.20 S05.21, #4426: a round left out of one read, then sent again and moved, has the deadline its first kickoff gives", SLOW, async () => {
    const { t, leagueId } = await freshLeague();
    const whole = fewRounds();
    await syncWith(t, whole);
    const windows = ref.windows(refRounds(whole));
    const n = 10;
    const firstOf = (payloads: SportmonksPayloads) => ref.firstKickoff(n, matchesOf(payloads).map((match) => ({ status: "scheduled" as const, kickoff: kickoffOf(match) })), windows);
    let last = ref.leagueDeadline({ now: Date.now(), firstKickoff: firstOf(whole), lastDeadline: null, feedStillSendsIt: true });
    expect((await deadlinesIn(t, leagueId)).get(n)).toBe(last);

    // One read without round 10.
    const short = fewRounds();
    for (const stage of short.schedule) stage.rounds = stage.rounds?.filter(({ name }) => name !== String(n));
    vi.setSystemTime(Date.now() + 6 * HOUR_MS);
    await syncWith(t, short);
    last = ref.leagueDeadline({ now: Date.now(), firstKickoff: null, lastDeadline: last, feedStillSendsIt: false });
    expect((await deadlinesIn(t, leagueId)).get(n)).toBe(last);

    // Six hours on it is back, its first match brought forward by 4 hours, still in its window.
    vi.setSystemTime(Date.now() + 6 * HOUR_MS);
    const back = fewRounds();
    const first = matchesOf(back).find((match) => kickoffOf(match) === firstOf(back))!;
    moveTo(first, kickoffOf(first)! - 4 * HOUR_MS);
    await syncWith(t, back);
    const spec = ref.leagueDeadline({ now: Date.now(), firstKickoff: firstOf(back), lastDeadline: last, feedStillSendsIt: true });
    const code = (await deadlinesIn(t, leagueId)).get(n);
    expect(`GW${n} kicks off ${iso(firstOf(back))}, locks ${iso(code)}`).toBe(`GW${n} kicks off ${iso(firstOf(back))}, locks ${iso(spec)}`);
  });
});

// --- The gameweeks a league leaves out, and one with no matches at all -----------------------------

describe("a gameweek unticked, or with every match postponed", () => {
  /** lineupsLeague with its matches' two clubs held: every man's own club, at home in every gameweek, and the other. */
  async function leagueWithClubs() {
    const league = await lineupsLeague();
    await league.t.run((ctx) => insertClubs(ctx, [SQUAD_CLUB, { code: 2, name: "Everton", shortName: "EVE" }]));
    return league;
  }

  /** A league whose next gameweek, NEXT, the commissioner has unticked. */
  async function unticked() {
    const league = await leagueWithClubs();
    await setUsed(league.t, league.leagueId, NEXT, false);
    const deadlines = new Map(await league.t.run(async (ctx) => [...(await leagueDeadlines(ctx, league.leagueId))]));
    const spec = ref.nextToLock(Date.now(), [...deadlines].map(([n, deadline]) => ({ n, deadline })))!;
    expect(spec.n).toBe(NEXT);
    return { ...league, deadlines, spec };
  }

  /** The gameweek whose deadline Home's strip counts down to, as DeadlineStrip.tsx's first box picks it. */
  function stripsGameweek({ stage, deadline, nextDeadline }: Awaited<ReturnType<typeof leagueHomeOf>>, now: number): number | string | null {
    if (stage.kind !== "season") return stage.kind;
    return nextDeadline !== null && (nextDeadline.gameweek < stage.gameweek! || (deadline !== null && deadline <= now)) ? nextDeadline.gameweek : stage.gameweek;
  }

  test("S12.51 S12.22 S13.16, #4427: with the next gameweek unticked, Home, its News and My team mean the same deadline", SLOW, async () => {
    const { t, leagueId, deadlines, spec } = await unticked();
    const ann = await actingAs(t, ANN);
    const strip = stripsGameweek(await leagueHomeOf(ann, leagueId, Date.now()), Date.now());
    const tactics = await tacticsOf(ann, leagueId);
    expect({ myTeam: tactics.kind === "open" ? tactics.gameweek : null, news: moveGameweekOf(deadlines)(Date.now()), homesStrip: strip }).toEqual({ myTeam: spec.n, news: spec.n, homesStrip: spec.n });
  });

  test("S12.51 S12.22 S13.16: the same through 20 leagues' weeks, gameweeks unticked and ticked again at random", SLOW, async () => {
    const draw = seededRandom(SEED + 12);
    const seen = tally<{ size: number; what: string }>();
    for (let league = 0; league < 20; league += 1) {
      const { t, leagueId } = await leagueWithClubs();
      const ann = await actingAs(t, ANN);
      const off = new Set<number>();
      for (let step = 0; step < 6; step += 1) {
        const gameweeks = [...new Map(await t.run(async (ctx) => [...(await leagueDeadlines(ctx, leagueId))]))].map(([n, deadline]) => ({ n, deadline }));
        const next = ref.nextToLock(Date.now(), gameweeks)!;
        for (let changes = draw.between(0, 3); changes > 0; changes -= 1) {
          const n = next.n + draw.between(0, 4);
          await setUsed(t, leagueId, n, off.has(n));
          if (!off.delete(n)) off.add(n);
        }
        const now = Date.now();
        const tactics = await tacticsOf(ann, leagueId);
        const say = (which: string, got: unknown) => seen.judged(got === next.n ? null : { size: off.size, what: `${which}: GW${String(got)} by the code, GW${next.n} by the spec at ${iso(now)}, unticked ${[...off].toSorted((one, other) => one - other).join(", ")}` });
        say("My team", tactics.kind === "open" ? tactics.gameweek : null);
        say("News", moveGameweekOf(new Map(gameweeks.map(({ n, deadline }) => [n, deadline])))(now));
        say("Home's strip", stripsGameweek(await leagueHomeOf(ann, leagueId, now), now));
        // On to a day or two, or to this deadline or a millisecond short of it.
        vi.setSystemTime(draw.oneOf([next.deadline!, next.deadline! - 1, next.deadline! + 2 * DAY_MS, Math.min(next.deadline! - 1, now + 2 * DAY_MS)]));
        await t.mutation(internal.gameweeks.deadlineRecorder.recordDueDeadlines, {});
      }
    }
    const { compared, shown } = seen.done("the next deadline, some gameweeks unticked");
    expect(compared).toBe(360);
    expect(shown).toEqual([]);
  });

  // Left out, open questions for Craig: whether an unticked gameweek's deadline letter goes (S16.14), and
  // whether Your lineup and Needs you count down to its lineup (#4489).

  /** Ann's men marked no game while GW11 is the one to set, her club playing in every gameweek but,
   *  with `blank`, GW9, whose one match was called off before its deadline. */
  async function markedNoGame(blank: boolean) {
    const { t, leagueId } = await leagueWithClubs();
    if (blank) await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ code: NEXT, gameweek: null, homeClubCode: SQUAD_CLUB.code, awayClubCode: 2, kickoff: null }] });
    // On past GW10, every match played and locked as the reads lock it.
    const kickoffs = new Map((await t.run((ctx) => ctx.db.query("fixtures").collect())).map(({ code, kickoff }) => [code, kickoff]));
    for (const code of blank ? [NEXT + 1] : [NEXT, NEXT + 1]) {
      vi.setSystemTime(kickoffs.get(code)! + 2 * HOUR_MS);
      await t.mutation(internal.gameweeks.deadlineRecorder.recordDueDeadlines, {});
      const fullTimeAt = Date.now();
      await t.run(async (ctx) => {
        await ctx.db.insert("matchScores", { fixtureCode: code, competition: PREMIER_LEAGUE, state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: 90, readBy: "live", readAt: fullTimeAt, fullTimeAt });
        await ctx.db.insert("matchStatsStatus", { fixtureCode: code, competition: PREMIER_LEAGUE, state: "complete", fullTimeAt, completeAt: fullTimeAt, lastReadAt: fullTimeAt });
      });
      vi.setSystemTime(fullTimeAt + HOUR_MS);
      await t.run((ctx) => lockIfDue(ctx, code, Date.now()));
    }
    const tactics = await tacticsOf(await actingAs(t, ANN), leagueId);
    if (tactics.kind !== "open") throw new Error("no gameweek is open");
    return { settingGameweek: tactics.gameweek, kicksOff: iso(kickoffs.get(tactics.gameweek)), men: tactics.squad.length, markedNoGame: tactics.squad.filter(({ noGame }) => noGame).length };
  }

  test("S05.57: with every gameweek played, nobody whose club has a match is marked no game", SLOW, async () => {
    expect(await markedNoGame(false)).toMatchObject({ settingGameweek: NEXT + 2, markedNoGame: 0 });
  });
  test("S05.57, #4425: once a whole gameweek has been called off, nobody whose club has a match is marked no game", SLOW, async () => {
    expect(await markedNoGame(true)).toMatchObject({ settingGameweek: NEXT + 2, markedNoGame: 0 });
  });
});
