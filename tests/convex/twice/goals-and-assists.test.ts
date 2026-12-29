// Goals, assists, dubious goals, clean sheets, locks and the football table, worked out twice: by the
// site, and by a version written afresh from the spec by someone who never saw the code
// (draft-goals-and-assists.ts). Seeded, so every run gives the same cases.
// The tests under "DIFFERENCE" are the smallest cases left standing, and fail on purpose.

import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { AssistMatchRead } from "../../../convex/football/feed/sportmonksAssistReader";
import { blankGoalAssists, type RuledAssist } from "../../../convex/football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../../../convex/football/feed/sportmonksAssistRule";
import { menToPick } from "../../../convex/football/feed/sportmonksDubiousGoals";
import { SM_EVENT_TYPE, VAR_PENALTY_GIVEN } from "../../../convex/football/feed/sportmonksIds";
import type { SportmonksEvent, SportmonksMan } from "../../../convex/football/feed/sportmonksMatch";
import { sportmonksPlayerStats } from "../../../convex/football/feed/sportmonksPlayerStats";
import type { RawEvent, RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { goalsWithMoves, winningScorer, type GoalAnswer } from "../../../convex/football/feed/sportmonksWinningGoal";
import { COMPETITION_TABLE_LINES } from "../../../convex/football/competitionTable/tableLines";
import { standingsOf } from "../../../convex/football/competitionTable/standings";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { lockAtNow } from "../../../convex/stats/matchStats";
import { asAdmin } from "../../support/convex/feeds.harness";
import { HULL_SCORER, LEAGUE_KICKOFF } from "../../support/convex/gameweekScores.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../support/convex/sportmonks.harness";
import { AWAY, GOAL_ID, HOME } from "../../support/convex/sportmonksAssists.harness";
import { lateRunReads, readLeague, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { BELLOUMI, DEWSBURY_HALL, TZOLAKIS } from "../../support/convex/teamPoints.harness";
import { freshConvex, silenceConsoleError } from "../../support/convex/test.harness";
import { SM } from "../../support/recorded/sportmonks.payloads";
import { seededRandom } from "../../support/seededDraw";
import * as ref from "/private/tmp/claude-501/s/430005243856/scratchpad/r4/ref/draft-goals-and-assists.ts";

const SEED = 20261229;
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
type Draw = ReturnType<typeof seededRandom>;
const chance = (draw: Draw, share: number) => draw.next() < share;
const print = (what: string, value: unknown) => console.log(`${what}: ${typeof value === "string" ? value : JSON.stringify(value, null, 1)}`);
/** The reference's answer, or undefined where the spec is silent. */
function spoken<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("silent")) return undefined;
    throw error;
  }
}

// --- The assist rules -----------------------------------------------------------------------------

const TEAMS: [string, string] = ["Arsenal", "Everton"];
const NAMES = new Map([
  [10, "Bukayo Saka"], [11, "Kai Havertz"], [12, "Declan Rice"], [13, "Martin Ødegaard"], [14, "Gabriel Martinelli"],
  [20, "Jordan Pickford"], [21, "Thierno Barry"], [22, "James Garner"], [23, "Jarrad Branthwaite"],
]);
const MATES = [11, 12, 13, 14];
const SCORER = 10;
const THEIRS = [21, 22, 23];
const says = (id: number) => NAMES.get(id)!.replace("Ø", "O");

/** What happens before the goal, oldest first. A "stop" is play stopped and started again, or the
 *  other side having the ball long enough to shoot. */
type Stop = "corner" | "freeKick" | "ourFoul" | "offside" | "theirShot" | "ourGoal";
type Step =
  | { what: "shot"; by: number; how: "saved" | "blocked" | "woodwork"; from: number | null }
  | { what: "stop"; how: Stop }
  | { what: "mistake" }
  | { what: "wonBall" };
type OpenGoal = { kind: "openPlay" | "ownGoal"; steps: Step[]; passer: number | null; deflected: boolean; loose: boolean };

const shotText = (loose: boolean, { by, how, from }: Extract<Step, { what: "shot" }>) => {
  if (loose) {
    const told = { saved: "is saved", blocked: "is blocked", woodwork: "hits the post" }[how];
    return `Attempt ${how === "woodwork" ? "off target" : how}. ${says(by)}'s right-footed shot from the center of the box ${told}.${from === null ? "" : ` The shot was assisted by ${says(from)} with a pass.`}`;
  }
  const assisted = from === null ? "" : ` Assisted by ${says(from)} with a cross.`;
  return how === "woodwork" ? `${says(by)} (Arsenal) hits the left post with a right footed shot from the centre of the box.${assisted}` : `Attempt ${how}. ${says(by)} (Arsenal) right footed shot from the centre of the box is ${how}.${assisted}`;
};
/** Each stoppage in Opta's own words, as the recorded matches have them. */
const STOP_LINES: Record<Stop, string[]> = {
  corner: ["Corner, Arsenal. Conceded by Jarrad Branthwaite."],
  freeKick: ["Foul by James Garner (Everton).", "Gabriel Martinelli (Arsenal) wins a free kick on the left wing."],
  ourFoul: ["Foul by Gabriel Martinelli (Arsenal).", "James Garner (Everton) wins a free kick in the defensive half."],
  offside: ["Offside, Arsenal. Gabriel Martinelli is caught offside."],
  theirShot: ["Attempt missed. Thierno Barry (Everton) right footed shot from outside the box is too high."],
  ourGoal: ["Goal! Arsenal 1, Everton 0. Gabriel Martinelli (Arsenal) header from very close range. Assisted by Declan Rice with a cross."],
};

type Said = { minute: number; text: string; goal?: boolean };
function readOf(said: Said[], events: Partial<SportmonksEvent>[]): AssistMatchRead {
  return {
    events: events.map((event, index) => ({ id: GOAL_ID + index, typeId: SM_EVENT_TYPE.goal, minute: 0, extraMinute: null, teamId: HOME, playerId: null, relatedPlayerId: null, result: "1-0", info: null, addition: null, ...event })),
    comments: said.map(({ minute, text, goal }, order) => ({ id: 1000 + order, comment: text, minute, extraMinute: null, isGoal: goal === true, order })),
    men: [...NAMES.keys()].map((playerId): SportmonksMan => ({ playerId, teamId: playerId < 20 ? HOME : AWAY, started: true, formationField: null, formationPosition: null, stats: [] })),
    nameById: NAMES,
    teamNameById: new Map([[HOME, TEAMS[0]], [AWAY, TEAMS[1]]]),
  };
}

/** The commentary of a goal on 61': its steps from 60' on, all but the last `late` of them on 60'. */
function openRead({ kind, steps, passer, deflected, loose }: OpenGoal, late: number, before: Said[] = []): AssistMatchRead {
  const said: Said[] = [...before];
  steps.forEach((step, index) => {
    const minute = index >= steps.length - late ? 61 : 60;
    if (step.what === "shot") said.push({ minute, text: shotText(loose, step) });
    else if (step.what === "mistake") said.push({ minute, text: "Jarrad Branthwaite (Everton) loses possession." });
    else if (step.what === "wonBall") said.push({ minute, text: "Bukayo Saka (Arsenal) wins the ball in the attacking half." });
    else for (const text of STOP_LINES[step.how]) said.push({ minute, text, goal: step.how === "ourGoal" });
  });
  const assisted = passer === null ? "" : ` Assisted by ${says(passer)} with a through ball.`;
  if (kind === "ownGoal") said.push({ minute: 61, text: "Own Goal by Jarrad Branthwaite, Everton. Arsenal 1, Everton 0.", goal: true });
  else if (loose) said.push({ minute: 61, text: `Goal! Bukayo Saka scores for Arsenal with a right-footed shot.${passer === null ? "" : ` ${says(passer)} provided the assist.`}`, goal: true });
  else said.push({ minute: 61, text: `Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) right footed shot from the centre of the box${deflected ? ", deflected" : ""} to the bottom right corner.${assisted}`, goal: true });
  const goal = kind === "ownGoal" ? { typeId: SM_EVENT_TYPE.ownGoal, minute: 61, playerId: 23, teamId: AWAY } : { minute: 61, playerId: SCORER };
  const earlier = steps.flatMap((step, index) => (step.what === "stop" && step.how === "ourGoal" ? [{ id: 100 + index, minute: 60, playerId: 14, relatedPlayerId: 12 }] : []));
  return readOf(said, [goal, ...earlier]);
}

/** The reference's build-up: only what came since play last stopped can have led to the goal. */
function openGoalFor({ kind, steps, passer, deflected }: OpenGoal): ref.Goal {
  const since = steps.slice(steps.findLastIndex(({ what }) => what === "stop") + 1);
  const buildUp: ref.Touch[] = since.flatMap((step): ref.Touch[] => {
    if (step.what === "mistake") return [{ by: "opponent", act: "mistake" }];
    if (step.what === "wonBall") return [{ by: "scorer", act: "wonBall" }];
    if (step.what !== "shot") return [];
    const pass: ref.Touch[] = step.from === null ? [] : [{ by: "teammate", player: String(step.from), act: "cross" }];
    if (step.by === SCORER && kind === "openPlay") return [...pass, { by: "scorer", act: "shot", outcome: step.how, from: "openPlay" }];
    return [...pass, { by: "teammate", player: String(step.by), act: "shot", outcome: step.how }];
  });
  if (passer !== null) buildUp.push({ by: "teammate", player: String(passer), act: "pass" });
  if (deflected) buildUp.push({ by: "opponent", act: "smallDeflection" });
  return { scorer: String(kind === "ownGoal" ? 23 : SCORER), officialAssister: null, kind: { type: kind, buildUp } };
}

/** Both answers for a blank goal: who has the assist, and whether it is settled without the admin. */
type Answer = { assister: number | null; settled: boolean };
const siteSays = (read: AssistMatchRead): Answer => {
  const one = blankGoalAssists(read).find(({ eventId }) => eventId === GOAL_ID)!;
  return { assister: one.assisterId, settled: one.settled };
};
const specSays = (goal: ref.Goal): Answer | undefined =>
  spoken(() => {
    const { assister, underReview } = ref.assist(goal, { locked: false });
    return { assister: assister === null ? null : Number(assister), settled: !underReview };
  });
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

function openGoal(draw: Draw): OpenGoal {
  const kind = chance(draw, 0.2) ? "ownGoal" : "openPlay";
  const steps: Step[] = [];
  const wanted = draw.between(0, 4);
  while (steps.length < wanted) {
    const roll = draw.next();
    if (roll < 0.6) {
      const by = kind === "openPlay" && chance(draw, 0.35) ? SCORER : draw.oneOf(MATES);
      const how = by === SCORER ? draw.oneOf(["saved", "blocked"] as const) : draw.oneOf(["saved", "blocked", "woodwork"] as const);
      steps.push({ what: "shot", by, how, from: chance(draw, 0.5) ? draw.oneOf([SCORER, ...MATES].filter((man) => man !== by && (by !== SCORER || man !== SCORER))) : null });
    } else steps.push({ what: "stop", how: draw.oneOf(["corner", "corner", "freeKick", "ourFoul", "offside", "theirShot", "ourGoal"] as const) });
  }
  // A mistake or a ball won starts a move; it never comes between a shot and its rebound.
  if (kind === "openPlay" && chance(draw, 0.15)) steps.splice(steps.findLastIndex(({ what }) => what === "stop") + 1, steps.length, { what: draw.oneOf(["mistake", "wonBall"] as const) });
  const passer = kind === "openPlay" && chance(draw, 0.25) ? draw.oneOf(MATES) : null;
  return { kind, steps, passer, deflected: passer !== null && chance(draw, 0.3), loose: kind === "openPlay" && chance(draw, 0.3) };
}

/** The case with every step it doesn't need taken out. */
function shrunk(goal: OpenGoal, late: number): OpenGoal {
  const differs = (one: OpenGoal) => {
    // A mistake straight after a shot could be the keeper spilling it: not a case made here.
    if (one.steps.some((step, at) => (step.what === "mistake" || step.what === "wonBall") && one.steps[at - 1]?.what === "shot")) return false;
    const spec = specSays(openGoalFor(one));
    return spec !== undefined && !same(siteSays(openRead(one, Math.min(late, one.steps.length))), spec);
  };
  for (let index = 0; index < goal.steps.length; index++) {
    const fewer = { ...goal, steps: goal.steps.filter((_, at) => at !== index) };
    if (differs(fewer)) return shrunk(fewer, late);
  }
  const barer = goal.steps.findIndex((step) => step.what === "shot" && step.from !== null);
  if (barer !== -1) {
    const fewer = { ...goal, steps: goal.steps.map((step, at) => (at === barer ? { ...step, from: null } : step)) as Step[] };
    if (differs(fewer)) return shrunk(fewer, late);
  }
  return goal;
}

/** What kind of difference a shrunk case is. */
const kindOf = ({ kind, steps }: OpenGoal) => `${kind}: ${steps.map((step) => (step.what === "shot" ? (step.by === SCORER ? "his own shot" : "a mate's shot") + (step.from === null ? "" : ", set up") : step.what === "stop" ? step.how : step.what)).join(" > ")}`;

const OPEN_GOALS = 20_000;
function openDifferences() {
  const draw = seededRandom(SEED);
  const kinds = new Map<string, { times: number; first: OpenGoal; site: Answer; spec: Answer }>();
  let compared = 0;
  for (let index = 0; index < OPEN_GOALS; index++) {
    const goal = openGoal(draw);
    const late = draw.between(0, goal.steps.length);
    const spec = specSays(openGoalFor(goal));
    if (spec === undefined) continue;
    compared += 1;
    if (same(siteSays(openRead(goal, late)), spec)) continue;
    const small = shrunk(goal, late);
    const key = kindOf(small);
    const held = kinds.get(key);
    if (held !== undefined) held.times += 1;
    else kinds.set(key, { times: 1, first: small, site: siteSays(openRead(small, Math.min(late, small.steps.length))), spec: specSays(openGoalFor(small))! });
  }
  return { kinds, compared };
}

/** The two kinds left standing, each with its own test below: a shot from before play stopped, and a
 *  chance more than one shot back. */
const STOPPED = "play stopped between";
const SHOTS_BACK = "more than one shot back";
const leftStanding = ({ steps }: OpenGoal) => (steps.some(({ what }) => what === "stop") ? STOPPED : steps.filter(({ what }) => what === "shot").length > 1 ? SHOTS_BACK : null);

// Penalties and free kicks scored directly. Each made of what came before the goal, five minutes back.

type SetPiece = { read: AssistMatchRead; goal: ref.Goal; told: string };
const FULL_BACK = "Jarrad Branthwaite (Everton)";
const shotBy = (man: number, how: "saved" | "blocked" = "blocked") => `Attempt ${how}. ${says(man)} (Arsenal) right footed shot from outside the box is ${how}.`;

function penalty(draw: Draw): SetPiece {
  const taker = SCORER;
  const awarded = 70 - draw.between(0, 5);
  const said: Said[] = [];
  const how = draw.oneOf(["fouled", "handballShot", "handballNoShot", "unnamed", "theirsFirst"] as const);
  const won = chance(draw, 0.3) ? taker : draw.oneOf(MATES);
  // Shots of theirs or ours from well before it, which nothing here hangs on.
  if (chance(draw, 0.4)) said.push({ minute: awarded - 3, text: shotBy(draw.oneOf(MATES)) });
  let commentaryNames: Extract<ref.GoalKind, { type: "penalty" }>["commentaryNames"] = null;
  const loose = chance(draw, 0.4);
  if (how === "fouled") {
    const lines = [loose ? `Arsenal is awarded a penalty after ${says(won)} is fouled in the penalty area.` : `Penalty Arsenal. ${says(won)} draws a foul in the penalty area.`, loose ? "Jarrad Branthwaite of Everton concedes a penalty after a foul in the penalty area." : `Penalty conceded by ${FULL_BACK} after a foul in the penalty area.`];
    for (const text of chance(draw, 0.5) ? lines : lines.toReversed()) said.push({ minute: awarded, text });
    commentaryNames = { how: "fouled", player: String(won) };
  } else if (how === "theirsFirst") {
    said.push({ minute: Math.max(65, awarded), text: "Penalty Everton. Thierno Barry draws a foul in the penalty area." });
  } else if (how !== "unnamed") {
    if (how === "handballShot") {
      if (chance(draw, 0.3)) said.push({ minute: awarded, text: shotBy(draw.oneOf(MATES)) });
      said.push({ minute: awarded, text: loose ? `${says(won)}'s right-footed shot from outside the box is blocked.` : shotBy(won) });
      commentaryNames = { how: "hisShotHitTheHand", player: String(won) };
    }
    said.push({ minute: awarded, text: loose ? "Jarrad Branthwaite of Everton concedes a penalty for a handball in the penalty area." : `Penalty conceded by ${FULL_BACK} with a hand ball in the penalty area.` });
  }
  const events: Partial<SportmonksEvent>[] = [{ typeId: SM_EVENT_TYPE.penaltyGoal, minute: 70, playerId: taker }];
  let varNames: Extract<ref.GoalKind, { type: "penalty" }>["varNames"] = null;
  if (chance(draw, 0.5)) {
    const named = draw.oneOf([taker, ...MATES, ...THEIRS]);
    const given = chance(draw, 0.8);
    events.push({ id: 50, typeId: SM_EVENT_TYPE.var, minute: draw.between(awarded, 70), playerId: named, result: null, addition: given ? VAR_PENALTY_GIVEN : "Penalty disallowed" });
    if (given) varNames = { player: String(named), onSideGivenIt: named < 20 };
  }
  if (chance(draw, 0.9)) said.push({ minute: 70, text: `Goal! Arsenal 1, Everton 0. ${says(taker)} (Arsenal) converts the penalty with a left footed shot.`, goal: true });
  const goal: ref.Goal = { scorer: String(taker), officialAssister: null, kind: { type: "penalty", commentaryNames, varNames } };
  return { read: readOf(said, events), goal, told: `${how}, won by ${won}, given ${awarded}', ${JSON.stringify(varNames)}` };
}

function directFreeKick(draw: Draw): SetPiece {
  const said: Said[] = [];
  const minute = 70 - draw.between(0, 3);
  // An older one, and one of theirs.
  if (chance(draw, 0.4)) said.push({ minute: Math.min(minute, 66), text: `${says(draw.oneOf(MATES))} (Arsenal) wins a free kick on the right wing.` });
  if (chance(draw, 0.3)) said.push({ minute, text: "Thierno Barry (Everton) wins a free kick in the defensive half." });
  const named = chance(draw, 0.8);
  const fouled = draw.oneOf(MATES);
  if (minute > 66 || named) {
    if (chance(draw, 0.5)) said.push({ minute, text: "Foul by James Garner (Everton)." });
    if (named) said.push({ minute, text: chance(draw, 0.4) ? `${says(fouled)} from Arsenal wins a free kick in the attacking half.` : `${says(fouled)} (Arsenal) wins a free kick in the attacking half.` });
  }
  const said1 = chance(draw, 0.5);
  said.push({ minute: 70, text: `Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) left footed shot from outside the box to the top right corner${said1 ? " from a direct free kick" : ""}.`, goal: true });
  const goal: ref.Goal = { scorer: String(SCORER), officialAssister: null, kind: { type: "directFreeKick", fouled: named ? String(fouled) : null } };
  return { read: readOf(said, [{ minute: 70, playerId: SCORER, info: said1 ? null : "Free Kick" }]), goal, told: `${minute}' ${named ? fouled : "nobody named"}` };
}

function setPieces(make: (draw: Draw) => SetPiece, cases: number) {
  const draw = seededRandom(SEED + 1);
  let compared = 0;
  const differences: string[] = [];
  for (let index = 0; index < cases; index++) {
    const { read, goal, told } = make(draw);
    // S24.31 against S24.13: whether a penalty only VAR names the taker for is settled, the spec leaves open; who has it, it doesn't.
    const spec = specSays(goal) ?? spoken((): Answer => ({ assister: ref.rulesPick(goal).assister as null, settled: false }));
    if (spec === undefined) continue;
    compared += 1;
    const site = siteSays(read);
    if (!same(site, spec)) differences.push(`${told}: site ${JSON.stringify(site)}, spec ${JSON.stringify(spec)} | ${read.comments.map(({ minute, comment }) => `${minute} ${comment}`).join(" / ")}`);
  }
  return { compared, differences };
}

describe("who gets the assist of a goal sent with none", () => {
  test("S24.3 to S24.14: open play and own goals, but for the two kinds under DIFFERENCE below", { timeout: 50_000 }, () => {
    const { kinds, compared } = openDifferences();
    const count = new Map<string, number>();
    for (const { first, times } of kinds.values()) count.set(String(leftStanding(first)), (count.get(String(leftStanding(first))) ?? 0) + times);
    print("open play: compared", compared);
    print("  by kind", Object.fromEntries(count));
    expect([...kinds].filter(([, { first }]) => leftStanding(first) === null)).toEqual([]);
    expect(compared).toBeGreaterThan(OPEN_GOALS / 2);
  });

  test("S24.5, S24.6, S24.10, S24.13, S24.31: penalties", () => {
    const { compared, differences } = setPieces(penalty, 5000);
    print("penalties: compared", compared);
    expect(differences.slice(0, 5)).toEqual([]);
  });

  test("S24.13, S24.25: free kicks scored directly", () => {
    const { compared, differences } = setPieces(directFreeKick, 5000);
    print("free kicks: compared", compared);
    expect(differences.slice(0, 5)).toEqual([]);
  });
});

// --- One match's men: clean sheets, goals let in, assists, the winning goal --------------------------

interface Match {
  men: SportmonksMan[];
  events: SportmonksEvent[];
  spells: Map<number, ref.Spell | null>;
  goals: { eventId: number; side: "home" | "away"; scorer: number; own: boolean; at: ref.Moment; official: number | null; ruled: number | null }[];
  score: [number, number];
  fullTime: boolean;
}
const clubOf = (id: number) => (id < 200 ? HOME : AWAY);
const minutesOf = (spell: ref.Spell | null) => (spell === null ? 0 : (spell.off?.minute ?? 90) - spell.on.minute);

function match(draw: Draw): Match {
  const men: number[] = [100, 200].flatMap((base) => [...Array(16).keys()].map((index) => base + index));
  const spells = new Map<number, ref.Spell | null>(men.map((id) => [id, id % 100 < 11 ? { on: { minute: 0 }, off: null } : null]));
  const at = [...Array(draw.between(0, 16))].map(() => {
    const minute = chance(draw, 0.35) ? draw.oneOf([1, 45, 45, 46, 59, 60, 61, 90]) : draw.between(1, 90);
    return { minute, added: (minute === 45 || minute === 90) && chance(draw, 0.6) ? draw.between(1, 7) : 0 };
  }).sort((one, other) => one.minute - other.minute || one.added - other.added);
  const events: SportmonksEvent[] = [];
  const goals: Match["goals"] = [];
  const score: [number, number] = [0, 0];
  for (const [order, { minute, added }] of at.entries()) {
    const moment = { minute, added, order };
    const side = draw.oneOf([HOME, AWAY]);
    const on = men.filter((id) => clubOf(id) === side && spells.get(id) != null && spells.get(id)!.off === null);
    const man = draw.oneOf(on);
    const event = (typeId: number, more: Partial<SportmonksEvent>) => events.push({ id: 500 + order, typeId, minute, extraMinute: added || null, teamId: side, playerId: man, relatedPlayerId: null, result: null, info: null, addition: null, ...more });
    const roll = draw.next();
    if (roll < 0.5) {
      const own = chance(draw, 0.15);
      const scored = own ? 3 - side : side;
      score[scored - 1] += 1;
      const mates = men.filter((id) => clubOf(id) === scored && id !== man && spells.get(id) != null);
      const official = !own && chance(draw, 0.5) ? draw.oneOf(mates) : null;
      const ruled = official === null && chance(draw, 0.7) ? draw.oneOf(mates) : null;
      event(own ? SM_EVENT_TYPE.ownGoal : chance(draw, 0.2) ? SM_EVENT_TYPE.penaltyGoal : SM_EVENT_TYPE.goal, { relatedPlayerId: official, result: `${score[0]}-${score[1]}` });
      goals.push({ eventId: 500 + order, side: scored === HOME ? "home" : "away", scorer: man, own, at: moment, official, ruled });
    } else if (roll < 0.9) {
      const bench = men.filter((id) => clubOf(id) === side && spells.get(id) === null);
      if (bench.length === 0) continue;
      const comes = draw.oneOf(bench);
      event(SM_EVENT_TYPE.substitution, { playerId: comes, relatedPlayerId: man });
      spells.set(comes, { on: moment, off: null });
      spells.get(man)!.off = moment;
    } else {
      event(draw.oneOf([SM_EVENT_TYPE.redCard, SM_EVENT_TYPE.secondYellow]), {});
      spells.get(man)!.off = moment;
    }
  }
  const named = (id: number) => goals.filter(({ official }) => official === id).length;
  const sent = new Set(men.filter(() => !chance(draw, 0.08)));
  return {
    men: men.map((playerId): SportmonksMan => ({
      playerId, teamId: clubOf(playerId), started: playerId % 100 < 11, formationField: null, formationPosition: null,
      stats: spells.get(playerId) !== null && sent.has(playerId) ? [{ typeId: SPORTMONKS_STAT_IDS.minutes, value: minutesOf(spells.get(playerId)!) }, { typeId: SPORTMONKS_STAT_IDS.assists, value: named(playerId) }] : [],
    })),
    events, spells, goals, score, fullTime: chance(draw, 0.8),
  };
}

describe("one match's men", () => {
  test("S20.32, S05.16, S07.11, S07.16, S24.15: clean sheets, goals let in, half-time, assists and the winning goal", () => {
    const draw = seededRandom(SEED + 2);
    const differences: unknown[] = [];
    let compared = 0;
    let cleanSheets = 0;
    for (let index = 0; index < 2000; index++) {
      const { men, events, spells, goals, score, fullTime } = match(draw);
      const ruledAssists: RuledAssist[] = goals.filter(({ official }) => official === null).map(({ eventId, ruled }) => ({ eventId, assisterId: ruled, rule: ASSIST_RULE.lastPass, settled: false }));
      const records = sportmonksPlayerStats({
        score: fullTime ? { fixtureCode: 1, state: "fullTime", homeGoals: score[0], awayGoals: score[1], minutes: null } : { fixtureCode: 1, state: "live", homeGoals: score[0], awayGoals: score[1], minutes: 90 },
        homeTeamId: HOME, awayTeamId: AWAY, halfTime: true, men, events, ruledAssists,
      });
      const winner = ref.winningGoalScorer(goals.map(({ side, scorer, own }) => ({ side, credit: { player: String(scorer), ownGoal: own } })));
      const assists = goals.map(({ official, ruled }): ref.Assist => ({ assister: official === null ? (ruled === null ? null : String(ruled)) : String(official), underReview: false, from: "rules", rule: "" }));
      for (const { playerCode, stats, started } of records) {
        const spell = spells.get(playerCode)!;
        const sent = men.find(({ playerId }) => playerId === playerCode)!.stats.length > 0;
        const side = clubOf(playerCode) === HOME ? "home" : "away";
        const letIn = goals.filter((goal) => goal.side !== side).map(({ at }) => at);
        const wants: Record<string, number> = {};
        const played = spell !== null;
        if (played && (sent || fullTime)) {
          wants.clean_sheets = ref.hasCleanSheet(spell, minutesOf(spell), letIn) ? 1 : 0;
          wants.assists = ref.assistsOf(String(playerCode), assists);
        }
        if (played && !sent && fullTime) {
          wants.goals_conceded = ref.goalsConceded(spell, letIn);
          Object.assign(wants, { goals_scored: goals.filter(({ scorer, own }) => scorer === playerCode && !own).length, own_goals: goals.filter(({ scorer, own }) => scorer === playerCode && own).length });
        }
        if (played && fullTime) wants.winning_goal = winner === String(playerCode) ? 1 : 0;
        const half = played ? ref.halfTimeForKeepItTight(started, letIn.filter(({ minute }) => minute <= 45).length) : null;
        if (half !== null) Object.assign(wants, { clean_sheet_half_time: half.cleanSheet ? 1 : 0, goals_conceded_half_time: half.conceded });
        for (const [stat, want] of Object.entries(wants)) {
          compared += 1;
          if (stat === "clean_sheets") cleanSheets += want;
          if ((stats[stat] ?? 0) !== want) differences.push({ stat, want, got: stats[stat], playerCode, spell, letIn, sent });
        }
        if (!played && Object.keys(stats).length > 0) differences.push({ playerCode, stats });
      }
    }
    print("men: figures compared", `${compared}, clean sheets ${cleanSheets}`);
    expect(differences.slice(0, 3)).toEqual([]);
  });

  test("S07.11, S07.18, S07.20: the winning goal after the admin moves goals, makes own goals and ticks one", () => {
    const draw = seededRandom(SEED + 3);
    let compared = 0;
    for (let index = 0; index < 5000; index++) {
      const { events, goals } = match(draw);
      const answers: GoalAnswer[] = goals.filter(({ own }) => !own && chance(draw, 0.3)).map(({ eventId, side }) => {
        const ownGoal = chance(draw, 0.4);
        return { eventId, ownGoal, to: ((side === "home") !== ownGoal ? 100 : 200) + draw.between(0, 15) };
      });
      const credits = goals.map(({ eventId, side, scorer, own }): ref.ScoredGoal => {
        const answer = answers.find((one) => one.eventId === eventId);
        return { side, credit: answer === undefined ? { player: String(scorer), ownGoal: own } : { player: String(answer.to), ownGoal: answer.ownGoal === true } };
      });
      const home = credits.filter(({ side }) => side === "home").length;
      // He can tick only a winner's goal that isn't an own goal (S07.11, S07.20).
      const tickable = credits.flatMap(({ side, credit }, at) => (home * 2 !== credits.length && (side === "home") === home * 2 > credits.length && !credit.ownGoal ? [at] : []));
      const tick = tickable.length > 0 && chance(draw, 0.4) ? draw.oneOf(tickable) : null;
      const site = winningScorer(goalsWithMoves(events, 1, answers), tick === null ? null : goals[tick].eventId);
      const spec = ref.winningGoalScorer(credits, tick);
      compared += 1;
      expect({ index, winner: site }).toEqual({ index, winner: spec === null ? null : Number(spec) });
    }
    print("winning goals: compared", compared);
  });

  test("S07.18, S24.19: who a goal, an own goal or its assist can be given to", () => {
    const draw = seededRandom(SEED + 4);
    let compared = 0;
    for (let index = 0; index < 1500; index++) {
      const { men, events, spells, goals } = match(draw);
      for (const goal of goals) {
        const event = events.find(({ id }) => id === goal.eventId)!;
        const [given, own] = [false, true].map((other) => new Set(menToPick({ men, events }, event, null, other).map(({ man }) => man.playerId)));
        const onPitch = menToPick({ men, events }, event, null).filter((one) => one.onPitch).map(({ man }) => String(man.playerId));
        const sideOf = (id: number) => (clubOf(id) === HOME ? "home" : "away");
        for (const { playerId } of men) {
          if (playerId === goal.scorer) continue;
          const to = { onSideItCountsFor: sideOf(playerId) === goal.side, cameOn: spells.get(playerId)?.on ?? null };
          compared += 1;
          expect([playerId, given.has(playerId), own.has(playerId)]).toEqual([playerId, ref.canGiveGoalTo(to, false, goal.at, false), ref.canGiveGoalTo(to, true, goal.at, false)]);
        }
        const side = men.filter(({ playerId }) => sideOf(playerId) === goal.side && spells.get(playerId) !== null).map(({ playerId }) => ({ player: String(playerId), spell: spells.get(playerId)! }));
        const blank: ref.Goal = { scorer: String(goal.scorer), officialAssister: null, kind: { type: goal.own ? "ownGoal" : "openPlay", buildUp: [] } };
        expect(onPitch).toEqual(ref.panelChoices(blank, goal.at, side).filter((one) => one !== null));
      }
    }
    print("men a goal can go to: compared", compared);
  });
});

// --- On the server: the admin's goals and assists, the lock and the football table --------------------

/** Two more Celtic men and one more Rangers man, all starting, beside the recording's four. */
const MCGREGOR = 8585;
const SCALES = 123659;
const GASSAMA = 777001;
const CELTIC_ON = [SM.schmeichel, SM.kyogo, MCGREGOR, SCALES];
const RANGERS_ON = [SM.tavernier, GASSAMA];
/** A recorded man's id as the harness sends it, Celtic as Hull (sportmonksLeague.harness.ts). */
const SENT = (id: number): number => ({ [SM.kyogo]: HULL_SCORER, [SM.schmeichel]: TZOLAKIS, [SM.mcCowan]: BELLOUMI, [SM.tavernier]: DEWSBURY_HALL })[id] ?? id;
/** The recording's two Celtic goals, on 12' and 45+1'. */
const GOALS = [502, 506] as const;
type FeedGoal = { scorer: number; assister: number | null };
type Feed = [FeedGoal, FeedGoal];

/** The recorded match at full time, its two Celtic goals as `feed` has them, each man's own goals and
 *  assists to match. The rules pick McCowan for the first, whose shot was saved, and McGregor for the
 *  second, whom its line names. */
const readWith = (feed: Feed) =>
  fullTimeRead((raw: RawFixture) => {
    const template = raw.lineups!.find((man) => man.player_id === SM.schmeichel)!;
    for (const [player_id, player_name, team_id] of [[MCGREGOR, "Callum McGregor", SM.celtic], [SCALES, "Liam Scales", SM.celtic], [GASSAMA, "Djeidi Gassama", SM.rangers]] as const) {
      raw.lineups!.push({ ...structuredClone(template), id: player_id, player_id, player_name, team_id, formation_field: null, details: [{ type_id: SPORTMONKS_STAT_IDS.minutes, data: { value: 90 } }] } as (typeof raw.lineups & {})[number]);
    }
    const event = (id: number): RawEvent => raw.events!.find((one) => one.id === id)!;
    feed.forEach(({ scorer, assister }, index) => Object.assign(event(GOALS[index]), { player_id: scorer, related_player_id: assister }));
    for (const man of raw.lineups!) {
      if (!CELTIC_ON.includes(man.player_id!) && man.player_id !== SM.mcCowan) continue;
      man.details = man.details!.filter(({ type_id }) => type_id !== SPORTMONKS_STAT_IDS.goals_scored && type_id !== SPORTMONKS_STAT_IDS.assists);
      const count = (what: keyof FeedGoal) => feed.filter((goal) => goal[what] === man.player_id).length;
      for (const [type_id, value] of [[SPORTMONKS_STAT_IDS.goals_scored, count("scorer")], [SPORTMONKS_STAT_IDS.assists, count("assister")]] as const) if (value > 0) man.details.push({ type_id, data: { value } });
    }
    const second = raw.comments!.find(({ minute, is_goal }) => minute === 45 && is_goal)!;
    second.comment = `${second.comment} Assisted by Callum McGregor with a cross.`;
  });

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const { moveGoal, makeOwnGoal, giveGoalBack } = api.admin.matchStatEdits;
const { settle } = api.stats.dubiousGoals;

interface GoalModel { reads: ref.Credit[]; assister: number | null; move: ref.Credit | null; settled?: { assister: string | null } }

/** The goal as it stands and who has its assist, by the reference; where it is silent, what the site
 *  has settled on: nobody assists his own goal (#4158), and Sportmonks' own assist beats the admin's. */
function stands(goal: GoalModel, index: number): { credit: ref.Credit; assister: string | null } {
  const credit = spoken(() => ref.creditFor(goal.reads, goal.move)) ?? goal.move!;
  const official = goal.assister === null ? null : String(goal.assister);
  const helper = index === 0 ? SM.mcCowan : MCGREGOR;
  const first = goal.reads.at(-1)!.player;
  const touch: ref.Touch = index === 0 ? { by: "teammate", player: String(helper), act: "shot", outcome: "saved" } : { by: "teammate", player: String(helper), act: "cross" };
  const asItStands: ref.Goal = { scorer: credit.player, officialAssister: official, kind: { type: credit.ownGoal ? "ownGoal" : "openPlay", buildUp: first === String(helper) ? [] : [touch] } };
  const settled = official !== null && goal.settled?.assister !== official ? undefined : goal.settled;
  const said = spoken(() => ref.assistOnMovedGoal(asItStands, { locked: false, adminSettled: settled }));
  if (said !== undefined) return { credit, assister: said.assister };
  // Given to his own assister: none, until the admin gives it to another.
  return { credit, assister: goal.settled?.assister ?? null };
}

describe("on the server", () => {
  const DB_SEQUENCES = 120;
  test("S07.17, S07.18, S07.20, S07.21, S24.2, S24.15, S24.16: goals moved, made own goals and given back, assists settled, Sportmonks changing its mind", { timeout: 55_000 }, async () => {
    const draw = seededRandom(SEED + 5);
    let compared = 0;
    const differences: string[] = [];
    for (let sequence = 0; sequence < DB_SEQUENCES; sequence++) {
      vi.useFakeTimers();
      vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
      silenceConsoleError();
      const { t } = await readLeague();
      const told: string[] = [];
      let feed: Feed = [{ scorer: SM.kyogo, assister: null }, { scorer: SM.kyogo, assister: null }];
      const model: GoalModel[] = feed.map(({ scorer, assister }) => ({ reads: [{ player: String(scorer), ownGoal: false }], assister, move: null }));
      let now = FULL_TIME;
      await tickReads(t, now, readWith(feed));
      const admin = await asAdmin(t);
      for (let step = 0; step < 8; step++) {
        now += 5 * MINUTE_MS;
        vi.setSystemTime(now);
        const index = draw.oneOf([0, 1] as const);
        const goal = model[index];
        const at = { fixtureCode: HULL_EVERTON, eventId: GOALS[index] };
        const roll = draw.next();
        const before = stands(goal, index);
        try {
          if (roll < 0.35) {
            const own = chance(draw, 0.3);
            const to = draw.oneOf(own ? RANGERS_ON : CELTIC_ON);
            // The man Sportmonks already has it down to isn't a move.
            if (!own && String(to) === goal.reads.at(-1)!.player) continue;
            told.push(`${own ? "own goal" : "goal"} ${index + 1} to ${to}`);
            await admin.mutation(own ? makeOwnGoal : moveGoal, { ...at, playerCode: SENT(to) });
            const move = { player: String(to), ownGoal: own };
            if (!same(goal.move, move)) Object.assign(goal, { move, reads: [goal.reads.at(-1)!], settled: undefined });
          } else if (roll < 0.5) {
            if (goal.move === null || same(before.credit, goal.reads.at(-1))) continue;
            told.push(`goal ${index + 1} given back`);
            await admin.mutation(giveGoalBack, at);
            Object.assign(goal, { move: null, settled: undefined });
          } else if (roll < 0.75) {
            const assister = draw.oneOf([null, ...CELTIC_ON]);
            if (String(assister) === before.credit.player) continue;
            // Sportmonks' own assist can't be settled, but for one of a goal given to that man.
            if (goal.assister !== null && (String(goal.assister) !== before.credit.player || before.credit.ownGoal)) continue;
            told.push(`assist ${index + 1} to ${assister}`);
            await admin.mutation(settle, { ...at, assisterId: assister === null ? null : SENT(assister) });
            goal.settled = { assister: assister === null ? null : String(assister) };
          } else {
            const scorer = chance(draw, 0.4) ? draw.oneOf(CELTIC_ON) : feed[index].scorer;
            const assister = chance(draw, 0.4) ? draw.oneOf([null, ...CELTIC_ON, SM.mcCowan].filter((man) => man !== scorer)) : feed[index].assister === scorer ? null : feed[index].assister;
            const next = { scorer, assister };
            feed = index === 0 ? [next, feed[1]] : [feed[0], next];
            told.push(`Sportmonks has goal ${index + 1} by ${scorer} from ${assister}`);
            await lateRunReads(t, now, readWith(feed));
            for (const [which, one] of model.entries()) {
              const credit = { player: String(feed[which].scorer), ownGoal: false };
              // A goal Sportmonks gives another scorer is another goal, his answer to its assist gone.
              if (!same(one.reads.at(-1), credit)) one.settled = undefined;
              one.reads.push(credit);
              one.assister = feed[which].assister;
            }
          }
        } catch (error) {
          const why = String((error as { data?: unknown }).data ?? error);
          throw new Error(`refused after ${told.join("; ")}: ${why}`, { cause: error });
        }
        const rows = new Map((await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).map((row) => [row.playerCode, row.stats]));
        const now2 = model.map(stands);
        const credits = now2.map(({ credit }) => credit);
        const winner = ref.winningGoalScorer([...credits.map((credit) => ({ side: "home" as const, credit })), { side: "away", credit: { player: String(SM.tavernier), ownGoal: false } }]);
        let wrong = false;
        for (const man of [...CELTIC_ON, SM.mcCowan, GASSAMA]) {
          const { goals, ownGoals } = ref.goalsOf(String(man), credits);
          const stats = rows.get(SENT(man))!;
          compared += 1;
          const site = [stats.goals_scored ?? 0, stats.own_goals ?? 0, stats.assists ?? 0, stats.winning_goal ?? 0];
          const spec = [goals, ownGoals, now2.filter(({ assister }) => assister === String(man)).length, winner === String(man) ? 1 : 0];
          if (same(site, spec)) continue;
          wrong = true;
          differences.push(`${told.join("; ")} | ${man}: site ${site.join(" ")}, spec ${spec.join(" ")}`);
        }
        // One wrong figure leads to the next, so the rest of this match says nothing new.
        if (wrong) break;
      }
    }
    expect(differences).toEqual([]);
    print("moved goals: men compared", compared);
  });

  /** A match over at `FULL_TIME` whose lock the site then works out as each thing happens: the last
   *  man's record coming (`arrives`, null for never), the admin settling its last dubious goal. */
  test("S07.2, S07.16, S24.22, S15.13: when a match locks, by its status as each read and answer leaves it", async () => {
    const draw = seededRandom(SEED + 6);
    const t = freshConvex();
    const full = 1_800_000_000_000;
    let compared = 0;
    const locks = new Set<number>();
    const differences: unknown[] = [];
    for (let index = 0; index < 400; index++) {
      const windowMinutes = chance(draw, 0.5) ? 60 : draw.oneOf([0, 1, 30, 90, 180]);
      const hours = chance(draw, 0.5) ? 3 : draw.oneOf([1, 2, 5]);
      const arrives = chance(draw, 0.6) ? 0 : chance(draw, 0.3) ? null : draw.oneOf([1, 59, 60, 61, 90, 119, 120, 121, 179, 180, 181, 200, 299, 300]);
      const dubious = chance(draw, 0.5) ? { lastSettledAt: chance(draw, 0.3) ? null : draw.oneOf([0, 30, 59, 60, 61, 90, 119, 120, 150, 179, 180, 181, 240]) } : null;
      // A dubious goals lock set shorter than the window: the spec doesn't say which gives way.
      if (hours * 60 < windowMinutes) continue;
      const spec = spoken(() => ref.lockTime({ fullTime: 0, lastRecordAt: arrives, dubious, windowMinutes, dubiousMinutes: hours * 60 }));
      if (spec === undefined) continue;
      const site = await t.run(async (ctx) => {
        for (const table of ["platformSettings", "matchStatsStatus", "dubiousGoals"] as const) for (const row of await ctx.db.query(table).collect()) await ctx.db.delete(table, row._id);
        await ctx.db.insert("platformSettings", { name: "statCorrectionWindowMinutes", value: windowMinutes });
        await ctx.db.insert("platformSettings", { name: "dubiousGoalsLockHours", value: hours });
        const status = await ctx.db.insert("matchStatsStatus", { fixtureCode: 7, competition: PREMIER_LEAGUE, state: "provisional", workedOut: true, fullTimeAt: full, lastReadAt: full });
        const goal = dubious === null ? null : await ctx.db.insert("dubiousGoals", { fixtureCode: 7, competition: PREMIER_LEAGUE, eventId: 1, waiting: true, pick: { assisterId: null, rule: ASSIST_RULE.none }, said: [] });
        const happens = [...new Set([0, ...(arrives === null ? [] : [arrives]), ...(dubious?.lastSettledAt == null ? [] : [dubious.lastSettledAt])])].sort((one, other) => one - other);
        for (const [at, minute] of happens.entries()) {
          if (minute === arrives) await ctx.db.patch("matchStatsStatus", status, { state: "complete", workedOut: undefined, completeAt: full + minute * MINUTE_MS });
          if (goal !== null && minute === dubious!.lastSettledAt) await ctx.db.patch("dubiousGoals", goal, { waiting: false });
          const lockAt = ((await lockAtNow(ctx, (await ctx.db.get("matchStatsStatus", status))!))! - full) / MINUTE_MS;
          const next = happens[at + 1] ?? Infinity;
          // Due the very minute the next thing happens, the lock's own job has it.
          if (Math.max(lockAt, minute) <= next) return Math.max(lockAt, minute);
        }
        throw new Error("never locks");
      });
      compared += 1;
      locks.add(site);
      if (site !== spec) differences.push({ windowMinutes, hours, arrives, dubious, site, spec });
    }
    expect(differences).toEqual([]);
    print("locks: compared", `${compared}, ${locks.size} different times`);
  });

  test("S18.2, S18.4, S18.12: the football table, its places and the admin's totals", async () => {
    const draw = seededRandom(SEED + 7);
    const t = freshConvex();
    const clubs = [...Array(20).keys()].map((index) => index + 1);
    await t.run(async (ctx) => {
      for (const code of clubs) await ctx.db.insert("clubs", { code, name: `Club ${code}`, shortName: `C${code}` });
    });
    let compared = 0;
    for (let index = 0; index < 300; index++) {
      // In points order, as the Premier League's is, often level.
      const points = clubs.map(() => draw.between(0, 30)).sort((one, other) => other - one);
      const order = clubs.map((clubId) => [draw.next(), clubId]).sort(([one], [other]) => one - other).map(([, clubId]) => clubId);
      const began = new Map(clubs.map((clubId) => [draw.next(), clubId] as const).sort(([one], [other]) => one - other).map(([, clubId], place) => [clubId, place + 1]));
      const rows = order.map((clubId, at): ref.Standing => {
        const [goalsFor, goalsAgainst] = [draw.between(0, 40), draw.between(0, 40)];
        return { clubId: String(clubId), position: at + 1, played: draw.between(0, 38), won: draw.between(0, 10), drawn: draw.between(0, 9), lost: draw.between(0, 9), goalsFor, goalsAgainst, goalDifference: goalsFor - goalsAgainst, points: points[at] };
      });
      const totals = Object.fromEntries(chance(draw, 0.5) ? [...Array(draw.between(1, 3))].map(() => [String(draw.oneOf(clubs)), chance(draw, 0.2) ? points[draw.between(0, 19)] : draw.between(-10, 100)]) : []);
      const live = chance(draw, 0.5);
      const table = await t.run(async (ctx) => {
        for (const held of ["clubStandings", "clubPointsOverrides"] as const) for (const row of await ctx.db.query(held).collect()) await ctx.db.delete(held, row._id);
        for (const { clubId, ...row } of rows) await ctx.db.insert("clubStandings", { ...row, clubId: Number(clubId), competition: PREMIER_LEAGUE, season: 2026, provisional: true, gameweekStart: { gameweek: 5, position: began.get(Number(clubId))! } });
        for (const [clubCode, total] of Object.entries(totals)) await ctx.db.insert("clubPointsOverrides", { season: 2026, clubCode: Number(clubCode), points: total });
        return standingsOf(ctx, PREMIER_LEAGUE, { gameweek: live ? 5 : null, playing: live });
      });
      const spec = spoken(() => ref.leagueTable(rows, totals));
      if (spec === undefined) continue;
      compared += 1;
      expect(table.rows.map(({ club, moved: _moved, ...row }) => ({ clubId: String(club.code), ...row }))).toEqual(spec.map((row) => row));
      expect(table.provisional).toBe(ref.tableIsProvisional([live ? "playing" : "locked"]));
      // Places moved beside a set total is known already: issue 4357.
      if (Object.keys(totals).length === 0) expect(table.rows.map(({ moved }) => moved)).toEqual(spec.map(({ clubId, position }) => ref.placesMoved(began.get(Number(clubId))!, position, live)));
    }
    print("football tables: compared", compared);
  });

  test("S18.5: the Premier League's lines, under 5th, 7th and 17th", () => {
    const { championsLeague, otherEurope, relegation } = COMPETITION_TABLE_LINES.premierLeague;
    const spec = ref.tableLines(20, { championsLeague: 5, europaAndConference: 2, relegation: 3 });
    expect([championsLeague, otherEurope, relegation]).toEqual(spec.map(({ under }) => under));
  });
});

// --- The differences left standing, each at its smallest --------------------------------------------

const assists = (read: AssistMatchRead) => {
  const { assister, settled } = siteSays(read);
  return { assister: assister === null ? "no assist" : NAMES.get(assister), settled };
};

describe("differences left standing", () => {
  test("DIFFERENCE S24.4, S24.8, S24.11: a shot from before play stopped is never the rebound the goal came from", () => {
    const { kinds } = openDifferences();
    const stopped = [...kinds].filter(([, { first }]) => leftStanding(first) === STOPPED).map(([key, { times }]) => `${times}x ${key}`);
    print("STOPPED", stopped);
    expect(stopped).toEqual([]);
  });

  test.each<[Stop]>([["offside"], ["ourFoul"], ["freeKick"], ["theirShot"], ["ourGoal"]])("DIFFERENCE S24.4 smallest: Havertz's shot is saved, then %s, then Saka scores a minute later with nobody named", (how) => {
    const goal: OpenGoal = { kind: "openPlay", steps: [{ what: "shot", by: 11, how: "saved", from: null }, { what: "stop", how }], passer: null, deflected: false, loose: false };
    expect(assists(openRead(goal, 0))).toEqual({ assister: "no assist", settled: false });
  });

  test("DIFFERENCE S24.8 smallest: Havertz's shot is saved, Saka's rebound is saved, Saka scores the next: Havertz set up his first chance", () => {
    const goal: OpenGoal = { kind: "openPlay", steps: [{ what: "shot", by: 11, how: "saved", from: null }, { what: "shot", by: SCORER, how: "saved", from: null }], passer: null, deflected: false, loose: false };
    expect(specSays(openGoalFor(goal))).toEqual({ assister: 11, settled: false });
    expect(assists(openRead(goal, 1))).toEqual({ assister: "Kai Havertz", settled: false });
  });

  test("DIFFERENCE S24.8 smallest: Havertz crosses, Saka's header is saved, his next shot is blocked, he scores the third", () => {
    const goal: OpenGoal = { kind: "openPlay", steps: [{ what: "shot", by: SCORER, how: "saved", from: 11 }, { what: "shot", by: SCORER, how: "blocked", from: null }], passer: null, deflected: false, loose: false };
    expect(specSays(openGoalFor(goal))).toEqual({ assister: 11, settled: false });
    expect(assists(openRead(goal, 1))).toEqual({ assister: "Kai Havertz", settled: false });
  });

  test("DIFFERENCE S24.6, S24.13, S24.14 smallest: Havertz's shot is blocked for a corner, the corner is handled, Saka scores the penalty: Havertz's shot hit no hand", () => {
    const read = readOf([
      { minute: 30, text: shotBy(11) },
      { minute: 30, text: STOP_LINES.corner[0] },
      { minute: 31, text: `Penalty conceded by ${FULL_BACK} with a hand ball in the penalty area.` },
      { minute: 33, text: "Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) converts the penalty with a left footed shot.", goal: true },
    ], [{ typeId: SM_EVENT_TYPE.penaltyGoal, minute: 33, playerId: SCORER }]);
    const spec = specSays({ scorer: String(SCORER), officialAssister: null, kind: { type: "penalty", commentaryNames: null, varNames: null } });
    expect(spec).toEqual({ assister: null, settled: false });
    expect(assists(read)).toEqual({ assister: "no assist", settled: false });
  });

  test("DIFFERENCE S24.25, S24.13, S24.14 smallest: Havertz wins a free kick, two minutes later Everton handle, Saka scores from that second free kick: nobody fouled Havertz for it", () => {
    // The free kick for the handball names nobody fouled, as the recorded ones don't (Brighton v Crystal Palace, 58', pl-commentary.json).
    const read = readOf([
      { minute: 56, text: "Kai Havertz (Arsenal) wins a free kick in the attacking half." },
      { minute: 58, text: "Handball by James Garner (Everton)." },
      { minute: 59, text: "Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) left footed shot from outside the box to the top right corner from a direct free kick.", goal: true },
    ], [{ minute: 59, playerId: SCORER }]);
    expect(assists(read)).toEqual({ assister: "no assist", settled: false });
  });

  /** The same four, sent as Sportmonks sends a match and read by the site's own tick: McGregor for
   *  Havertz, Kyogo the scorer on 12'. Who the site stores the assist for, and whether the admin is asked. */
  test.each<[string, number, [number, string][], string, { mcgregor: number; asked: boolean }]>([
    ["a shot before an offside", SM_EVENT_TYPE.goal, [[11, "Attempt saved. Callum McGregor (Celtic) right footed shot from outside the box is saved."], [11, "Offside, Celtic. Liam Scales is caught offside."]], "right footed shot from the centre of the box", { mcgregor: 0, asked: true }],
    ["his rebound saved too", SM_EVENT_TYPE.goal, [[11, "Attempt saved. Callum McGregor (Celtic) right footed shot from outside the box is saved."], [12, "Attempt saved. Kyogo Furuhashi (Celtic) right footed shot from very close range is saved."]], "right footed shot from very close range", { mcgregor: 1, asked: true }],
    ["a shot, a corner, a handball", SM_EVENT_TYPE.penaltyGoal, [[9, "Attempt blocked. Callum McGregor (Celtic) right footed shot from outside the box is blocked."], [9, "Corner, Celtic. Conceded by James Tavernier."], [10, "Penalty conceded by James Tavernier (Rangers) with a hand ball in the penalty area."]], "converts the penalty with a right footed shot", { mcgregor: 0, asked: true }],
    ["a second free kick, for a handball", SM_EVENT_TYPE.goal, [[9, "Callum McGregor (Celtic) wins a free kick in the attacking half."], [11, "Handball by James Tavernier (Rangers)."]], "right footed shot from outside the box to the top right corner from a direct free kick", { mcgregor: 0, asked: true }],
  ])("DIFFERENCE through the live read: %s", async (_, typeId, before, how, spec) => {
    vi.useFakeTimers();
    vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
    silenceConsoleError();
    const { t } = await readLeague();
    const read = readWith([{ scorer: SM.kyogo, assister: null }, { scorer: SM.kyogo, assister: null }]);
    const [raw] = read.data;
    raw.events!.find(({ id }) => id === GOALS[0])!.type_id = typeId;
    const later = raw.comments!.filter(({ minute }) => minute! > 12).map((line) => (line.minute === 45 ? { ...line, comment: line.comment.replace(/ Assisted by .*/, "") } : line));
    const lines = [...before.map(([minute, comment]) => ({ minute, comment, is_goal: false })), { minute: 12, comment: `Goal! Celtic 1, Rangers 0. Kyogo Furuhashi (Celtic) ${how}.`, is_goal: true }];
    raw.comments = [...lines.map((line, order) => ({ ...later[0], ...line, extra_minute: null, id: 6000 + order, order })), ...later];
    await tickReads(t, FULL_TIME, read);
    const [his, asked] = await t.run(async (ctx) => [
      (await ctx.db.query("playerMatchStats").collect()).find(({ playerCode }) => playerCode === MCGREGOR)!.stats.assists ?? 0,
      (await ctx.db.query("dubiousGoals").collect()).some(({ eventId, waiting }) => eventId === GOALS[0] && waiting),
    ] as const);
    expect({ mcgregor: his, asked }).toEqual(spec);
  });
});
