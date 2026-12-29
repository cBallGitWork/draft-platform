// The draft worked out twice: by the site (convex/draft/, and the managers' and commissioner's own
// mutations), and by a version written afresh from the spec by someone who never saw the code
// (draft-the-draft.ts). Seeded, so every run gives the same cases.

import { ConvexError } from "convex/values";
import { describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { autoPickOrder } from "../../../convex/draft/autoPickOrder";
import { draftOrderOf } from "../../../convex/draft/draftOrder";
import { whyNotLegal, type DraftPlayer, type NotLegal } from "../../../convex/draft/legalPlayers";
import { pickOnTheClock, picksLeftFor, type TradedPick } from "../../../convex/draft/snakeOrder";
import { startAfterDraft } from "../../../convex/gameweeks/scoringStart";
import { leagueDeadlineOf } from "../../../convex/gameweeks/leagueDeadlines";
import { AREAS, areasOf, type Area } from "../../../convex/lineup/pitch";
import { UP_NEXT_SUBJECT } from "../../../convex/mail/draftLetterWords";
import type { Position } from "../../../convex/positions/positionTables";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, CHELSEA, COVENTRY, insertClubs, insertPlayers, insertSeasonPoints } from "../../support/convex/footballRows.harness";
import { changeEveryRules, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, COMMISSIONER, freshLeague, MANAGERS } from "../../support/convex/leagues.harness";
import { silenceConsoleWarn, siteDown } from "../../support/convex/test.harness";
import { seededRandom } from "../../support/seededDraw";
import * as ref from "/private/tmp/claude-501/s/430005243856/scratchpad/r4/ref/draft-the-draft.ts";

const SEED = 20261229;
type Draw = ReturnType<typeof seededRandom>;
const chance = (draw: Draw, share: number) => draw.next() < share;
function shuffled<Item>(draw: Draw, items: readonly Item[]): Item[] {
  const left = [...items];
  return items.map(() => left.splice(draw.between(0, left.length - 1), 1)[0]);
}
/** What the reference gives, or the words it says the spec is silent with. */
function settled<Out>(work: () => Out): { out: Out } | { silent: string } {
  try {
    return { out: work() };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("silent: ")) return { silent: error.message };
    throw error;
  }
}
/** The site's names for the two the reference calls DM and AM. */
const SITE_POSITION: Partial<Record<ref.Position, Position>> = { DM: "CDM", AM: "CAM" };
const sitePosition = (position: ref.Position) => SITE_POSITION[position] ?? (position as Position);

type Diff = { size: number; [key: string]: unknown };
const shown = (diffs: Diff[]) => [...diffs].sort((one, other) => one.size - other.size).slice(0, 4);

// --- Whose pick it is ---------------------------------------------------------------------------

/** Picks traded one for one, each by the team holding it then, some traded on and some back. */
function drawTrades(draw: Draw, order: string[], rounds: number, count: number): ref.PickTrade[] {
  const trades: ref.PickTrade[] = [];
  for (let index = 0; index < count; index++) {
    const pick = (): ref.PickRef => {
      const again = trades.length > 0 && chance(draw, 0.5) ? draw.oneOf(trades) : null;
      return again === null ? { team: draw.oneOf(order), round: draw.between(1, rounds) } : draw.oneOf([again.aGives, again.bGives]);
    };
    const [aGives, bGives] = [pick(), pick()];
    const [a, b] = [ref.ownerOf(aGives, trades), ref.ownerOf(bGives, trades)];
    if (a !== b) trades.push({ a, b, aGives, bGives });
  }
  return trades;
}

describe("whose pick it is", () => {
  test("S04.18 S04.3 S04.33 every turn, the picks each team has left and the pick after each", () => {
    const draw = seededRandom(SEED);
    let compared = 0;
    for (let index = 0; index < 1500; index++) {
      const teams = draw.between(2, 20);
      const rounds = draw.oneOf([1, 2, 11, 16, 20, 25]);
      const order = shuffled(draw, Array.from({ length: teams }, (_, each) => `T${each + 1}`));
      const trades = drawTrades(draw, order, rounds, draw.oneOf([0, 0, 1, 3, 8]));
      const turns = ref.allTurns(order, rounds, trades);
      const traded: TradedPick<string>[] = [];
      for (let round = 1; round <= rounds; round++)
        for (const team of order) {
          const owner = ref.ownerOf({ team, round }, trades);
          if (owner !== team) traded.push({ round, teamId: team, ownerId: owner });
        }
      for (const made of [0, 1, teams - 1, teams, turns.length - 1, turns.length, draw.between(0, turns.length)]) {
        const wants = ref.whoIsUp(turns, made);
        const says = pickOnTheClock(order, rounds, made, traded);
        expect(says).toEqual(wants === null ? null : { pick: wants.turn, round: wants.round, team: wants.team, via: wants.via });
        const team = draw.oneOf(order);
        expect(picksLeftFor(order, rounds, made, traded, team)).toBe(ref.picksLeft(turns, made, team));
        compared++;
      }
    }
    console.log(`whose pick: ${compared} turns`);
  });
});

describe("the order", () => {
  test("S04.18 the order set, and teams that join after going to the bottom", () => {
    const draw = seededRandom(SEED + 8);
    for (let index = 0; index < 1000; index++) {
      const teams = Array.from({ length: draw.between(2, 20) }, (_, each) => ({ _id: `T${each + 1}` as Id<"teams"> }));
      const joined = teams.map(({ _id }, each) => ({ team: String(_id), joinedAt: each }));
      const there = draw.between(1, teams.length);
      const set = chance(draw, 0.2) ? undefined : shuffled(draw, teams.slice(0, there).map(({ _id }) => _id));
      const first = ref.orderTeamsJoined(joined.slice(0, there));
      const wants = joined.slice(there).reduce((order, { team }) => ref.orderAfterJoin(order, team), set === undefined ? first : ref.setOrder(first, set.map(String), false));
      expect(draftOrderOf(teams, set).map(({ _id }) => String(_id))).toEqual(wants);
    }
  });
});

// --- Who may be picked --------------------------------------------------------------------------

type Man = { id: string; club: number; positions: ref.Position[] };
const KINDS: ref.Position[][] = [["GK"], ["CB"], ["FB"], ["WB"], ["DM"], ["CM"], ["WM"], ["AM"], ["W"], ["SS"], ["ST"], ["CB", "DM"], ["ST", "W"], ["FB", "WM"]];
const bySite = (man: Man): DraftPlayer => ({ clubCode: man.club, areas: AREAS.filter((area) => (ref.areasOf(man.positions) as Area[]).includes(area)) });
const byRef = (man: Man): ref.Player => ({ id: man.id, name: man.id, club: String(man.club), hasPosition: true, areas: ref.areasOf(man.positions), inLeaguesCompetitions: true });
const drafted = (man: Man): ref.Drafted => ({ id: man.id, clubWhenDrafted: String(man.club), clubNow: String(man.club), areasWhenDrafted: ref.areasOf(man.positions) });
const REASON: Record<NotLegal, ref.WhyNot | "none left"> = { squadFull: "none left", clubFull: "clubFull", areasShort: "tooFewPicksLeft", noFinish: "noLegalFinish", othersShort: "anotherTeamNeedsHim" };

type Room = { rounds: number; minimums: Record<Area, number>; clubMaximum: number | null; squads: Man[][]; pool: Man[] };
/** Both versions on every undrafted man for `team`, its picks left counted from its squad. */
function legality({ rounds, minimums, clubMaximum, squads, pool }: Room, team: number) {
  const picksLeft = (of: number) => rounds - squads[of].length;
  const why = whyNotLegal(squads[team].map(bySite), picksLeft(team), { size: { minimum: 1, maximum: rounds }, minimumByArea: minimums, maxPerClub: clubMaximum }, pool.map(bySite), squads.filter((_, other) => other !== team).map((squad) => squad.map(bySite)));
  const state = (of: number): ref.TeamState => ({ team: String(of), squad: squads[of].map(drafted), picksLeft: picksLeft(of) });
  const others = squads.flatMap((_, other) => (other === team ? [] : [state(other)]));
  const undrafted = pool.map(byRef);
  const known = new Map<string, ReturnType<typeof settled<ref.WhyNot | null>>>();
  return pool.map((man) => {
    const key = `${man.club}|${man.positions.join()}`;
    if (!known.has(key)) known.set(key, settled(() => ref.whyCantPick(byRef(man), state(team), others, undrafted, { minimums, clubMaximum })));
    const says = why(bySite(man));
    return { man, says: says === null ? null : REASON[says], wants: known.get(key)! };
  });
}
const manWords = ({ club, positions }: Man) => `${positions.join("/")} at club ${club}`;

/** Whether every team can still reach its minimums from the men left, none used twice. */
const enoughForAll = ({ rounds, minimums, clubMaximum, squads, pool }: Room) =>
  ref.allCanReachMinimums(
    squads.map((squad, team) => ({ team: String(team), picksLeft: rounds - squad.length, owned: squad.map((man) => ({ id: man.id, club: String(man.club), areas: ref.areasOf(man.positions) })) })),
    pool.map((man) => ({ id: man.id, club: String(man.club), areas: ref.areasOf(man.positions) })),
    { minimums, clubMaximum },
  );

/** A league small enough to check whole, its pool from plenty to none to spare. */
function drawRoom(draw: Draw): Room {
  const teams = draw.between(2, 4);
  const rounds = draw.between(2, 5);
  const minimums = Object.fromEntries(AREAS.map((area) => [area, 0])) as Record<Area, number>;
  for (let left = draw.between(0, rounds); left > 0; left--) minimums[draw.oneOf(AREAS)]++;
  const clubs = draw.between(2, 6);
  const clubMaximum = chance(draw, 0.4) ? null : draw.between(Math.ceil(rounds / clubs), rounds);
  const spare = draw.oneOf([0, 1, 2, 4, 10]);
  const kinds = shuffled(draw, KINDS).slice(0, draw.between(3, 8));
  if (minimums.goalkeeper > 0) kinds.push(["GK"]);
  const pool = Array.from({ length: teams * rounds + spare }, (_, index): Man => ({ id: `P${index + 1}`, club: draw.between(1, clubs), positions: draw.oneOf(kinds) }));
  return { rounds, minimums, clubMaximum, squads: Array.from({ length: teams }, () => []), pool };
}

describe("the areas a man counts for", () => {
  test("S06.6 every set of up to 3 positions, a striker with no SS or AM aside", () => {
    const all: ref.Position[] = ["GK", "CB", "FB", "WB", "DM", "CM", "WM", "AM", "W", "SS", "ST"];
    const sets = all.flatMap((one) => all.flatMap((two) => all.map((three) => [...new Set([one, two, three])])));
    const sorted = (areas: readonly string[]) => JSON.stringify([...areas].sort());
    const differ = sets.filter((set) => sorted(areasOf(set.map(sitePosition))) !== sorted(ref.areasOf(set)));
    // Only the striker below, whom S06.9 puts in attacking midfield too.
    expect(differ.filter((set) => !set.includes("ST") || set.includes("SS") || set.includes("AM"))).toEqual([]);
    console.log(`areas: ${sets.length} sets, ${differ.length} differ, each a striker with neither SS nor AM`);
  });
});

describe("who may be picked", () => {
  test("S04.19 S04.35 every undrafted man, at every turn of small drafts", { timeout: 60_000 }, () => {
    const draw = seededRandom(SEED + 1);
    const diffs: Diff[] = [];
    const silent = new Map<string, number>();
    const seen = new Map<string, number>();
    let compared = 0;
    let allBlocked = 0;
    for (let index = 0; index < 1500; index++) {
      const room = drawRoom(draw);
      if (!enoughForAll(room)) continue;
      const teams = room.squads.length;
      let differed = false;
      for (let made = 0; made < teams * room.rounds && !differed; made++) {
        const round = Math.floor(made / teams);
        const team = round % 2 === 0 ? made % teams : teams - 1 - (made % teams);
        const answers = legality(room, team);
        for (const { man, says, wants } of answers) {
          if ("silent" in wants) {
            silent.set(wants.silent, (silent.get(wants.silent) ?? 0) + 1);
            continue;
          }
          compared++;
          seen.set(String(wants.out), (seen.get(String(wants.out)) ?? 0) + 1);
          if (says === wants.out) continue;
          // Every man his own squad allows would leave another team short: the spec's greying out "always
          // leaves a legal pick", and legalPlayers.ts then greys out nobody for the others' sake.
          if (says === null && wants.out === "anotherTeamNeedsHim" && !answers.some((each) => "out" in each.wants && each.wants.out === null)) {
            allBlocked++;
            continue;
          }
          differed = true;
          diffs.push({ enoughBefore: enoughForAll(room), size: room.pool.length * 10 + room.squads.flat().length, man: manWords(man), site: says, spec: wants.out, picksLeft: room.rounds - room.squads[team].length, clubMaximum: room.clubMaximum, minimums: Object.entries(room.minimums).filter(([, least]) => least > 0).join(" "), his: room.squads[team].map(manWords).join(", "), others: room.squads.filter((_, other) => other !== team).map((squad) => squad.map(manWords).join(", ") || "none"), left: room.pool.map(manWords).join(", ") });
        }
        const legal = answers.filter(({ says, wants }) => says === null && (!("out" in wants) || wants.out === null));
        if (legal.length === 0) break;
        const { man } = draw.oneOf(legal);
        room.squads[team].push(man);
        room.pool.splice(room.pool.indexOf(man), 1);
      }
    }
    console.log(`who may be picked: ${compared} men, ${JSON.stringify([...seen])}, ${diffs.length} differ; every pick hurts another team ${allBlocked}; silent ${JSON.stringify([...silent])}\n${JSON.stringify(shown(diffs), null, 1)}`);
    const pairs = new Map<string, number>();
    for (const { site, spec, enoughBefore } of diffs) pairs.set(`${site} v ${spec} ${enoughBefore}`, (pairs.get(`${site} v ${spec} ${enoughBefore}`) ?? 0) + 1);
    console.log(JSON.stringify([...pairs]));
    // The one kind that differs, legalPlayers.ts's `spareKinds` says of itself: a team's room at a club is
    // counted for each kind of player alone. It takes a position all but drafted out (see the whole drafts below).
    expect(diffs.filter(({ site, spec }) => site !== null || spec !== "anotherTeamNeedsHim")).toEqual([]);
  });
});

// --- Whom auto-pick takes -----------------------------------------------------------------------

describe("whom auto-pick takes", () => {
  test("S04.8 S04.9 S04.25 the queue, the ranking, last season's points, newcomers by name, the do-not-draft list", () => {
    const draw = seededRandom(SEED + 2);
    const NAMES = ["Saka", "Palmer", "Ødegaard", "Odegaard", "van Dijk", "Van de Ven", "Álvarez", "Alisson", "De Bruyne", "de Ligt", "O'Riley", "Šeško", "Sesko", "Zubimendi", "J. Murphy", "Murphy"];
    const diffs: Diff[] = [];
    let compared = 0;
    let silent = 0;
    for (let index = 0; index < 3000; index++) {
      const men = shuffled(draw, NAMES).slice(0, draw.between(1, NAMES.length));
      const codes = shuffled(draw, Array.from({ length: men.length + 3 }, (_, each) => each + 1));
      const players = men.map((name, each) => ({ code: codes[each], name, club: draw.between(1, 4), leftOrHeld: chance(draw, 0.15) }));
      const some = (share: number) => shuffled(draw, codes).filter(() => chance(draw, share));
      const doNotDraft = chance(draw, 0.15) ? codes : some(draw.oneOf([0, 0.2, 0.8]));
      const queue = some(draw.oneOf([0, 0.3, 0.7])).filter((code) => !doNotDraft.includes(code));
      const ranked = some(draw.oneOf([0, 0.3, 0.9]));
      const points = new Map(some(draw.oneOf([0, 0.5, 1])).map((code) => [code, draw.oneOf([-2, 0, 0, 12, 12, 80, 150])]));
      const undrafted = players.filter(({ leftOrHeld }) => !leftOrHeld);
      if (undrafted.length === 0) continue;
      const his = Array.from({ length: draw.between(0, 2) }, () => draw.between(1, 4));
      const clubMaximum = chance(draw, 0.5) ? null : draw.between(1, 2);
      const why = whyNotLegal(his.map((clubCode) => ({ clubCode, areas: [] })), 1, { size: null, minimumByArea: null, maxPerClub: clubMaximum }, undrafted.map(({ club }) => ({ clubCode: club, areas: [] })));
      const clubOf = new Map(undrafted.map(({ code, club }) => [code, club]));
      const site = autoPickOrder(undrafted, { queue, doNotDraft }, ranked, points).find((code) => why({ clubCode: clubOf.get(code)!, areas: [] }) === null) ?? null;
      const wants = settled(() => {
        try {
          return Number(
            ref.autoPickChoice(
              { team: "Ann", squad: his.map((club, each) => ({ id: `held${each}`, clubWhenDrafted: String(club), clubNow: String(club), areasWhenDrafted: [] })), picksLeft: 1 },
              [],
              players.map(({ code, name, club, leftOrHeld }) => ({ id: String(code), name, club: String(club), hasPosition: true, areas: [], inLeaguesCompetitions: !leftOrHeld })),
              { minimums: {}, clubMaximum },
              { queue: queue.map(String), doNotDraft: doNotDraft.map(String), ranking: Object.fromEntries(ranked.map((code, rank) => [String(code), rank + 1])), lastSeasonPoints: Object.fromEntries([...points].map(([code, sum]) => [String(code), sum])) },
            ).id,
          );
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("no legal pick")) return null;
          throw error;
        }
      });
      if ("silent" in wants) {
        silent++;
        continue;
      }
      compared++;
      if (wants.out !== site) diffs.push({ size: players.length, site, spec: wants.out, players, queue, doNotDraft, ranked, points: [...points], his, clubMaximum });
    }
    console.log(`auto-pick: ${compared} choices, ${silent} silent, ${diffs.length} differ\n${JSON.stringify(shown(diffs))}`);
    expect(shown(diffs)).toEqual([]);
  });
});

// --- Whole drafts at a real league's size ---------------------------------------------------------

/** A Premier League's worth of men: each club's, by position. */
const CLUB_SQUAD: ref.Position[][] = [["GK"], ["GK"], ["GK"], ["CB"], ["CB"], ["CB"], ["CB"], ["CB", "DM"], ["FB"], ["FB"], ["FB"], ["WB"], ["DM"], ["DM", "CM"], ["CM"], ["CM"], ["WM"], ["AM"], ["AM"], ["W"], ["W"], ["W"], ["ST", "W"], ["ST"], ["ST"], ["CB"], ["CM"]];

/** A whole draft in which each team takes the best man left on its own list that the site allows.
 *  The first pick, from 1, a team had nobody legal for, or null; and the teams ending short. */
function wholeDraft(draw: Draw, teams: number, rounds: number, clubMaximum: number | null, minimums: Record<Area, number>, wantedLast: Area | null = null) {
  const pool = Array.from({ length: 20 }, (_, club) => CLUB_SQUAD.map((positions, index): Man => ({ id: `C${club + 1}-${index + 1}`, club: club + 1, positions }))).flat();
  const squads: Man[][] = Array.from({ length: teams }, () => []);
  const lists = squads.map(() => {
    const list = shuffled(draw, pool);
    const late = (man: Man) => wantedLast !== null && bySite(man).areas.includes(wantedLast);
    return [...list.filter((man) => !late(man)), ...list.filter(late)];
  });
  const rules = { size: { minimum: 1, maximum: rounds }, minimumByArea: minimums, maxPerClub: clubMaximum };
  const left = new Set(pool);
  for (let made = 0; made < teams * rounds; made++) {
    const round = Math.floor(made / teams);
    const team = round % 2 === 0 ? made % teams : teams - 1 - (made % teams);
    const why = whyNotLegal(squads[team].map(bySite), rounds - squads[team].length, rules, [...left].map(bySite), squads.filter((_, other) => other !== team).map((squad) => squad.map(bySite)));
    const man = lists[team].find((each) => left.has(each) && why(bySite(each)) === null);
    if (man === undefined) return { stuckAt: made + 1, short: 0 };
    squads[team].push(man);
    left.delete(man);
  }
  return { stuckAt: null, short: squads.filter((squad) => ref.minimumsStillMissing(squad.map(({ positions }) => ref.areasOf(positions)), minimums) > 0).length };
}

test("S04.19 S04.35 whole drafts at a real league's size always end with every squad legal", { timeout: 60_000 }, () => {
  const draw = seededRandom(SEED + 3);
  const base = Object.fromEntries(AREAS.map((area) => [area, 0])) as Record<Area, number>;
  for (let index = 0; index < 4; index++) expect(wholeDraft(draw, 8, 16, 3, { ...base, goalkeeper: 2, defence: 4, midfield: 3, attack: 2 })).toEqual({ stuckAt: null, short: 0 });
  // As tight as the settings allow: every keeper in the league is needed, and nobody wants one until the end.
  for (let index = 0; index < 2; index++) expect(wholeDraft(draw, 20, 14, 1, { ...base, goalkeeper: 3 }, "goalkeeper")).toEqual({ stuckAt: null, short: 0 });
});

// --- The draft run through its own mutations ------------------------------------------------------

const PICK_MS = 30 * SECOND_MS;
const NAMES = ["A", "B", "C"];
type Model = {
  turns: ref.Turn[];
  picks: ref.MadePick[];
  control: Map<string, ref.Control>;
  clock: { startsAt: number; endsAt: number };
  putBack: boolean;
  /** From when a pick made at once is due, for a team that went on auto-pick, or lost its manager, with its clock running. */
  atOnceFrom: number;
  paused: { state: ref.Paused; pickMs: number } | null;
  pickMs: number;
  limit: number | "never";
  ended: boolean;
};

/** The reference's draft, moved on by hand: every answer in it is the reference's. */
class Second {
  constructor(public m: Model) {}
  up = () => ref.whoIsUp(this.m.turns, this.m.picks.length);
  upControl = () => this.m.control.get(this.up()!.team)!;
  /** When the draft next acts, and whether a clock running out is why. */
  due(): { at: number; ranOut: boolean } {
    const { clock, putBack, atOnceFrom, picks } = this.m;
    if (this.up() === null) return { at: ref.draftEndsAt(picks.at(-1)!.madeAt), ranOut: false };
    const at = ref.draftPicksAt(this.upControl(), clock.startsAt, clock.endsAt - clock.startsAt, putBack);
    return at === clock.endsAt ? { at, ranOut: true } : { at: Math.max(at, atOnceFrom), ranOut: false };
  }
  place(by: ref.MadePick["by"], at: number, how: { counted?: boolean; putOn?: boolean } = {}) {
    this.m.picks.push({ turn: this.up()!.turn, team: this.up()!.team, by, madeAt: at, countedAsMissed: how.counted ?? false, thatPutHimOnAuto: how.putOn ?? false });
    const startsAt = ref.nextClockStarts(at);
    this.m.clock = { startsAt, endsAt: startsAt + this.m.pickMs };
    this.m.putBack = false;
    this.m.atOnceFrom = 0;
  }
  /** The draft acts on everything due by `now`, first looking at `looksAt` when the site was down. */
  runTo(now: number, looksAt?: number) {
    let first = looksAt;
    while (!this.m.ended && this.m.paused === null) {
      const { at, ranOut } = this.due();
      const t = first === undefined ? at : Math.max(at, first);
      first = undefined;
      if (t > now) return;
      if (this.up() === null) {
        this.m.ended = true;
        return;
      }
      const control = this.upControl();
      const check = ref.checkClock(control, at, t, this.m.pickMs, ranOut);
      if (check.does === "restartClock") {
        this.m.clock = { startsAt: check.clockStartsAt, endsAt: check.clockEndsAt };
        continue;
      }
      if (check.does === "wait") return;
      const { team } = this.up()!;
      let how = {};
      if (control.hasManager && control.auto !== "off") this.m.control.set(team, { ...control, autoPicksSinceOn: control.autoPicksSinceOn + 1 });
      else if (check.missedPick) {
        const after = ref.afterClockRanOut(control, this.m.limit);
        this.m.control.set(team, after.control);
        how = { counted: after.counted, putOn: after.putOnAuto };
      }
      this.place("auto", t, how);
    }
  }
}

describe("a draft run through its own mutations", () => {
  test("the clock, pauses, undo, missed picks, auto-pick, managers coming and going, the site down", { timeout: 58_000 }, async () => {
    silenceConsoleWarn();
    const draw = seededRandom(SEED + 4);
    const diffs: Diff[] = [];
    const silent = new Map<string, number>();
    const done = new Map<string, number>();
    let events = 0;
    let drafts = 0;
    const until = vi.getRealSystemTime() + 36_000;
    for (; drafts < 40 && vi.getRealSystemTime() < until; drafts++) {
      const teamCount = draw.between(2, 3);
      // The commissioner's pick time saves only with a squad that can field its eleven.
      const rounds = draw.oneOf([3, 4, 5, 6, 11]);
      const limit = draw.oneOf([1, 1, 2, 2, 3, "never"] as const);
      const { t, leagueId, teams } = await freshLeague({ managers: MANAGERS.slice(0, teamCount), maxTeams: 4 });
      const emails = new Map(teams.map((_, index) => [NAMES[index], MANAGERS[index]]));
      const idOf = new Map(teams.map((team, index) => [NAMES[index], team]));
      const nameOf = new Map(teams.map((team, index) => [team, NAMES[index]]));
      const codes = Array.from({ length: teamCount * rounds + 6 }, (_, index) => 101 + index);
      await t.run(async (ctx) => {
        await insertClubs(ctx, [ARSENAL]);
        await insertPlayers(ctx, codes.map((code) => midfielder(code)));
      });
      await changeEveryRules(t, leagueId, (rules) => ({
        ...rules,
        squad: { size: { minimum: 1, maximum: rounds }, minimumByArea: null, maxPerClub: null },
        draft: { pickSeconds: PICK_MS / SECOND_MS, timeoutsBeforeAutoPick: limit === "never" ? null : limit, undrafted: "freeAgents" },
      }));
      const steps = draftSteps(() => ({ t, leagueId }));
      const { as } = steps;
      const control = new Map(NAMES.slice(0, teamCount).map((name): [string, ref.Control] => [name, { ...ref.newManager }]));
      const goes = async (name: string) => (await as(COMMISSIONER)).mutation(api.leagues.teams.removeManager, { leagueId, teamId: idOf.get(name)! });
      const order = [...control.keys()];
      for (const name of order) {
        if (!chance(draw, 0.25)) continue;
        await goes(name);
        const marked = chance(draw, 0.5);
        if (marked) await (await as(COMMISSIONER)).mutation(api.draft.draftCommissioner.markForCommissioner, { leagueId, teamId: idOf.get(name)!, marked });
        control.set(name, { ...ref.newManager, hasManager: false, commissionerPicksForIt: marked });
      }
      await steps.start();
      const start = Date.now();
      const model = new Second({ turns: ref.allTurns(order, rounds, []), picks: [], control, clock: { startsAt: start, endsAt: start + PICK_MS }, putBack: false, atOnceFrom: 0, paused: null, pickMs: PICK_MS, limit, ended: false });
      model.runTo(Date.now());
      await steps.pass(0);

      const row = async () =>
        t.run(async (ctx) => ({
          draft: (await ctx.db.query("drafts").unique())!,
          picks: await ctx.db.query("draftPicks").withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId)).collect(),
          letters: (await ctx.db.query("letters").collect()).filter(({ subject }) => subject === UP_NEXT_SUBJECT).map(({ to, body }) => ({ to, body: String(body) })),
        }));
      type Row = Awaited<ReturnType<typeof row>>;
      const autoOf = ({ draft }: Row, name: string) => {
        const held = draft.timeouts?.find(({ teamId }) => teamId === idOf.get(name));
        return { missed: held?.count ?? 0, auto: held?.autoPick === undefined ? "off" : held.autoPick === "chosen" ? "himself" : held.autoPick === "fullClock" ? "full clock next" : "at once" };
      };
      const siteSays = (site: Row) => {
        const { clock } = site.draft;
        return {
          picks: site.picks.map((pick) => `${nameOf.get(pick.teamId)} ${pick.auto ? "auto" : pick.own ? "manager" : "commissioner"} ${(pick.at - start) / 1000}`),
          // A clock already begun shows from now; paused, the time left on it.
          clock: clock === undefined ? "over" : clock.paused ? `paused, ${(clock.endsAt - Math.max(clock.paused.at, clock.startsAt)) / 1000} left` : clock.closing ? `ends ${(clock.startsAt - start) / 1000}` : `${(Math.max(clock.startsAt, Date.now()) - start) / 1000} to ${(clock.endsAt - start) / 1000}`,
          teams: order.map((name) => (model.m.control.get(name)!.hasManager ? { name, ...autoOf(site, name) } : { name, nobody: true })),
        };
      };
      const specSays = () => {
        const { m } = model;
        const left = () => {
          const { state } = m.paused!;
          return state.during === "clock" ? state.msLeft : model.up() === null ? 0 : m.paused!.pickMs;
        };
        return {
          picks: m.picks.map(({ team, by, madeAt }) => `${team} ${by} ${(madeAt - start) / 1000}`),
          clock: m.ended ? "over" : m.paused ? `paused, ${left() / 1000} left` : model.up() === null ? `ends ${(model.due().at - start) / 1000}` : `${(Math.max(m.clock.startsAt, Date.now()) - start) / 1000} to ${(m.clock.endsAt - start) / 1000}`,
          teams: order.map((name) => {
            const { hasManager, auto, missedPicks, autoPicksSinceOn } = m.control.get(name)!;
            return hasManager ? { name, missed: missedPicks, auto: auto === "off" ? "off" : auto === "turnedOnHimself" ? "himself" : autoPicksSinceOn === 0 ? "full clock next" : "at once" } : { name, nobody: true };
          }),
        };
      };
      /** The reference takes on what the site did, where the spec is silent or the two part. */
      const adopt = (site: Row) => {
        const { m } = model;
        const { clock } = site.draft;
        m.picks = site.picks.map((pick) => ({
          turn: pick.pick,
          team: nameOf.get(pick.teamId)!,
          by: pick.auto ? "auto" : pick.own ? "manager" : "commissioner",
          madeAt: pick.at,
          countedAsMissed: pick.timeout !== undefined,
          thatPutHimOnAuto: pick.timeout?.putOnAutoPick ?? false,
        }));
        for (const name of order) {
          const held = m.control.get(name)!;
          if (!held.hasManager) continue;
          const { missed, auto } = autoOf(site, name);
          m.control.set(name, { ...held, missedPicks: missed, auto: auto === "off" ? "off" : auto === "himself" ? "turnedOnHimself" : "byMissedPicks", autoPicksSinceOn: auto === "at once" ? Math.max(1, held.autoPicksSinceOn) : 0 });
        }
        m.ended = clock === undefined;
        if (clock === undefined) return;
        m.clock = { startsAt: clock.startsAt, endsAt: clock.endsAt };
        m.putBack = clock.fullClock === true;
        m.pickMs = site.draft.pickSeconds! * SECOND_MS;
        m.paused = clock.paused === undefined ? null : { pickMs: clock.paused.pickSeconds * SECOND_MS, state: clock.paused.at < clock.startsAt ? { during: "undoWindow", msLeft: clock.startsAt - clock.paused.at } : { during: "clock", msLeft: clock.endsAt - clock.paused.at } };
      };

      const story: string[] = [`${teamCount} teams, ${rounds} rounds, ${limit} missed picks; ${order.map((name) => (control.get(name)!.hasManager ? name : `${name} nobody${control.get(name)!.commissionerPicksForIt ? " (commissioner picks)" : ""}`)).join(", ")}`];
      /** A person's step, or time passing: `site` does it, `spec` works out what should follow. */
      const step = async (what: string, site: () => Promise<unknown>, spec: () => void, expectsRefusal = false) => {
        story.push(`${(Date.now() - start) / 1000}: ${what}`);
        events++;
        done.set(what.split(" ")[0], (done.get(what.split(" ")[0]) ?? 0) + 1);
        const lettersBefore = (await row()).letters.length;
        let refused: string | null = null;
        try {
          await site();
        } catch (error) {
          if (!(error instanceof ConvexError)) throw error;
          refused = String(error.data);
        }
        await steps.pass(0);
        const after = await row();
        const wants = settled(() => {
          spec();
          model.runTo(Date.now(), what.startsWith("wait ") ? Date.now() : undefined);
        });
        if ("silent" in wants) {
          silent.set(wants.silent, (silent.get(wants.silent) ?? 0) + 1);
          story.push(`(${wants.silent}; the site: ${JSON.stringify(siteSays(after).clock)})`);
          adopt(after);
          return after.letters.slice(lettersBefore);
        }
        // Whether a clock run out on a manager's first auto-pick counts is one the spec leaves open.
        for (const name of order) {
          const held = model.m.control.get(name)!;
          if (held.hasManager && held.auto === "byMissedPicks") model.m.control.set(name, { ...held, missedPicks: autoOf(after, name).missed });
        }
        model.m.picks.forEach((pick, index) => {
          if (after.picks[index]?.timeout !== undefined && pick.by === "auto") pick.countedAsMissed = true;
        });
        const [says, should] = [siteSays(after), specSays()];
        if (JSON.stringify(says) !== JSON.stringify(should) || (refused !== null) !== expectsRefusal) {
          diffs.push({ size: story.length, kind: what.split(" ")[0], refused, site: says, spec: should, story: [...story] });
          adopt(after);
        }
        return after.letters.slice(lettersBefore);
      };

      for (let turn = 0; turn < 60 && !model.m.ended; turn++) {
        const { m } = model;
        const now = Date.now();
        const up = model.up();
        const taken = new Set((await row()).picks.map(({ playerCode }) => playerCode));
        const next = shuffled(draw, codes.filter((code) => !taken.has(code)))[0];
        const upName = up?.team;
        const upHeld = up === null ? null : model.upControl();
        const running = m.paused === null && up !== null && now >= m.clock.startsAt;
        const kind = draw.oneOf(["wait", "wait", "waitOut", "pick", "pick", "pick", "undoOwn", "pickFor", "undo", "pause", "pause", "resume", "resume", "pickTime", "auto", "back", "goes", "comes", "down", "stale", "wrong"]);
        if (kind === "wait" && m.paused === null) {
          const due = model.due().at;
          const ms = draw.oneOf([1, 1000, 5000, 9999, 10_000, 12_000, due - now - 1, due - now, due - now + 1, m.clock.startsAt - now]);
          if (ms > 0) await step(`wait ${ms / 1000}`, () => steps.pass(ms), () => {});
        } else if (kind === "wait") await step("wait 45", () => steps.pass(45_000), () => {});
        else if (kind === "waitOut" && m.paused === null) await step("waitOut", () => steps.pass(model.due().at - now), () => {});
        else if (kind === "pick" && running && upHeld!.hasManager && upHeld!.auto === "off") {
          await step(`pick ${upName}`, () => steps.pick(emails.get(upName!)!, next, up!.turn), () => {
            expect(ref.pickCounts({ by: "manager", managersTeam: upName!, madeForTurn: up!.turn, turnNow: up!.turn, teamUp: upName!, paused: false, clockStarted: true, onAutoPick: false })).toBe("yes");
            model.place("manager", now);
          });
        } else if ((kind === "stale" || kind === "wrong") && up !== null && m.picks.length > 0) {
          const name = kind === "stale" ? m.picks[draw.between(0, m.picks.length - 1)].team : draw.oneOf(order);
          const at = kind === "stale" ? m.picks.find(({ team }) => team === name)!.turn : up.turn;
          if (!m.control.get(name)!.hasManager || (kind === "wrong" && name === upName)) continue;
          expect(ref.pickCounts({ by: "manager", managersTeam: name, madeForTurn: at, turnNow: up.turn, teamUp: up.team, paused: false, clockStarted: true, onAutoPick: false })).not.toBe("yes");
          await step(`${kind} pick by ${name} for ${at}`, () => steps.pick(emails.get(name)!, next, at), () => {}, true);
        } else if (kind === "undoOwn" && m.picks.length > 0 && m.control.get(m.picks.at(-1)!.team)!.hasManager) {
          const last = m.picks.at(-1)!;
          const can = settled(() => ref.managerCanUndo(last, last.team, now, m.paused !== null));
          const undo = async () => (await as(emails.get(last.team)!)).mutation(api.draft.pickWindow.undoMyPick, { leagueId });
          await step(`undoOwn ${last.team}`, undo, () => {
            if ("silent" in can) throw new Error(can.silent);
            if (can.out) ref.clockAfterManagersUndo();
          }, "out" in can && !can.out);
        } else if (kind === "pickFor" && up !== null && (running || m.paused !== null)) {
          if (m.paused !== null && m.paused.state.during === "undoWindow") continue;
          await step(`pickFor ${upName}`, () => steps.pickFor(idOf.get(upName!)!, next, up.turn), () => {
            const wasPaused = m.paused !== null;
            model.place("commissioner", now);
            // "The next clock starts on resume" (S04.44), after the usual 10 seconds "as after every other pick".
            if (wasPaused) m.paused = { state: { during: "undoWindow", msLeft: ref.nextClockStarts(now) - now }, pickMs: m.pickMs };
          });
        } else if (kind === "undo" && ref.commissionerCanUndo(m.picks.length, m.ended)) {
          const last = m.picks.at(-1)!;
          const wasPaused = m.paused !== null;
          const letters = await step(`undo ${last.team}'s ${last.by}`, () => steps.commissionerUndo(last.turn), () => {
            const held = m.control.get(last.team)!;
            m.picks.pop();
            const clock = ref.clockAfterCommissionersUndo(now, m.pickMs, wasPaused);
            m.clock = clock === null ? { startsAt: now, endsAt: now + m.pickMs } : { startsAt: clock.clockStartsAt, endsAt: clock.clockEndsAt };
            m.putBack = true;
            m.atOnceFrom = 0;
            if (wasPaused) m.paused = { state: { during: "waitingForResume" }, pickMs: m.pickMs };
            if (!held.hasManager) return;
            const after = ref.controlAfterUndo(held, last);
            // His first auto-pick undone, his next is his first again (#1463).
            m.control.set(last.team, last.by === "auto" && last.countedAsMissed && !last.thatPutHimOnAuto && after.auto === "byMissedPicks" ? { ...after, autoPicksSinceOn: Math.max(0, after.autoPicksSinceOn - 1) } : after);
          });
          const held = m.control.get(last.team)!;
          if (wasPaused && held.hasManager && held.auto === "off") {
            expect(ref.upNextLetter("commissionersUndo", true)).toEqual({ sent: true, withDeadline: false });
            if (letters.length !== 1 || !letters[0].body.includes("paused")) diffs.push({ size: story.length, kind: "undoLetter", letters, story: [...story] });
          }
        } else if (kind === "pause" && m.paused === null) {
          await step("pause", () => steps.pause(), () => {
            m.paused = { state: ref.pause(now, m.clock.startsAt, m.clock.endsAt, m.picks.at(-1)?.by === "manager"), pickMs: m.pickMs };
          });
        } else if (kind === "resume" && m.paused !== null) {
          const { state, pickMs } = m.paused;
          const letters = await step(`resume after ${state.during}`, () => steps.resume(), () => {
            m.paused = null;
            if (model.up() === null) {
              // The draft's end: the frozen seconds run on (#1091).
              if (state.during === "undoWindow") m.picks.at(-1)!.madeAt = now + state.msLeft - ref.UNDO_WINDOW_MS;
              else ref.silent("what is left of the 10 seconds after an auto-pick or a commissioner's pick when a pause falls in them");
              return;
            }
            const { clockStartsAt, clockEndsAt } = ref.resume(state, now, m.pickMs, pickMs !== m.pickMs);
            m.clock = { startsAt: clockStartsAt, endsAt: clockEndsAt };
          });
          if (state.during === "clock" && letters.some(({ body }) => body.includes(`pick ${up?.turn}.`))) diffs.push({ size: story.length, kind: "resumeLetter", letters, story: [...story] });
        } else if (kind === "pickTime" && rounds >= 11) {
          const seconds = draw.oneOf([15, 20, 30, 60]);
          const can = ref.pickTimeCanChange("draftRoom", m.paused === null ? "running" : "paused");
          await step(`pickTime ${seconds}`, async () => (await as(COMMISSIONER)).mutation(api.draft.draftCommissioner.setPickTime, { leagueId, pickSeconds: seconds }), () => {
            if (!can) return;
            m.pickMs = seconds * SECOND_MS;
          }, !can);
          // The time left shows on the old clock until the resume, which is when the new time applies.
          if (can) adopt(await row());
        } else if (kind === "auto") {
          const name = draw.oneOf(order);
          const held = m.control.get(name)!;
          if (!held.hasManager || held.auto !== "off") continue;
          await step(`auto ${name}`, async () => (await as(emails.get(name)!)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId }), () => {
            m.control.set(name, ref.turnAutoPickOn(held));
            if (upName === name && (m.paused !== null || now >= m.clock.startsAt)) m.atOnceFrom = ref.pickNowAfter("turnedAutoOn", now, { paused: m.paused !== null, putBackByUndo: m.putBack });
          });
        } else if (kind === "back") {
          const name = draw.oneOf(order);
          const held = m.control.get(name)!;
          if (!held.hasManager || held.auto === "off") continue;
          await step(`back ${name}`, async () => (await as(emails.get(name)!)).mutation(api.draft.autoPickSwitch.takeControlBack, { leagueId }), () => m.control.set(name, ref.takeControlBack(held)));
        } else if (kind === "goes" && chance(draw, 0.5)) {
          const name = draw.oneOf(order);
          const held = m.control.get(name)!;
          if (!held.hasManager) continue;
          await step(`goes ${name}`, () => goes(name), () => {
            m.control.set(name, { ...held, hasManager: false });
            if (upName === name && (m.paused !== null || now >= m.clock.startsAt)) m.atOnceFrom = ref.pickNowAfter("managerGone", now, { paused: m.paused !== null, putBackByUndo: m.putBack });
          });
        } else if (kind === "comes") {
          const name = order.find((each) => !m.control.get(each)!.hasManager);
          if (name === undefined) continue;
          const email = `new${turn}@example.com`;
          emails.set(name, email);
          await step(`comes ${name}`, () => addManager(t, leagueId, email, idOf.get(name)), () => m.control.set(name, ref.whenManagerTakesTeam()));
        } else if (kind === "down" && m.paused === null) {
          // Every job still waiting runs `ms` late (test.harness.ts `siteDown`).
          const ms = draw.oneOf([20_000, 59_999, 60_000, 60_001, 20 * 60_000]);
          const site = (await row()).draft.clock!;
          const waiting = site.upNext && now < site.startsAt ? site.startsAt : model.due().at;
          await step(`down ${ms / 1000}, ${upName ?? "the end"}'s ${upHeld === null ? "" : upHeld.hasManager ? "manager there" : "nobody"}`, async () => {
            siteDown(ms);
            await steps.pass(waiting - now);
          }, () => model.runTo(waiting + ms, waiting + ms));
        }
      }
    }
    const kinds = new Map<string, Diff[]>();
    for (const diff of diffs) kinds.set(String(diff.kind), [...(kinds.get(String(diff.kind)) ?? []), diff]);
    console.log(`drafts run: ${drafts}, ${events} steps ${JSON.stringify([...done])}; ${diffs.length} differ ${JSON.stringify([...kinds].map(([kind, all]) => [kind, all.length]))}; silent ${JSON.stringify([...silent], null, 1)}\n${[...kinds.values()].map((all) => JSON.stringify(shown(all).slice(0, 2), null, 1)).join("\n")}`);
  });
});

// --- Whole drafts picked by auto-pick, traded picks, and when scoring starts, on the server --------

describe("on the server", () => {
  test("S04.8 S04.19 S04.25 S04.35 every pick of whole drafts auto-pick makes", { timeout: 50_000 }, async () => {
    const draw = seededRandom(SEED + 5);
    const diffs: Diff[] = [];
    let picks = 0;
    let silent = 0;
    for (let index = 0; index < 25; index++) {
      const { t, leagueId, teams } = await freshLeague({ managers: MANAGERS.slice(0, draw.between(2, 3)), maxTeams: 4 });
      const rounds = draw.between(3, 6);
      const minimums = Object.fromEntries(AREAS.map((area) => [area, 0])) as Record<Area, number>;
      for (const area of ["goalkeeper", "defence", "attack"] as const) minimums[area] = 1;
      // Three clubs stand in for twenty, so the maximum leaves room at each.
      const clubMaximum = draw.oneOf([null, 3, 4]);
      const clubs = [ARSENAL, CHELSEA, COVENTRY];
      // As few keepers and forwards as one each, so greying out has work to do.
      const keepers = teams.length + draw.between(0, 2);
      const forwards = teams.length + draw.between(0, 2);
      const men = Array.from({ length: teams.length * rounds + draw.between(6, 14) }, (_, each) => ({
        code: 101 + each,
        name: `${draw.oneOf(["Ødegaard", "Odegaard", "de Ligt", "Van Dijk", "Saka", "Palmer"])} ${String.fromCharCode(65 + (each * 7) % 26)}${each}`,
        club: clubs[each % clubs.length].code,
        positions: each < keepers ? (["GK"] as ref.Position[]) : each < keepers + forwards ? (["ST"] as ref.Position[]) : draw.oneOf(KINDS.filter((kind) => kind[0] !== "GK" && kind[0] !== "SS")),
      }));
      const codes = men.map(({ code }) => code);
      const some = (share: number) => shuffled(draw, codes).filter(() => chance(draw, share));
      const ranked = some(draw.oneOf([0, 0.4]));
      const points = new Map(some(draw.oneOf([0, 0.6])).map((code) => [code, draw.oneOf([0, 12, 12, 80, 150])]));
      const lists = teams.map(() => {
        const doNotDraft = some(draw.oneOf([0, 0.3]));
        return { doNotDraft, queue: some(draw.oneOf([0, 0.3])).filter((code) => !doNotDraft.includes(code)) };
      });
      const commissioner = await actingAs(t, COMMISSIONER);
      for (const teamId of teams) await commissioner.mutation(api.leagues.teams.removeManager, { leagueId, teamId });
      await t.run(async (ctx) => {
        await insertClubs(ctx, clubs);
        await insertPlayers(ctx, men.map(({ code, name, club, positions }) => ({ code, name, fullName: name, clubCode: club, positions: positions.map(sitePosition) })));
        await ctx.db.insert("draftRanking", { players: ranked.map((code, rank) => ({ code, rank: rank * 2 + 1 })), uploadedAt: Date.now() });
        for (const [code, sum] of points) await insertSeasonPoints(ctx, 2025, code, Object.fromEntries(men.find((man) => man.code === code)!.positions.map((position) => [sitePosition(position), sum])));
        for (const [each, teamId] of teams.entries()) {
          for (const row of await ctx.db.query("draftLists").collect()) if (row.teamId === teamId) await ctx.db.delete("draftLists", row._id);
          await ctx.db.insert("draftLists", { leagueId, teamId, ...lists[each] });
        }
      });
      await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum: rounds }, minimumByArea: minimums, maxPerClub: clubMaximum } }));
      const steps = draftSteps(() => ({ t, leagueId }));
      await steps.start();
      await steps.pass(0);
      for (let made = 1; made < teams.length * rounds; made++) await steps.pass(ref.UNDO_WINDOW_MS);
      const made = await t.run((ctx) => ctx.db.query("draftPicks").withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId)).collect());
      expect(made).toHaveLength(teams.length * rounds);
      const squads: number[][] = teams.map(() => []);
      const manOf = new Map(men.map((man) => [man.code, man]));
      const asMan = (code: number): Man => ({ id: String(code), club: manOf.get(code)!.club, positions: manOf.get(code)!.positions });
      for (const pick of made) {
        const team = teams.indexOf(pick.teamId);
        const taken = new Set(squads.flat());
        const undrafted = codes.filter((code) => !taken.has(code)).map((code) => ({ ...byRef(asMan(code)), name: manOf.get(code)!.name }));
        const state = (of: number): ref.TeamState => ({ team: String(of), squad: squads[of].map((code) => drafted(asMan(code))), picksLeft: rounds - squads[of].length });
        const wants = settled(() =>
          Number(ref.autoPickChoice(state(team), teams.flatMap((_, other) => (other === team ? [] : [state(other)])), undrafted, { minimums, clubMaximum }, {
            queue: lists[team].queue.map(String),
            doNotDraft: lists[team].doNotDraft.map(String),
            ranking: Object.fromEntries(ranked.map((code, rank) => [String(code), rank * 2 + 1])),
            lastSeasonPoints: Object.fromEntries([...points].map(([code, sum]) => [String(code), sum])),
          }).id),
        );
        picks++;
        if ("silent" in wants) silent++;
        else if (wants.out !== pick.playerCode) diffs.push({ size: men.length, pick: pick.pick, site: manOf.get(pick.playerCode), spec: manOf.get(wants.out), lists: lists[team], ranked, points: [...points], squads: squads.map((squad) => squad.map((code) => manWords(asMan(code)))), clubMaximum });
        squads[team].push(pick.playerCode);
      }
    }
    console.log(`auto-picked drafts: ${picks} picks, ${silent} silent, ${diffs.length} differ\n${JSON.stringify(shown(diffs).slice(0, 2), null, 1)}`);
    expect(diffs).toHaveLength(0);
  });

  test("S04.2 S04.3 S04.11 picks traded through offers, then the squad size cut before the start", { timeout: 50_000 }, async () => {
    const draw = seededRandom(SEED + 6);
    let undone = 0;
    let silent = 0;
    for (let index = 0; index < 25; index++) {
      const { t, leagueId, teams } = await freshLeague({ managers: MANAGERS.slice(0, 3), maxTeams: 5 });
      const before = draw.between(2, 5);
      const after = draw.between(1, before);
      const sized = (maximum: number) =>
        changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum }, minimumByArea: null, maxPerClub: null }, trades: { review: "none", deadline: null } }));
      await t.run(async (ctx) => {
        await insertClubs(ctx, [ARSENAL]);
        await insertPlayers(ctx, Array.from({ length: 20 }, (_, each) => midfielder(101 + each)));
      });
      await sized(before);
      const names = ["A", "B", "C"];
      const trades = drawTrades(draw, names, before, draw.between(1, 4));
      const idOf = (name: string) => teams[names.indexOf(name)];
      const site = ({ team, round }: ref.PickRef) => ({ round, teamId: idOf(team) });
      for (const { a, b, aGives, bGives } of trades) {
        const { offerId } = await (await actingAs(t, MANAGERS[names.indexOf(a)])).mutation(api.trades.tradeOffers.offer, { leagueId, toTeamId: idOf(b), gives: [], gets: [], picks: { gives: site(aGives), gets: site(bGives) }, note: null });
        await (await actingAs(t, MANAGERS[names.indexOf(b)])).mutation(api.trades.tradeOffers.accept, { leagueId, offerId });
      }
      await sized(after);
      const order = shuffled(draw, names);
      await (await actingAs(t, COMMISSIONER)).mutation(api.draft.draftOrder.setTeamOrder, { leagueId, teamIds: order.map(idOf) });
      await draftSteps(() => ({ t, leagueId })).start();
      const draft = (await t.run((ctx) => ctx.db.query("drafts").unique()))!;
      expect(draft.started!.teamIds).toEqual(order.map(idOf));
      const wants = settled(() => {
        const { stand, undone: gone } = ref.tradesThatStand(trades, after);
        undone += gone.length;
        return ref.allTurns(order, after, stand);
      });
      if ("silent" in wants) {
        silent++;
        continue;
      }
      const turns = Array.from({ length: names.length * after }, (_, made) => pickOnTheClock(draft.started!.teamIds, after, made, draft.tradedPicks ?? [])!);
      expect(turns.map(({ pick, round, team }) => ({ pick, round, team }))).toEqual(wants.out.map(({ turn, round, team }) => ({ pick: turn, round, team: idOf(team) })));
    }
    console.log(`traded picks: 25 leagues, ${undone} trades undone by a cut, ${silent} silent`);
  });

  test("S04.12 the gameweek scoring starts in as a draft ends, and setting it by hand", { timeout: 50_000 }, async () => {
    const draw = seededRandom(SEED + 7);
    let compared = 0;
    const silent = new Map<string, number>();
    const { t, leagueId } = await freshLeague({ managers: MANAGERS.slice(0, 2), maxTeams: 4 });
    await holdGameweeks(t, { next: 20 });
    const commissioner = await actingAs(t, COMMISSIONER);
    for (let index = 0; index < 400; index++) {
      const unused = Array.from({ length: 38 }, (_, each) => each + 1).filter(() => chance(draw, draw.oneOf([0, 0.3])));
      const setTo = chance(draw, 0.3) ? null : draw.oneOf(Array.from({ length: 24 }, (_, each) => each + 10).filter((gameweek) => !unused.includes(gameweek)));
      const to = draw.between(12, 28);
      const seen = await t.run(async (ctx) => {
        await ctx.db.patch("leagues", leagueId, { unusedGameweeks: unused, scoringStart: setTo ?? undefined });
        const deadlineIn = await leagueDeadlineOf(ctx, leagueId);
        const gameweeks = Array.from({ length: 38 }, (_, each): ref.Gameweek => ({ gw: each + 1, deadline: deadlineIn(each + 1)!, ticked: !unused.includes(each + 1) }));
        // Often the very moment of a deadline, or one either side of it.
        const now = gameweeks[draw.between(9, 37)].deadline + draw.oneOf([-1, 0, 1, 86_400_000]);
        await startAfterDraft(ctx, (await ctx.db.get("leagues", leagueId))!, now);
        const start = (await ctx.db.get("leagues", leagueId))!.scoringStart ?? null;
        await ctx.db.patch("leagues", leagueId, { scoringStart: setTo ?? undefined });
        return { gameweeks, now, start };
      });
      const wants = settled(() => ref.scoringStartWhenDraftEnds(seen.gameweeks, setTo, seen.now).gw);
      if ("silent" in wants) silent.set(wants.silent, (silent.get(wants.silent) ?? 0) + 1);
      else expect({ index, start: seen.start }).toEqual({ index, start: wants.out });
      const { seasonBegun } = await commissioner.query(api.gameweeks.scoringStart.ofLeague, { leagueId });
      const may = ref.scoringStartCanBeSet(seen.gameweeks, setTo, to, Date.now(), { alreadyScoredAGameweek: seasonBegun, draftRunning: false });
      const did = await commissioner.mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId, gameweek: to }).then(
        () => true,
        (error: unknown) => {
          if (error instanceof ConvexError) return false;
          throw error;
        },
      );
      expect({ index, setTo, to, did }).toEqual({ index, setTo, to, did: may });
      compared++;
    }
    console.log(`scoring start: ${compared} cases; silent ${JSON.stringify([...silent])}`);
  });

  test("S04.13 S04.18 whether a draft starts, by hand and at its date", { timeout: 50_000 }, async () => {
    silenceConsoleWarn();
    let compared = 0;
    for (const count of [1, 2, 3])
      for (const maximum of [null, 11])
        for (const held of [0, 1])
          for (const byDate of [false, true]) {
            const { t, leagueId, teams } = await freshLeague({ managers: MANAGERS.slice(0, 2), maxTeams: 4 });
            const steps = draftSteps(() => ({ t, leagueId }));
            const runs = await steps.as(COMMISSIONER);
            await t.run(async (ctx) => {
              await insertClubs(ctx, [ARSENAL]);
              await insertPlayers(ctx, Array.from({ length: 40 }, (_, each) => midfielder(101 + each)));
            });
            const sized = (most: number | null) => changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: most === null ? null : { minimum: 1, maximum: most }, minimumByArea: null, maxPerClub: null } }));
            await sized(11);
            if (byDate) {
              await expect(runs.mutation(api.draft.draftStart.setStart, { leagueId, startsAt: Date.now() })).rejects.toThrow();
              expect(ref.startDateCanBeSet(Date.now(), Date.now(), 2)).toBe(false);
              await runs.mutation(api.draft.draftStart.setStart, { leagueId, startsAt: Date.now() + 3_600_000 });
            }
            await sized(maximum);
            if (count === 1) await t.run((ctx) => ctx.db.delete("teams", teams[1]));
            if (count === 3) await addManager(t, leagueId, "third@example.com");
            if (held === 1) await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerCode: 101 }));
            const check = { teams: count, squadMaximum: maximum, playersInSquads: held };
            const starts = ref.whyItCantStart(check).length === 0;
            if (byDate) await steps.pass(3_600_000);
            else await runs.mutation(api.draft.draftStart.start, { leagueId }).catch((error: unknown) => {
              if (!(error instanceof ConvexError)) throw error;
            });
            const draft = await t.run((ctx) => ctx.db.query("drafts").unique());
            expect({ ...check, byDate, started: draft?.started !== undefined }).toEqual({ ...check, byDate, started: starts });
            const wants = settled(() => ref.whenStartDateComes(check).dateCleared);
            if (byDate && !starts && "out" in wants) expect(draft?.startsAt === undefined).toBe(wants.out);
            compared++;
          }
    console.log(`starting: ${compared} cases`);
  });

  // S04.22: "a team with no manager whose clock ran out in the outage is auto-picked for at once when the site comes back".
  test("DIFFERENCE S04.22 a team the commissioner picks for, its clock run out while the site was down, is picked for as it comes back", async () => {
    silenceConsoleWarn();
    const { t, leagueId, teams } = await freshLeague({ managers: MANAGERS.slice(0, 2), maxTeams: 4 });
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayers(ctx, Array.from({ length: 40 }, (_, each) => midfielder(101 + each)));
    });
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 11, maximum: 11 }, minimumByArea: null, maxPerClub: null }, draft: { pickSeconds: 60, timeoutsBeforeAutoPick: 2, undrafted: "freeAgents" } }));
    const steps = draftSteps(() => ({ t, leagueId }));
    const runs = await steps.as(COMMISSIONER);
    await runs.mutation(api.leagues.teams.removeManager, { leagueId, teamId: teams[0] });
    await runs.mutation(api.draft.draftCommissioner.markForCommissioner, { leagueId, teamId: teams[0], marked: true });
    await steps.start();
    const started = Date.now();
    siteDown(20 * 60_000);
    await steps.pass(60_000);
    const back = Date.now();
    const check = ref.checkClock({ ...ref.newManager, hasManager: false, commissionerPicksForIt: true }, started + 60_000, back, 60_000);
    const [picks, draft] = await t.run(async (ctx) => [await ctx.db.query("draftPicks").collect(), await ctx.db.query("drafts").unique()] as const);
    console.log(`site back ${(back - started) / 1000}s after the start; the spec: ${check.does}; the site: ${picks.length} picks, pick ${draft?.clock?.pick}'s clock running ${(draft!.clock!.startsAt - started) / 1000}s to ${(draft!.clock!.endsAt - started) / 1000}s, afterBreak ${draft?.clock?.afterBreak}`);
    expect(check.does).toBe("autoPick");
    expect(picks).toHaveLength(1);
  });

  // S06.9: "any forward (ST) or attacking midfielder ... can play there ... Nobody marks him by hand. He sits in
  // both attacking midfield and attack".
  test("DIFFERENCE S06.9 S04.19 a striker fills a squad's place in attacking midfield", async () => {
    const [STRIKER, SECOND_STRIKER] = [301, 302];
    const { t, leagueId } = await freshLeague({ managers: MANAGERS.slice(0, 2), maxTeams: 4 });
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      const others = Array.from({ length: 6 }, (_, each) => ({ ...midfielder(201 + each), positions: ["CAM" as const] }));
      await insertPlayers(ctx, [midfielder(101), midfielder(102), ...others, ...[STRIKER, SECOND_STRIKER].map((code) => ({ ...midfielder(code), positions: ["ST" as const] }))]);
    });
    const minimumByArea = { ...(Object.fromEntries(AREAS.map((area) => [area, 0])) as Record<Area, number>), attackingMidfield: 1 };
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum: 2 }, minimumByArea, maxPerClub: null } }));
    const steps = draftSteps(() => ({ t, leagueId }));
    await steps.start();
    await steps.pickAndWait(MANAGERS[0], 101);
    await steps.pickAndWait(MANAGERS[1], 102);
    const refused = await steps.pickAndWait(MANAGERS[1], STRIKER).then(
      () => null,
      (error: unknown) => (error instanceof ConvexError ? String(error.data) : Promise.reject(error)),
    );
    const men = [STRIKER, SECOND_STRIKER].map((code): Man => ({ id: String(code), club: ARSENAL.code, positions: ["ST"] }));
    const wants = ref.whyCantPick(byRef(men[0]), { team: "Bob", squad: [drafted({ id: "102", club: ARSENAL.code, positions: ["CM"] })], picksLeft: 1 }, [], men.map(byRef), { minimums: minimumByArea, clubMaximum: null });
    console.log(`a striker as the last pick, 1 still needed in attacking midfield: the spec ${wants ?? "allows him"}; the site: ${refused ?? "allows him"}`);
    expect(wants).toBeNull();
    expect(refused).toBeNull();
  });
});
