// Waivers and free agency worked out twice: by the site (waiverTimes.ts, runsAhead.ts, waiverRun.ts,
// claimTrial.ts, waiverOrder.ts, joiningLimits.ts, and the managers' own mutations), and by a version
// written afresh from the spec by someone who never saw the code (draft-waivers.ts). Seeded, so every
// run gives the same cases.

import { describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { QueryCtx } from "../../../convex/_generated/server";
import { AREAS, type Area } from "../../../convex/lineup/pitch";
import { claimFailedLetter, CLAIM_FAILURES, type ClaimFailure } from "../../../convex/mail/waiverLetterWords";
import type { Position } from "../../../convex/positions/positionTables";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { rulesInForceAt, rulesSince, type RulesRow, type SeasonRules } from "../../../convex/rules/rulesHistory";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { limitsReader } from "../../../convex/squads/squads";
import { joinBreaks } from "../../../convex/waivers/joiningLimits";
import { bidsClosedAt, firstRunsAt, lockCandidates, unmadeRunAt, windowOpenAt, type LockedRunTimes } from "../../../convex/waivers/runsAhead";
import { unmadeTimesOf } from "../../../convex/waivers/waiverClock";
import { CHECK_MS, DATE_DAYS, nextWaiverCheck } from "../../../convex/waivers/waiverTimes";
import { latestBegun } from "../../../convex/gameweeks/deadline";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { seededRandom } from "../../support/seededDraw";
import { draftStarted } from "../../support/convex/draft.harness";
import { insertClubs, insertPlayers, setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules, changeRules, holdGameweeks, holdMatchState, latestRules, NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { actingAs, addManagers, freshLeague, managersNamed, teamsIn, COMMISSIONER, type TestConvex } from "../../support/convex/leagues.harness";
import { elapse } from "../../support/convex/test.harness";
import { waiversOf } from "../../support/convex/screenReads.harness";
import { passNextDeadline } from "../../support/convex/lineupSquad.harness";
import * as ref from "/private/tmp/claude-501/s/430005243856/scratchpad/r4/ref/draft-waivers.ts";

const SEED = 20261229;
type Draw = ReturnType<typeof seededRandom>;
const chance = (draw: Draw, share: number) => draw.next() < share;
function shuffled<Item>(draw: Draw, items: readonly Item[]): Item[] {
  const left = [...items];
  return items.map(() => left.splice(draw.between(0, left.length - 1), 1)[0]);
}
const isSilent = (error: unknown) => error instanceof Error && error.message.startsWith("silent: ");
/** What the reference gives, or the words it says the spec is silent with. */
function settled<Out>(work: () => Out): { out: Out } | { silent: string } {
  try {
    return { out: work() };
  } catch (error) {
    if (isSilent(error)) return { silent: (error as Error).message };
    throw error;
  }
}
/** The differences found, the smallest first, a few of them. */
const shown = <Diff extends { size: number }>(diffs: Diff[]) => [...diffs].sort((one, other) => one.size - other.size).slice(0, 4);

// --- When the runs fall -------------------------------------------------------------------------

type Runs = LeagueRules["waivers"]["runs"];
const toRefRuns = (runs: Runs): ref.RunTime[] => runs.map(({ day, hour, minute }) => ({ day: DATE_DAYS.indexOf(day), hour, minute }));
const drawRuns = (draw: Draw): Runs => {
  const runs = Array.from({ length: draw.between(1, 3) }, () => ({ day: draw.oneOf(DATE_DAYS), hour: draw.oneOf([0, 1, 2, 9, 11, 14, 18, 18, 23]), minute: draw.oneOf([0, 0, 15, 30, 59]) }));
  return runs.filter((run, index) => runs.findIndex((each) => each.day === run.day && each.hour === run.hour && each.minute === run.minute) === index);
};
const withRuns = (runs: Runs): LeagueRules => ({ ...FIRST_RULES, waivers: { ...FIRST_RULES.waivers, runs } });

/** A league's autumn or spring: weekly-ish gameweeks, some midweek, and its rules saved now and then. */
function drawSeason(draw: Draw) {
  const start = Date.parse(draw.oneOf(["2026-10-12T09:00:00Z", "2027-03-15T09:00:00Z", "2026-12-14T09:00:00Z"])) + draw.between(0, 6 * 24) * HOUR_MS;
  const gameweeks: { deadline: number; over: number }[] = [];
  let from = start - 3 * DAY_MS;
  for (let index = 0; index < 7; index++) {
    const deadline = from + draw.between(0, 3 * 96) * 15 * MINUTE_MS;
    const over = deadline + 2 * HOUR_MS + draw.between(0, 60 * 60) * MINUTE_MS;
    gameweeks.push({ deadline, over });
    from = over + draw.between(12, 5 * 24) * HOUR_MS;
  }
  const end = start + 5 * WEEK_MS;
  const saves = [{ at: start, runs: drawRuns(draw) }];
  for (let count = draw.between(0, 3); count > 0; count--) saves.push({ at: draw.between(start + 1, end), runs: drawRuns(draw) });
  saves.sort((one, other) => one.at - other.at);
  return { start, end, gameweeks, saves, cronOffset: draw.between(0, CHECK_MS - 1) };
}
type Season = ReturnType<typeof drawSeason>;
const LEAGUE = "league" as Id<"leagues">;

/** The rules rows and what the site reads of them once `saved` of the season's saves are in. */
function siteSeason({ gameweeks, saves }: Season, now: number) {
  const deadlines = new Map(gameweeks.map(({ deadline }, index) => [index + 1, deadline] as [number, number | null]));
  const history: RulesRow[] = [];
  for (const { at, runs } of saves) {
    if (at > now) continue;
    const fromGameweek = history.length === 0 ? 1 : Math.max((latestBegun(deadlines, at) ?? 0) + 1, history.at(-1)!.fromGameweek);
    history.push({ _id: `row${history.length}` as Id<"leagueRules">, _creationTime: at, leagueId: LEAGUE, fromGameweek, rules: withRuns(runs) } as RulesRow);
  }
  const season: SeasonRules = {
    latest: history.at(-1)!.rules,
    inGameweek: () => {
      throw new Error("not read");
    },
    sinceBegun: (begun) => rulesSince(history, LEAGUE, begun),
    savedAt: history.map(({ _creationTime }) => _creationTime),
    at: (all, at) => rulesInForceAt(history, LEAGUE, all, at),
  };
  return { deadlines, season };
}

/** Just the reads `unmadeTimesOf` makes: the league's waiver row and its passed deadlines. */
function readsOf(ranAt: number | null, deadlines: ReadonlyMap<number, number | null>, now: number): QueryCtx {
  const rows: Record<string, unknown[]> = {
    waiverOrders: ranAt === null ? [] : [{ ranAt }],
    passedDeadlines: [...deadlines].flatMap(([gameweek, deadline]) => (deadline !== null && deadline <= now ? [{ gameweek, deadline }] : [])),
  };
  const query = (table: string) => {
    const found = rows[table];
    if (found === undefined) throw new Error(`${table} isn't faked`);
    const read = { withIndex: () => read, take: async () => found, unique: async () => found[0] ?? null };
    return read;
  };
  return { db: { query } } as unknown as QueryCtx;
}

describe("the runs", () => {
  test("each run comes at the times in force, and the screens say which run settles a bid", async () => {
    const draw = seededRandom(SEED);
    const runDiffs: { size: number; [key: string]: unknown }[] = [];
    const screenDiffs: { size: number; [key: string]: unknown }[] = [];
    let silent = 0;
    let runsCompared = 0;
    let asked = 0;
    for (let index = 0; index < 400; index++) {
      const season = drawSeason(draw);
      const { start, end, gameweeks, saves, cronOffset } = season;
      const changes = saves.map(({ at, runs }) => ({ savedAt: at, value: toRefRuns(runs) }));
      const allDeadlines = gameweeks.map(({ deadline }) => deadline);
      const wanted = settled(() => ref.scheduledRuns(changes, allDeadlines, start, end));
      if ("silent" in wanted) {
        silent++;
        continue;
      }
      const locked = (t: number) => gameweeks.some(({ deadline, over }) => deadline <= t && t < over);
      // The cron: every 5 minutes it looks at a league due a look, as startLeagueDue does.
      const made: number[] = [];
      const lookups: { now: number; ranAt: number | null }[] = [];
      let ranAt: number | null = null;
      let due = start;
      const tickFrom = (at: number) => Math.ceil((at - cronOffset) / CHECK_MS) * CHECK_MS + cronOffset;
      for (;;) {
        const now = tickFrom(due);
        const woken = saves.find(({ at }) => at > start && tickFrom(at) < now && !lookups.some((each) => each.now >= at))?.at;
        const tick = woken === undefined ? now : tickFrom(woken);
        if (tick > end) break;
        const { deadlines, season: rules } = siteSeason(season, tick);
        const times = await unmadeTimesOf(readsOf(ranAt, deadlines, tick), LEAGUE, rules, deadlines);
        const at = unmadeRunAt(times, tick);
        lookups.push({ now: tick, ranAt });
        if (at !== null) {
          made.push(at);
          ranAt = at;
        }
        due = at !== null ? tick + CHECK_MS : nextWaiverCheck(rules.sinceBegun(latestBegun(deadlines, tick)).waivers.runs, deadlines, tick);
        due = Math.max(due, tick + 1);
      }
      // One look makes one run: of two run times within one 5-minute look only the later is made.
      const lastTick = tickFrom(end) - CHECK_MS;
      const sites = made.filter((at) => at <= lastTick);
      const refs = wanted.out.filter((at, each, all) => at <= lastTick && !(all[each + 1] !== undefined && tickFrom(all[each + 1]) === tickFrom(at)));
      runsCompared += refs.length;
      if (JSON.stringify(sites) !== JSON.stringify(refs)) {
        const iso = (list: number[]) => list.map((at) => new Date(at).toISOString());
        runDiffs.push({ size: saves.length * 100 + saves.reduce((sum, { runs }) => sum + runs.length, 0), extra: iso(sites.filter((at) => !refs.includes(at))), missing: iso(refs.filter((at) => !sites.includes(at))), saves: saves.map(({ at, runs }) => ({ at: new Date(at).toISOString(), runs })), deadlines: iso(allDeadlines) });
        continue;
      }

      // What the screens say at moments between, and in the minutes around each run.
      const moments = [...Array.from({ length: 6 }, () => draw.between(start + 1, end - WEEK_MS)), ...shuffled(draw, refs.filter((at) => at < end - WEEK_MS)).slice(0, 4).map((at) => at + draw.oneOf([-1, 0, 30_000, 59_999, 60_000, 61_000, 3 * MINUTE_MS]))];
      for (const now of moments) {
        const { deadlines, season: rules } = siteSeason(season, now);
        const ran = made.filter((at) => tickFrom(at) <= now).at(-1) ?? null;
        const candidates = lockCandidates(deadlines, now);
        const under = candidates.filter((gameweek) => gameweeks[gameweek - 1].over > now);
        const ended = candidates.flatMap((gameweek) => (gameweeks[gameweek - 1].over <= now ? [gameweeks[gameweek - 1].over] : []));
        const clock: LockedRunTimes = { ...(await unmadeTimesOf(readsOf(ran, deadlines, now), LEAGUE, rules, deadlines)), underWay: under, lastEnded: ended.length === 0 ? null : Math.max(...ended), timed: true };
        const known = changes.filter(({ savedAt }) => savedAt <= now);
        // Times gone by whose run isn't made yet, or still to come.
        const ahead = settled(() => ref.scheduledRuns(known, allDeadlines, start, now + 3 * WEEK_MS).filter((at) => at > now || at > (ran ?? start - 1)));
        if ("silent" in ahead) continue;
        const dueNotMade = ahead.out.filter((at) => at <= now && !locked(at) && !locked(now));
        const open = ahead.out.filter((at) => at >= now || dueNotMade.includes(at));
        const clearsAt = draw.oneOf([now - DAY_MS, now, now + draw.between(0, DAY_MS), refs[0] ?? now]);
        asked++;
        const wants = ref.settlesAt(clearsAt, open, locked);
        const says = firstRunsAt(clock, now)(clearsAt);
        const saysTrue = says !== null && (says.at === wants || (says.skippedIf !== null && locked(says.at)));
        const closed = dueNotMade.some((at) => clearsAt <= at && now >= ref.bidsClose(at));
        const saysClosed = bidsClosedAt(says, now);
        const saysOpen = windowOpenAt(deadlines, ran, now);
        void saysOpen;
        if ((!saysTrue && wants !== null) || closed !== saysClosed) {
          screenDiffs.push({ size: saves.length * 100 + saves.reduce((sum, { runs }) => sum + runs.length, 0), now: new Date(now).toISOString(), clearsAt: new Date(clearsAt).toISOString(), wants: wants && new Date(wants).toISOString(), says: says && { at: new Date(says.at).toISOString(), skippedIf: says.skippedIf }, closed, saysClosed, ran: ran && new Date(ran).toISOString(), saves: saves.map(({ at, runs }) => ({ at: new Date(at).toISOString(), runs })), gameweeks: gameweeks.map(({ deadline, over }) => [new Date(deadline).toISOString(), new Date(over).toISOString()]) });
        }
      }
    }
    console.log(`runs: ${runsCompared} compared, ${asked} moments asked, ${silent} leagues left out as silent; ${runDiffs.length} run and ${screenDiffs.length} screen differences`);
    expect({ runs: shown(runDiffs), screens: shown(screenDiffs) }).toEqual({ runs: [], screens: [] });
  });
});

// --- The squad's limits and the run ---------------------------------------------------------------

const CLUBS = Array.from({ length: 8 }, (_, index) => ({ code: 500 + index, name: `Club ${index}`, shortName: `C${index}` }));
const toRefPosition = (position: Position): ref.Position => (position === "CDM" ? "DM" : position === "CAM" ? "AM" : position);
/** What a man plays, as squads really come: mostly one position, some two, wing backs and wide men. */
const PLAYS: Position[][] = [["GK"], ["GK"], ["CB"], ["CB"], ["FB"], ["FB", "WB"], ["WB"], ["CB", "FB"], ["CDM"], ["CDM", "CM"], ["CM"], ["CM"], ["WM"], ["WM", "W"], ["CAM"], ["CAM", "W"], ["W"], ["SS"], ["ST"], ["ST"], ["ST", "W"]];
type Man = { code: number; club: number; positions: Position[]; area?: Area };
const POOL = 150;
function drawMen(draw: Draw): Man[] {
  return Array.from({ length: POOL }, (_, index) => {
    const nowhere = index % 29 === 7;
    return { code: 20_000 + index, club: CLUBS[draw.between(0, CLUBS.length - 1)].code, positions: nowhere ? [] : PLAYS[index % PLAYS.length], ...(nowhere && index % 2 === 0 ? { area: draw.oneOf(AREAS) } : {}) };
  });
}
const toRefPlayer = ({ code, club, positions, area }: Man): ref.Player => ({ id: String(code), clubId: String(club), positions: positions.map(toRefPosition), ...(area === undefined ? {} : { adminArea: area }) });
const nameOf = (code: number) => `Player ${code}`;

const drawSquadRules = (draw: Draw): LeagueRules["squad"] => ({
  size: { minimum: 11, maximum: draw.between(11, 15) },
  minimumByArea: chance(draw, 0.15)
    ? null
    : chance(draw, 0.6)
      ? { ...NO_AREA_MINIMUMS, goalkeeper: 2, defence: 4, midfield: 3, attack: 2 }
      : { goalkeeper: draw.between(0, 2), defence: draw.between(0, 4), defensiveMidfield: draw.between(0, 1), midfield: draw.between(0, 3), attackingMidfield: draw.between(0, 1), attack: draw.between(0, 2) },
  maxPerClub: chance(draw, 0.6) ? null : draw.between(2, 5),
});
const toRefRules = ({ size, minimumByArea, maxPerClub }: LeagueRules["squad"]): ref.SquadRules => ({ maxSquad: size?.maximum ?? null, minSquad: size?.minimum ?? 0, minPerArea: minimumByArea ?? {}, maxPerClub, classic: false }) as ref.SquadRules;

/** The league both database tests use: six teams, a manager each, total points, and gameweek 5 over. */
async function runLeague(men: readonly Man[], classic = false) {
  const emails = managersNamed(6);
  const { t, leagueId } = await freshLeague({ maxTeams: 6, classic });
  await addManagers(t, leagueId, emails);
  const teams = (await teamsIn(t, leagueId)).map(({ _id }) => _id);
  await holdGameweeks(t, { next: 5 });
  await holdMatchState(t, 4, "fullTime");
  await draftStarted(t, leagueId, teams);
  await t.run(async (ctx) => {
    await insertClubs(ctx, CLUBS);
    await insertPlayers(ctx, men.map(({ code, club, positions }) => ({ code, name: nameOf(code), fullName: nameOf(code), clubCode: club, positions })));
    for (const { code, area } of men) {
      if (area === undefined) continue;
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", code)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { unplacedArea: area });
    }
  });
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
  await passNextDeadline(t);
  await holdMatchState(t, 5, "fullTime");
  return { t, leagueId, teams, emails };
}
const TEAMS = 6;

/** A squad of `size` that usually meets the first minimums, from `left`, which it takes from. */
function drawSquad(draw: Draw, left: Man[], size: number): Man[] {
  const squad: Man[] = [];
  const take = (wanted: (man: Man) => boolean) => {
    const index = left.findIndex(wanted);
    if (index !== -1) squad.push(...left.splice(index, 1));
  };
  const at = (position: Position) => (man: Man) => man.positions.includes(position);
  const whole = chance(draw, 0.9);
  if (whole) {
    for (const position of ["GK", "GK", "CB", "FB", "CB", "WB", "CM", "CM", "WM", "ST", "ST"] as Position[]) take(at(position));
  }
  while (squad.length < size) take((man) => man.positions.length > 0 || chance(draw, 0.2));
  return shuffled(draw, squad.slice(0, Math.max(size, 1)));
}

describe("the squad's limits", () => {
  test("a man joining, with another going, breaks the same limits in both", async () => {
    const draw = seededRandom(SEED + 1);
    const men = drawMen(draw);
    const { t, leagueId } = await runLeague(men);
    const diffs: { size: number; [key: string]: unknown }[] = [];
    const open: { size: number; [key: string]: unknown }[] = [];
    let compared = 0;
    let broke = 0;
    await t.run(async (ctx) => {
      for (let set = 0; set < 60; set++) {
        const rules = drawSquadRules(draw);
        const limits = await limitsReader(ctx, leagueId, rules);
        for (let each = 0; each < 60; each++) {
          const left = shuffled(draw, men);
          const size = draw.oneOf([rules.size!.maximum, rules.size!.maximum, rules.size!.maximum - 1, rules.size!.maximum + 1, 11, 25]);
          const squad = drawSquad(draw, left, size);
          const joins = left[0];
          const goes = chance(draw, 0.85) ? draw.oneOf(squad) : null;
          const site = await joinBreaks(squad.map(({ code }) => code), joins.code, goes?.code ?? null, limits);
          const before = squad.map(toRefPlayer);
          const after = [...squad.filter((man) => man !== goes), joins].map(toRefPlayer);
          const wants = ref.limitsBroken(before, after, toRefRules(rules));
          const wantsBroken = [...new Set(wants.broken.map((limit) => (limit === "ceiling" || limit === "squadSize" ? "overMaximum" : limit === "club" ? "overClubMaximum" : limit === "area" ? "underAreaMinimum" : limit)))].sort();
          const siteBroken = [...new Set(site.map(({ kind }) => kind as string))].sort();
          compared++;
          if (wantsBroken.length > 0) broke++;
          // Over 25 the site says that alone.
          const same = after.length > ref.SQUAD_CEILING ? siteBroken.join() === "overMaximum" && wantsBroken.includes("overMaximum") : siteBroken.join() === wantsBroken.join();
          if (same) continue;
          const words = (man: Man | null) => (man === null ? null : `${man.code} ${man.positions.join("/")}${man.area ? `(${man.area})` : ""} c${man.club}`);
          const minimums = toRefRules(rules).minPerArea;
          const was = ref.areaShortfall(before, minimums);
          const is = ref.areaShortfall(after, minimums);
          (wants.unsettled.length > 0 ? open : diffs).push({ size: squad.length * 10 + was, rules: JSON.stringify(rules), squad: squad.map(words), joins: words(joins), goes: words(goes), site: JSON.stringify(site), wants: JSON.stringify(wants), shortWas: was, shortIs: is });
        }
      }
    });
    console.log(`limits: ${compared} compared, ${broke} broke one; ${diffs.length} differences, ${open.length} where the spec is silent and the site refuses, ${open.filter(({ shortWas, shortIs }) => Number(shortIs) < Number(shortWas)).length} of them leaving the squad better off`);
    console.log(JSON.stringify(shown(open).slice(0, 2), null, 1));
    expect(shown(diffs)).toEqual([]);
  });
});

const REASONS: Record<ClaimFailure, ref.FailReason[]> = {
  ahead: ["anotherTeamAhead", "ownedElsewhere", "backOnWaivers"],
  playerGone: [],
  noPosition: ["noPosition"],
  dropGone: ["dropGone"],
  dropHeld: ["dropHeldInTrade"],
  limits: ["squadLimits"],
};

/** Empties the league's squads, bids, orders, offers and letters for the next case. */
async function wipe(t: TestConvex) {
  await t.run(async (ctx) => {
    for (const table of ["squadPlayers", "waiverPlayers", "waiverClaims", "waiverOrders", "waiverStarts", "tradeOffers", "letters", "leagueEvents", "finalScores", "lineups"] as const) {
      for (const row of await ctx.db.query(table).collect()) await ctx.db.delete(row._id);
    }
    for (const job of await ctx.db.system.query("_scheduled_functions").collect()) if (job.state.kind === "pending") await ctx.scheduler.cancel(job._id);
  });
}

describe("a waiver run", () => {
  test("decides the same claims the same way, and leaves the same squads, order and players on waivers", { timeout: 110_000 }, async () => {
    const draw = seededRandom(SEED + 2);
    const men = drawMen(draw);
    const { t, leagueId, teams, emails } = await runLeague(men);
    const teamAt = new Map(teams.map((id, index) => [id as string, index]));
    const asManager = await actingAs(t, emails[0]);
    const base = Date.now() + HOUR_MS;
    const lastDeadline = Math.max(...(await t.run((ctx) => ctx.db.query("passedDeadlines").collect())).map(({ deadline }) => deadline));
    const diffs: { size: number; [key: string]: unknown }[] = [];
    const tally: Record<string, number> = {};
    const count = (what: string) => (tally[what] = (tally[what] ?? 0) + 1);
    const silently: Record<string, number> = {};
    for (let index = 0; index < 180; index++) {
      const at = base + index * MINUTE_MS;
      vi.setSystemTime(at);
      const drawnRules = drawSquadRules(draw);
      const order = draw.oneOf(["reverseStandings", "rotating"] as const);
      const left = shuffled(draw, men);
      const squads = teams.map(() => drawSquad(draw, left, chance(draw, 0.6) ? drawnRules.size!.maximum : draw.between(9, drawnRules.size!.maximum)));
      // A squad already short in an area is the limits test's, above: the spec doesn't settle it.
      const short = squads.some((squad) => ref.areaShortfall(squad.map(toRefPlayer), toRefRules(drawnRules).minPerArea) > 0);
      count(short || drawnRules.minimumByArea === null ? "runs with no more than a keeper minimum" : "runs with the area minimums drawn");
      const rules = short ? { ...drawnRules, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: Math.min(...squads.map((squad) => squad.filter(({ positions }) => positions.includes("GK")).length)) } } : drawnRules;
      const pool = left.splice(0, draw.between(2, 7));
      const clears = new Map(pool.map((man) => [man.code, chance(draw, 0.75) ? at - draw.oneOf([0, 0, 1, HOUR_MS, DAY_MS]) : at + draw.oneOf([1, 20_000, HOUR_MS, DAY_MS])]));
      const pickedUp = new Map<number, number>();
      for (const man of squads.flat()) if (chance(draw, 0.15)) pickedUp.set(man.code, draw.oneOf([lastDeadline + 1, at - HOUR_MS, lastDeadline, lastDeadline - 1, lastDeadline - DAY_MS]));
      const claims = squads.map((squad, team) => {
        const names = shuffled(draw, squad).slice(0, 2);
        const his = Array.from({ length: draw.oneOf([0, 1, 2, 3, 5]) }, () => {
          const owned = chance(draw, 0.06);
          const wanted = owned ? draw.oneOf(squads[chance(draw, 0.4) ? team : (team + 1) % TEAMS]) : draw.oneOf(pool);
          const drop = chance(draw, 0.15) && squad.length < rules.size!.maximum + 1 ? null : chance(draw, 0.08) ? draw.oneOf(squads[(team + 2) % TEAMS]) : chance(draw, 0.6) ? draw.oneOf(names) : draw.oneOf(squad);
          return { player: wanted.code, drop: drop === null || drop.code === wanted.code ? null : drop.code };
        });
        // The same bid is refused twice.
        return his.filter((one, each) => his.findIndex((other) => other.player === one.player && other.drop === one.drop) === each);
      });
      const held = chance(draw, 0.3) ? claims.flat().flatMap(({ drop }) => (drop !== null && squads.flat().some(({ code }) => code === drop) && chance(draw, 0.3) ? [drop] : [])) : [];
      const points = teams.map(() => draw.oneOf([0, 30, 30, 41, 55]));
      const draftPlaces = shuffled(draw, teams.map((_, team) => team));
      const winners = shuffled(draw, teams.map((_, team) => team)).slice(0, draw.between(0, 4));
      const winnersFrom = draw.oneOf([5, 5, 4]);
      const late = draw.oneOf([0, 0, 1000, 4 * MINUTE_MS]);

      await wipe(t);
      await changeEveryRules(t, leagueId, (now) => ({ ...now, squad: rules, waivers: { ...now.waivers, order } }));
      await t.run(async (ctx) => {
        await ctx.db.patch("leagues", leagueId, { draftOrder: draftPlaces.map((team) => teams[team]) });
        for (const [team, squad] of squads.entries()) {
          await ctx.db.insert("finalScores", { leagueId, gameweek: 5, teamId: teams[team], points: points[team], fixtureCodes: [5], storedAt: at });
          for (const { code } of squad) await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[team], playerCode: code, ...(pickedUp.has(code) ? { pickedUpAt: pickedUp.get(code) } : {}) });
          for (const [rank, { player, drop }] of claims[team].entries()) await ctx.db.insert("waiverClaims", { leagueId, teamId: teams[team], playerCode: player, dropCode: drop, rank, by: emails[team] });
        }
        for (const [code, from] of clears) await ctx.db.insert("waiverPlayers", { leagueId, playerCode: code, claimableFrom: from });
        await ctx.db.insert("waiverOrders", { leagueId, winners: winners.map((team) => teams[team]), gameweek: winnersFrom, ranAt: at - 1, madeAt: at - 1 });
        if (held.length > 0) {
          const scheduledId = await ctx.scheduler.runAfter(DAY_MS, internal.waivers.waiverRun.runDue, {});
          await ctx.db.insert("tradeOffers", { leagueId, fromTeamId: teams[0], toTeamId: teams[1], gives: [...new Set(held)], gets: [], by: emails[0], madeAt: at, review: { acceptedBy: emails[1], endsAt: at + DAY_MS, scheduledId, reviewer: { kind: "veto", by: COMMISSIONER } } });
        }
      });
      vi.setSystemTime(at + late);
      await t.mutation(internal.waivers.waiverRun.run, { leagueId, at });

      const after = await t.run(async (ctx) => ({
        squads: await ctx.db.query("squadPlayers").collect(),
        waivers: await ctx.db.query("waiverPlayers").collect(),
        claims: await ctx.db.query("waiverClaims").collect(),
        letters: (await ctx.db.query("letters").collect()).map(({ to, subject, body }) => ({ to, subject, body })),
        won: (await ctx.db.query("leagueEvents").collect()).flatMap(({ event }) => (event.kind === "playerClaimed" ? [event] : [])),
        emails: (await ctx.db.system.query("_scheduled_functions").collect()).filter(({ name, state }) => state.kind === "pending" && name.includes("emailResults")).map(({ args }) => args[0] as { managers: { to: string; lines: string[] }[] }),
      }));

      // The same league, as the reference has it.
      const draftPlaceOf = (team: number) => draftPlaces.indexOf(team) + 1;
      const wins = winners.map((team, each) => ({ teamId: String(team), at: at - 100 + each }));
      const startOrder =
        order === "rotating"
          ? ref.rotatingOrderAt({ teams: teams.map((_, team) => ({ teamId: String(team), draftPlace: draftPlaceOf(team) })), wins, at })
          : ref.reverseTableOrderAt({ tableAtLastGameweekEnd: teams.map((_, team) => ({ teamId: String(team), keys: [points[team]], draftPlace: draftPlaceOf(team) })), lastEnd: winnersFrom === 5 ? at - DAY_MS : at - 1, wins, at });
      const wants = settled(() =>
        ref.runWaivers({
          scheduled: at,
          order: startOrder,
          claims: Object.fromEntries(claims.map((his, team) => [String(team), his.map(({ player, drop }, each) => ({ id: `${team}-${each}`, playerId: String(player), dropId: drop === null ? null : String(drop) }))])),
          squads: Object.fromEntries(squads.map((squad, team) => [String(team), squad.map(({ code }) => String(code))])),
          players: Object.fromEntries(men.map((man) => [String(man.code), toRefPlayer(man)])),
          clearsAt: Object.fromEntries([...clears].map(([code, from]) => [String(code), from])),
          heldInTrade: held.map(String),
          rules: toRefRules(rules),
          alreadyOutside: "allowed",
        }),
      );
      if ("silent" in wants) {
        silently[wants.silent] = (silently[wants.silent] ?? 0) + 1;
        continue;
      }
      const want = wants.out;
      const wrong: string[] = [];
      const same = (what: string, site: unknown, spec: unknown) => {
        if (JSON.stringify(site) !== JSON.stringify(spec)) wrong.push(`${what}: site ${JSON.stringify(site)}, spec ${JSON.stringify(spec)}`);
      };
      const byNumber = (list: number[]) => list.sort((one, other) => one - other);
      for (const team of teams.keys()) same(`team ${team}'s squad`, byNumber(after.squads.filter(({ teamId }) => teamAt.get(teamId) === team).map(({ playerCode }) => playerCode)), byNumber(want.squads[team].map(Number)));
      // Who is on waivers after, and from when.
      const onWaivers = new Map([...clears].filter(([code]) => !want.freeAgents.includes(String(code)) && !want.outcomes.some((each) => each.result === "won" && each.claim.playerId === String(code))));
      for (const { playerId } of want.dropped) {
        const code = Number(playerId);
        const pickedUpAt = pickedUp.get(code);
        const wonHere = want.outcomes.some((each) => each.result === "won" && each.claim.playerId === playerId);
        const went = ref.afterDrop({ droppedBy: "manager", arrival: pickedUpAt !== undefined && !wonHere ? "freeAgent" : "claim", arrivedAt: pickedUpAt ?? 0, droppedAt: at, deadlines: [lastDeadline] });
        count(went.where === "waivers" ? "drops onto waivers" : "drops straight to free agency");
        if (went.where === "waivers") onWaivers.set(code, went.clearsAt);
      }
      const inOrder = (rows: [number, number][]) => rows.sort(([one], [other]) => one - other);
      same("on waivers", inOrder(after.waivers.map(({ playerCode, claimableFrom }) => [playerCode, claimableFrom])), inOrder([...onWaivers]));
      const claimWords = (list: { team: number; player: number; drop: number | null }[]) => list.map(({ team, player, drop }) => `${team}: ${player} for ${drop}`).sort();
      same("claims left in", claimWords(after.claims.map(({ teamId, playerCode, dropCode }) => ({ team: teamAt.get(teamId)!, player: playerCode, drop: dropCode }))), claimWords(want.waiting.map(({ teamId, claim }) => ({ team: Number(teamId), player: Number(claim.playerId), drop: claim.dropId === null ? null : Number(claim.dropId) }))));
      // Who won, in turn, and how each failed bid's letter puts it.
      same("won", after.won.map((event) => `${teamAt.get(event.teamId)}: ${event.playerCode} for ${event.dropped?.playerCode ?? null}`), want.outcomes.flatMap((each) => (each.result === "won" ? [`${each.teamId}: ${each.claim.playerId} for ${each.claim.dropId}`] : [])));
      const failedLetters = after.letters.filter(({ subject }) => subject.endsWith("failed"));
      const failed = want.outcomes.filter((each) => each.result === "failed");
      same("failed letters", failedLetters.length, failed.length);
      for (const each of failed) {
        const allowed = CLAIM_FAILURES.filter((why) => REASONS[why].some((reason) => each.reasons.includes(reason)));
        count(`failed: ${each.reasons.join(" and ")}`);
        const words = allowed.map((why) => claimFailedLetter({ playerName: nameOf(Number(each.claim.playerId)), dropName: each.claim.dropId === null ? null : nameOf(Number(each.claim.dropId)), why }));
        const found = failedLetters.findIndex(({ to, subject, body }) => to === emails[Number(each.teamId)] && words.some((word) => word.subject === subject && word.body === body));
        if (found === -1) wrong.push(`no letter says ${JSON.stringify(each)}: ${JSON.stringify(failedLetters.filter(({ to }) => to === emails[Number(each.teamId)]))}`);
        else failedLetters.splice(found, 1);
      }
      for (const each of want.outcomes) count(each.result);
      const told = (after.emails.at(-1)?.managers ?? []).map(({ to, lines }) => `${emails.indexOf(to)}: ${lines.length}`).sort();
      const mails = settled(() => ref.resultsEmails(want.outcomes.filter((each) => each.result !== "quiet"), []));
      if ("out" in mails) same("results emails", told, mails.out.map(({ teamId, won, lost }) => `${teamId}: ${won.length + lost.length}`).sort());
      // The order the next run would start from.
      if (index % 3 === 0) {
        const shownOrder = (await waiversOf(asManager, leagueId)).teams.map(({ teamId }) => String(teamAt.get(teamId)));
        same("order after", shownOrder, want.order);
        count("orders read");
      }
      if (wrong.length > 0) diffs.push({ size: claims.flat().length * 100 + wrong.length, index, wrong, order, startOrder, claims, held, clears: [...clears].map(([code, from]) => [code, from - at]), rules: JSON.stringify(rules), points, draftPlaces, winners, winnersFrom });
    }
    console.log(`runs: ${JSON.stringify(tally, null, 1)}\nleft out as silent: ${JSON.stringify(silently, null, 1)}`);
    expect(shown(diffs).slice(0, 2)).toEqual([]);
  });
});

// --- Weeks of a league, move by move, through the managers' own mutations --------------------------

type Where = { kind: "team"; team: number; arrival: ref.Arrival; at: number } | { kind: "waivers"; clearsAt: number } | { kind: "free" };
type Pending = { id: Id<"waiverClaims">; player: number; drop: number | null };

/** One story: the league over a few gameweeks, played on the site and by the reference side by side.
 *  Gives the first thing they disagree on, or null. */
async function playStory(seed: number, tally: Record<string, number>): Promise<{ size: number; [key: string]: unknown } | null> {
  const draw = seededRandom(seed);
  const count = (what: string) => (tally[what] = (tally[what] ?? 0) + 1);
  const men = drawMen(draw).slice(0, 92);
  const byCode = new Map(men.map((man) => [man.code, man]));
  const { t, leagueId, teams, emails } = await runLeague(men);
  const start = Date.now();
  const MAXIMUM = 13;
  const squadRules: LeagueRules["squad"] = { size: { minimum: 11, maximum: MAXIMUM }, minimumByArea: null, maxPerClub: null };
  const order = draw.oneOf(["reverseStandings", "rotating"] as const);
  let runs: Runs = chance(draw, 0.5) ? FIRST_RULES.waivers.runs : drawRuns(draw).map((run) => ({ ...run, hour: run.hour < 3 ? 18 : run.hour }));
  await changeEveryRules(t, leagueId, (now) => ({ ...now, squad: squadRules, waivers: { runs, order } }));

  // Gameweek 5 began and ended at the start; three more follow, some midweek.
  const gameweeks: ref.Gameweek[] = Array.from({ length: 4 }, () => ({ deadline: start - WEEK_MS, lastMatchOver: start - 5 * DAY_MS }));
  gameweeks.push({ deadline: start, lastMatchOver: start });
  let from = start;
  for (let gameweek = 6; gameweek <= 38; gameweek++) {
    const kickoff = Math.ceil((from + draw.between(2 * 24, 8 * 24) * HOUR_MS) / HOUR_MS) * HOUR_MS + 15 * MINUTE_MS;
    gameweeks.push({ deadline: kickoff - 15 * MINUTE_MS, lastMatchOver: kickoff + draw.between(2 * 60, 56 * 60) * MINUTE_MS });
    from = gameweeks.at(-1)!.lastMatchOver!;
  }
  await t.run(async (ctx) => {
    for (const fixture of await ctx.db.query("fixtures").collect()) if (fixture.gameweek! > 5) await ctx.db.patch("fixtures", fixture._id, { kickoff: gameweeks[fixture.gameweek! - 1].deadline + 15 * MINUTE_MS });
  });
  const deadlines = gameweeks.map(({ deadline }) => deadline);
  const end = gameweeks[7].lastMatchOver! + 4 * DAY_MS;

  const left = shuffled(draw, men);
  const where = new Map<number, Where>();
  const draftOrder = shuffled(draw, teams.map((_, team) => team));
  await t.run(async (ctx) => {
    await ctx.db.patch("leagues", leagueId, { draftOrder: draftOrder.map((team) => teams[team]) });
    for (const team of teams.keys()) {
      for (const { code } of left.splice(0, draw.between(MAXIMUM - 2, MAXIMUM))) {
        where.set(code, { kind: "team", team, arrival: "draft", at: start - DAY_MS });
        await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[team], playerCode: code });
      }
    }
  });
  // Nobody has run waivers since the deadline, so every free agent is back on them from it (S08.13).
  for (const { code } of left) where.set(code, { kind: "waivers", clearsAt: ref.freeAgentAtDeadline(start).where === "waivers" ? start : NaN });
  const claims: Pending[][] = teams.map(() => []);
  const points = teams.map(() => 0);
  const table = () => teams.map((_, team): ref.TableRow => ({ teamId: String(team), keys: [points[team]], draftPlace: draftOrder.indexOf(team) + 1 }));
  let tableAtEnd = table();
  let lastEnd = start;
  const scoresFor = async (gameweek: number) => {
    const earned = teams.map(() => draw.oneOf([20, 30, 30, 45]));
    await t.run(async (ctx) => {
      for (const [team, teamId] of teams.entries()) await ctx.db.insert("finalScores", { leagueId, gameweek, teamId, points: earned[team], fixtureCodes: [gameweek], storedAt: Date.now() });
    });
    earned.forEach((more, team) => (points[team] += more));
    tableAtEnd = table();
    lastEnd = Date.now();
  };
  await scoresFor(5);
  const wins: { teamId: string; at: number }[] = [];
  const league: ref.League = { draft: start - DAY_MS, gameweeks, runsMade: [] };
  const changes = [{ savedAt: start - DAY_MS, value: toRefRuns(runs) }];
  const rulesNow = toRefRules(squadRules);
  let seenTo = start;
  let ranAt = start;
  const dueRuns = (now: number) => ref.scheduledRuns(changes, deadlines, seenTo + 1, now).filter((at) => at > ranAt);
  const squadOf = (team: number) => [...where].flatMap(([code, at]) => (at.kind === "team" && at.team === team ? [code] : []));

  const refRun = (at: number, now: number) => {
    const input: ref.RunInput = {
      scheduled: at,
      order: order === "rotating" ? ref.rotatingOrderAt({ teams: table(), wins, at: now }) : ref.reverseTableOrderAt({ tableAtLastGameweekEnd: tableAtEnd, lastEnd, wins, at: now }),
      claims: Object.fromEntries(claims.map((his, team) => [String(team), his.map(({ id, player, drop }) => ({ id, playerId: String(player), dropId: drop === null ? null : String(drop) }))])),
      squads: Object.fromEntries(teams.map((_, team) => [String(team), squadOf(team).map(String)])),
      players: Object.fromEntries(men.map((man) => [String(man.code), toRefPlayer(man)])),
      clearsAt: Object.fromEntries([...where].flatMap(([code, state]) => (state.kind === "waivers" ? [[String(code), state.clearsAt]] : []))),
      heldInTrade: [],
      rules: rulesNow,
      alreadyOutside: "allowed",
    };
    const result = ref.runWaivers(input);
    for (const each of result.outcomes) {
      count(`bid ${each.result}${each.result === "failed" ? ` (${each.reasons.join(", ")})` : ""}`);
      if (each.result !== "won") continue;
      const [team, code, drop] = [Number(each.teamId), Number(each.claim.playerId), each.claim.dropId === null ? null : Number(each.claim.dropId)];
      if (drop !== null) letGo(drop, at, "manager");
      where.set(code, { kind: "team", team, arrival: "claim", at });
      wins.push({ teamId: each.teamId, at: now + wins.length / 1000 });
    }
    for (const id of result.freeAgents) where.set(Number(id), { kind: "free" });
    for (const [team, his] of claims.entries()) claims[team] = his.filter(({ id }) => result.waiting.some(({ claim }) => claim.id === id));
    league.runsMade.push({ scheduled: at, madeAt: now });
    ranAt = at;
    count("runs made");
  };
  const letGo = (code: number, at: number, droppedBy: "manager" | "commissioner") => {
    const was = where.get(code);
    if (was?.kind !== "team") throw new Error(`${code} isn't on a team`);
    const went = ref.afterDrop({ droppedBy, arrival: was.arrival, arrivedAt: was.at, droppedAt: at, deadlines });
    count(`${droppedBy} lets go, ${went.where}`);
    where.set(code, went.where === "waivers" ? { kind: "waivers", clearsAt: went.clearsAt } : { kind: "free" });
  };
  /** The cron's look, on both sides: the free agents of a deadline passed go back, and a run due is made. */
  const cron = async () => {
    const now = Date.now();
    const passed = deadlines.filter((deadline) => deadline > seenTo && deadline <= now).at(-1);
    const due = dueRuns(now).at(-1);
    if (passed !== undefined) {
      for (const [code, state] of where) if (state.kind === "free") where.set(code, { kind: "waivers", clearsAt: passed });
      await t.run((ctx) => recordPassedDeadlines(ctx));
      count("deadlines");
    }
    if (due !== undefined) {
      if (ref.runIsSkipped(league, due, now)) {
        count("runs skipped");
        ranAt = due;
      } else refRun(due, now);
    }
    seenTo = now;
    await t.mutation(internal.waivers.waiverRun.runDue, {});
    for (let jobs = 0; jobs < 6; jobs++) await elapse(t, 0);
  };

  const people = await Promise.all(emails.map((email) => actingAs(t, email)));
  const commissioner = await actingAs(t, COMMISSIONER);
  /** Whether the site takes it, and the words it refuses it with. */
  const asked = async (doing: Promise<unknown>): Promise<{ took: true; gave: unknown } | { took: false; words: string }> => {
    try {
      return { took: true, gave: await doing };
    } catch (error) {
      const data = (error as { data?: unknown }).data;
      if (typeof data !== "string") throw error;
      return { took: false, words: data };
    }
  };
  const log: string[] = [];

  /** One move, by a manager or the commissioner: what differs, or null. */
  const act = async (): Promise<string | null> => {
    const now = Date.now();
    const phase = ref.phaseAt(league, now);
    const team = draw.between(0, teams.length - 1);
    const squad = squadOf(team);
    const everyone = [...where.keys()];
    const inKind = (kind: Where["kind"]) => everyone.filter((code) => where.get(code)!.kind === kind);
    const kind = draw.oneOf(["claim", "claim", "claim", "claim", "drop", "pickUp", "pickUp", "withdraw", "rank", "changeDrop", "release", "assign", "move", "runNow"] as const);
    const differs = (what: string, site: { took: boolean; words?: string }, refusals: readonly string[]) => {
      log.push(`${new Date(now).toISOString()} ${phase} ${what}: ${site.took ? "done" : site.words}`);
      count(`${what.split(" ")[0]} ${site.took ? "done" : "refused"} (${phase})`);
      return site.took === (refusals.length === 0) ? null : `${what} in ${phase}: site ${site.took ? "does it" : `says "${site.words}"`}, spec ${refusals.length === 0 ? "does it" : `refuses (${refusals.join(", ")})`}`;
    };
    if (kind === "claim") {
      const player = draw.oneOf(chance(draw, 0.9) && inKind("waivers").length > 0 ? inKind("waivers") : everyone);
      const drop = chance(draw, 0.2) ? null : chance(draw, 0.95) ? draw.oneOf(squad) : draw.oneOf(inKind("team"));
      if (claims[team].some((each) => each.player === player && each.drop === drop)) return null;
      const state = where.get(player)!;
      const due = dueRuns(now).filter((at) => !ref.runIsSkipped(league, at, now));
      const refusals: string[] = ref.newClaimRefusals({ phase, now, player: state.kind === "waivers" ? { where: "waivers", clearsAt: state.clearsAt } : { where: state.kind === "free" ? "freeAgent" : "owned" }, playerHasPosition: ref.hasPosition(toRefPlayer(byCode.get(player)!), false), runsDueNotMade: due, pendingClaims: claims[team].length, squadSize: squad.length, maxSquad: MAXIMUM, dropId: drop === null ? null : String(drop) });
      if (drop !== null && !squad.includes(drop)) refusals.push("dropNotYours");
      if (refusals.length === 1) count(`claim refused only as ${refusals[0]}`);
      const site = await asked(people[team].mutation(api.waivers.waiverClaims.putIn, { leagueId, playerCode: player, dropCode: drop }));
      if (site.took) claims[team].push({ id: site.gave as Id<"waiverClaims">, player, drop });
      return differs(`claim ${player} for ${drop} by ${team}`, site, refusals);
    }
    if (kind === "drop") {
      const code = draw.oneOf(squad);
      if (squad.length < MAXIMUM - 3) return null;
      const refusals = ref.dropRefusals({ phase, playerId: String(code), squad: squad.map((each) => toRefPlayer(byCode.get(each)!)), heldInTrade: [], rules: { ...rulesNow, minSquad: 0 } });
      const site = await asked(people[team].mutation(api.waivers.waivers.drop, { leagueId, playerCode: code }));
      if (site.took) letGo(code, now, "manager");
      return differs(`drop ${code} by ${team}`, site, refusals);
    }
    if (kind === "pickUp") {
      const code = draw.oneOf(chance(draw, 0.85) && inKind("free").length > 0 ? inKind("free") : everyone.filter((each) => !squad.includes(each)));
      const drop = chance(draw, 0.25) ? null : draw.oneOf(squad);
      const refusals = ref.pickupRefusals({ phase, player: toRefPlayer(byCode.get(code)!), isFreeAgent: where.get(code)!.kind === "free", squad: squad.map((each) => toRefPlayer(byCode.get(each)!)), dropId: drop === null ? null : String(drop), heldInTrade: [], rules: { ...rulesNow, minSquad: 0 } });
      const site = await asked(people[team].mutation(api.waivers.freeAgents.pickUp, { leagueId, playerCode: code, dropCode: drop }));
      if (site.took) {
        if (drop !== null) letGo(drop, now, "manager");
        where.set(code, { kind: "team", team, arrival: "freeAgent", at: now });
      }
      return differs(`pickUp ${code} for ${drop} by ${team}`, site, refusals);
    }
    if (kind === "withdraw" || kind === "changeDrop") {
      if (claims[team].length === 0) return null;
      const claim = draw.oneOf(claims[team]);
      if (kind === "withdraw") {
        const site = await asked(people[team].mutation(api.waivers.waiverClaims.withdraw, { leagueId, claimId: claim.id }));
        if (site.took) claims[team] = claims[team].filter((each) => each !== claim);
        return differs(`withdraw ${claim.player} by ${team}`, site, ref.claimCanBe("withdrawn", phase, false) ? [] : ["run made"]);
      }
      const drop = chance(draw, 0.2) ? null : draw.oneOf(squad);
      const can = settled(() => ref.claimCanBe("givenAnotherDrop", phase, false));
      if ("silent" in can || claims[team].some((each) => each.player === claim.player && each.drop === drop)) return null;
      const site = await asked(people[team].mutation(api.waivers.waiverClaims.changeDrop, { leagueId, claimId: claim.id, dropCode: drop }));
      if (site.took) claim.drop = drop;
      return differs(`changeDrop ${claim.player} for ${drop} by ${team}`, site, drop === null && squad.length >= MAXIMUM ? ["nameWhoGoes"] : []);
    }
    if (kind === "rank") {
      if (claims[team].length < 2) return null;
      const ranked = shuffled(draw, claims[team]);
      const site = await asked(people[team].mutation(api.waivers.waiverClaims.rank, { leagueId, claimIds: ranked.map(({ id }) => id) }));
      if (site.took) claims[team] = ranked;
      return differs(`rank by ${team}`, site, ref.claimCanBe("reRanked", phase, false) ? [] : ["run made"]);
    }
    if (kind === "release") {
      if (!chance(draw, 0.5) || squad.length < MAXIMUM - 3) return null;
      const code = draw.oneOf(squad);
      const site = await asked(commissioner.mutation(api.squads.squads.release, { leagueId, playerCode: code }));
      if (site.took) letGo(code, now, "commissioner");
      return differs(`release ${code} from ${team}`, site, []);
    }
    if (kind === "assign" || kind === "move") {
      if (!chance(draw, 0.5) || squad.length >= MAXIMUM) return null;
      const code = draw.oneOf(kind === "assign" ? [...inKind("free"), ...inKind("waivers")].slice(0, 6) : inKind("team").filter((each) => !squad.includes(each)));
      const site = await asked(commissioner.mutation(api.squads.squads[kind], { leagueId, playerCode: code, teamId: teams[team] }));
      if (site.took) where.set(code, { kind: "team", team, arrival: "commissioner", at: now });
      return differs(`${kind} ${code} to ${team}`, site, []);
    }
    if (!chance(draw, 0.15)) return null;
    const refusals = ref.runIsSkipped(league, now, now) ? ["locked"] : [];
    const site = await asked(commissioner.mutation(api.waivers.waiverRunNow.runNow, { leagueId }));
    if (site.took) refRun(now, now);
    return differs("runNow", site, refusals);
  };

  /** Whether both leagues stand the same: squads, waivers, bids and, now and then, what Claims shows. */
  const compare = async (looks: boolean): Promise<string | null> => {
    const site = await t.run(async (ctx) => ({ squads: await ctx.db.query("squadPlayers").collect(), waivers: await ctx.db.query("waiverPlayers").collect(), claims: await ctx.db.query("waiverClaims").withIndex("by_leagueId_and_teamId_and_rank", (q) => q.eq("leagueId", leagueId)).collect() }));
    const of = (list: string[]) => list.sort().join(" ");
    const siteStates = of([...site.squads.map(({ playerCode, teamId }) => `${playerCode}@${teams.indexOf(teamId)}`), ...site.waivers.map(({ playerCode, claimableFrom }) => `${playerCode}~${claimableFrom}`)]);
    const refStates = of([...where].flatMap(([code, state]) => (state.kind === "team" ? [`${code}@${state.team}`] : state.kind === "waivers" ? [`${code}~${state.clearsAt}`] : [])));
    if (siteStates !== refStates) {
      const [ours, theirs] = [new Set(siteStates.split(" ")), new Set(refStates.split(" "))];
      return `players: site only ${[...ours].filter((each) => !theirs.has(each)).join(", ")}; spec only ${[...theirs].filter((each) => !ours.has(each)).join(", ")}`;
    }
    const siteClaims = teams.map((id) => site.claims.filter(({ teamId }) => teamId === id).map(({ _id }) => _id).join());
    const refClaims = claims.map((his) => his.map(({ id }) => id).join());
    if (siteClaims.join("|") !== refClaims.join("|")) return `bids in: site ${siteClaims.join("|")}, spec ${refClaims.join("|")}`;
    if (!looks) return null;
    const now = Date.now();
    const view = await waiversOf(people[0], leagueId);
    const phase = ref.phaseAt(league, now);
    if (view.locked !== (phase === "locked") || (!view.locked && view.windowOpen !== (phase === "window"))) return `Claims says locked ${view.locked}, window open ${view.windowOpen}; spec ${phase}`;
    const orderNow = order === "rotating" ? ref.rotatingOrderAt({ teams: table(), wins, at: now + 1 }) : ref.reverseTableOrderAt({ tableAtLastGameweekEnd: tableAtEnd, lastEnd, wins, at: now + 1 });
    const siteOrder = view.teams.map(({ teamId }) => String(teams.indexOf(teamId)));
    count("Claims read");
    return siteOrder.join() === orderNow.join() ? null : `order: site ${siteOrder.join()}, spec ${orderNow.join()}`;
  };

  // The story's times: moves thick around each deadline, last match and run, with the cron a few minutes on.
  const events: { at: number; kind: "act" | "cron" | "over" | "save"; gameweek?: number }[] = [];
  const saveAt = draw.between(start + HOUR_MS, end);
  const later = { savedAt: saveAt, value: toRefRuns(chance(draw, 0.5) ? [{ day: "friday", hour: 11, minute: 0 }, { day: "tuesday", hour: 18, minute: 30 }] : [{ day: "monday", hour: 9, minute: 0 }, { day: "thursday", hour: 18, minute: 0 }]) };
  const boundaries = [...deadlines, ...ref.scheduledRuns([...changes, later], deadlines, start + 1, end)].filter((at) => at > start && at < end);
  for (const at of new Set(boundaries)) {
    for (const after of [-1, 0, 30_000, 59_999, 61_000, 150_000]) for (let each = 0; each < 1; each++) events.push({ at: at + after, kind: "act" });
    events.push({ at: at + draw.between(200, 299) * 1000, kind: "cron" });
  }
  for (const [index, { lastMatchOver }] of gameweeks.entries()) if (index > 4 && lastMatchOver! < end) events.push({ at: lastMatchOver! - 1, kind: "act" }, { at: lastMatchOver!, kind: "over", gameweek: index + 1 }, { at: lastMatchOver! + 1, kind: "act" });
  for (let each = 0; each < 110; each++) events.push({ at: draw.between(start + 10 * MINUTE_MS, end), kind: "act" });
  events.push({ at: saveAt, kind: "save" });
  events.sort((one, other) => one.at - other.at);

  vi.setSystemTime(start + MINUTE_MS);
  await cron();
  for (const [step, event] of events.entries()) {
    if (event.at <= Date.now()) continue;
    vi.setSystemTime(event.at);
    let wrong: string | null = null;
    if (event.kind === "cron") {
      await cron();
      log.push(`${new Date().toISOString()} cron`);
    } else if (event.kind === "over") {
      await t.run((ctx) => ctx.db.insert("matchScores", { fixtureCode: event.gameweek!, state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: 90, readBy: "sixHourly", readAt: event.at, fullTimeAt: event.at }));
      await scoresFor(event.gameweek!);
      log.push(`${new Date().toISOString()} GW${event.gameweek} over`);
    } else if (event.kind === "save") {
      runs = later.value.map(({ day, hour, minute }) => ({ day: DATE_DAYS[day], hour, minute }));
      const { rules } = await latestRules(t, leagueId);
      await changeRules(t, leagueId, { ...rules, waivers: { runs, order } });
      changes.push({ savedAt: Date.now(), value: later.value });
      log.push(`${new Date().toISOString()} run times saved`);
    } else {
      wrong = await act();
    }
    wrong ??= await compare(event.kind !== "act" || step % 9 === 0);
    if (wrong !== null) return { size: step, seed, wrong, order, runs: JSON.stringify(runs), last: log.slice(-8), gameweeks: gameweeks.slice(4, 8).map(({ deadline, lastMatchOver }) => [new Date(deadline).toISOString(), new Date(lastMatchOver!).toISOString()]) };
  }
  return null;
}

describe("weeks of a league", () => {
  test("bids, drops, signings, runs and deadlines leave both leagues the same", { timeout: 110_000 }, async () => {
    const tally: Record<string, number> = {};
    const diffs: { size: number; [key: string]: unknown }[] = [];
    for (let story = 0; story < 6; story++) {
      const wrong = await playStory(SEED + 100 + story, tally);
      vi.useRealTimers();
      if (wrong !== null) diffs.push(wrong);
    }
    console.log(`stories: ${JSON.stringify(Object.fromEntries(Object.entries(tally).sort()), null, 1)}`);
    expect(shown(diffs)).toEqual([]);
  });
});

describe("differences left standing", () => {
  // S22.10: "The squad has no limits by line". The smallest case, in a league as the admin makes it.
  const KEEPERS = [1, 2];
  const DEFENDERS = [3, 4, 5, 6];
  const SQUAD: Man[] = [
    ...KEEPERS.map((code): Man => ({ code, club: CLUBS[0].code, positions: ["GK"] })),
    ...DEFENDERS.map((code): Man => ({ code, club: CLUBS[1].code, positions: ["CB"] })),
    ...[7, 8, 9].map((code): Man => ({ code, club: CLUBS[2].code, positions: ["CM"] })),
    ...[10, 11].map((code): Man => ({ code, club: CLUBS[3].code, positions: ["ST"] })),
  ];
  const STRIKER: Man = { code: 12, club: CLUBS[4].code, positions: ["ST"] };

  async function classicLeague() {
    const league = await runLeague([...SQUAD, STRIKER], true);
    const { t, leagueId, teams } = league;
    await t.run(async (ctx) => {
      await setLines(ctx);
      for (const { code } of SQUAD) await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerCode: code });
    });
    const { rules } = await latestRules(t, leagueId);
    expect(rules.classic).toBe(true);
    const before = SQUAD.map(toRefPlayer);
    const after = [...before.slice(0, 2), ...before.slice(3), toRefPlayer(STRIKER)];
    expect(ref.limitsBroken(before, after, { ...toRefRules(rules.squad), classic: true })).toEqual({ broken: [], unsettled: [] });
    return { ...league, rules };
  }

  test("DIFFERENCE S22.10 a classic league's bid isn't refused for leaving three defenders", async () => {
    const { t, leagueId, teams, emails, rules } = await classicLeague();
    const at = Date.now() + HOUR_MS;
    await t.run((ctx) => ctx.db.insert("waiverPlayers", { leagueId, playerCode: STRIKER.code, claimableFrom: at }));
    await (await actingAs(t, emails[0])).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerCode: STRIKER.code, dropCode: DEFENDERS[0] });
    vi.setSystemTime(at);
    await t.mutation(internal.waivers.waiverRun.run, { leagueId, at });
    const { owner, letters } = await t.run(async (ctx) => ({
      owner: (await ctx.db.query("squadPlayers").collect()).find(({ playerCode }) => playerCode === STRIKER.code)?.teamId ?? null,
      letters: (await ctx.db.query("letters").collect()).filter(({ to }) => to === emails[0]).map(({ subject, body }) => `${subject}: ${body}`),
    }));
    console.log(`classic bid: minimums the league started with ${JSON.stringify(rules.squad.minimumByArea)}; won ${owner !== null}; letters ${JSON.stringify(letters)}`);
    expect(owner).toBe(teams[0]);
  });

  test("DIFFERENCE S22.10 a classic league's free agent signing isn't refused for leaving three defenders", async () => {
    const { t, leagueId, emails } = await classicLeague();
    vi.setSystemTime(Date.now() + HOUR_MS);
    await (await actingAs(t, COMMISSIONER)).mutation(api.waivers.waiverRunNow.runNow, { leagueId });
    const said = await (await actingAs(t, emails[0])).mutation(api.waivers.freeAgents.pickUp, { leagueId, playerCode: STRIKER.code, dropCode: DEFENDERS[0] }).then(() => "signed", (error: { data?: unknown }) => String(error.data ?? error));
    console.log(`classic signing: ${said}`);
    expect(said).toBe("signed");
  });
});
