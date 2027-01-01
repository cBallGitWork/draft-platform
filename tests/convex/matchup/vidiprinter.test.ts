import { expect, test } from "vitest";
import { FEED_TYPE } from "../../../convex/football/matches/commentary";
import type { Cell } from "../../../convex/lineup/pitch";
import { vidiprinter, type StoredStep, type VidiprinterMatch, type VidiprinterPlayer, type VidiprinterTeam } from "../../../convex/matchup/vidiprinter";
import { TWO_AT_THE_BACK } from "../../../convex/lineup/presets";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import type { Line } from "../../../convex/shared/lineNames";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { pricedRole } from "../../support/convex/scoring.example";
import { MINUTE_MS } from "../../../convex/shared/time";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { commentaryRead } from "../../support/convex/liveStats.harness";

// The matchup's commentary (#44; spec/10, The commentary): Hull 2–2 Everton's recorded lines,
// priced for the men of two lineups under two scoring sets. The same match moves different points, and
// shows different threshold lines, under each.

const KICKOFF = Date.parse("2026-10-10T14:00:00Z");
const ATTACK: Cell = { area: "attack", lane: "centre" };
const MIDFIELD: Cell = { area: "midfield", lane: "centre" };

const CODE = { gelhardt: 462635, thomas: 243951, mcBurnie: 169432, barry: 586309 } as const;

/** The full-time read's lines as the live tick stores them, no points on the full-time line: each
 *  matchup adds its own. */
const STORED = commentaryRead().lines!;

/** A whole record with these stats, ninety minutes played. */
const played = (stats: Record<string, number>, points: number) => ({ stats: { minutes: 90, ...stats }, played: true, points });

/** Gelhardt up front, who scored; Thomas in midfield, who made it; McBurnie, booked. Barry, who
 *  scored Everton's second, is in neither lineup. None plays a role the sets adjust. */
const PLAYERS = new Map<number, VidiprinterPlayer>([
  [CODE.gelhardt, { name: "Joe Gelhardt", cell: ATTACK, role: undefined, line: undefined, inLineup:true, team: undefined, inMatch: new Map([[HULL_EVERTON, played({ goals_scored: 1 }, 6)]]) }],
  [CODE.thomas, { name: "Sorba Thomas", cell: MIDFIELD, role: undefined, line: undefined, inLineup:true, team: undefined, inMatch: new Map([[HULL_EVERTON, played({ assists: 1 }, 5)]]) }],
  [CODE.mcBurnie, { name: "Oliver McBurnie", cell: { area: "defence", lane: "leftCentre" }, role: undefined, line: undefined, inLineup:true, team: undefined, inMatch: new Map([[HULL_EVERTON, played({ yellow_cards: 1 }, 1)]]) }],
]);

/** Gelhardt's running totals as the live reads showed them: past 60 minutes, and to two big
 *  chances made. */
const STEPS: StoredStep[] = [
  { playerCode: CODE.gelhardt, stat: "minutes", from: 59, to: 60, minutes: 60, minute: 60 },
  { playerCode: CODE.gelhardt, stat: "big_chance_created", from: 1, to: 2, minutes: 58, minute: 58 },
];

const MATCH: VidiprinterMatch = { fixtureCode: HULL_EVERTON, kickoff: KICKOFF, lines: STORED, steps: STEPS };

/** The first set, but a goal worth 7 anywhere, an assist 1, a yellow -2, and a point for every two
 *  big chances made. */
const OTHER_SET: ScoringSet = {
  ...FIRST_SCORING,
  rules: [
    ...FIRST_SCORING.rules.filter((rule) => !["goals_scored", "assists", "yellow_cards"].includes(rule.stat)),
    { shape: "perAction", stat: "goals_scored", values: { all: 7 } },
    { shape: "perAction", stat: "assists", values: { all: 1 } },
    { shape: "perAction", stat: "yellow_cards", values: { all: -2 } },
    { shape: "perCount", stat: "big_chance_created", values: { all: { every: 2, points: 1 } } },
  ],
} as ScoringSet;

const shown = (set: ScoringSet, matches = [MATCH]) => vidiprinter(matches, PLAYERS, set).map((line) => (line.points === null ? line.text : `${line.text} | ${line.points}`));

test("under the first set, the goal, the assist and the card show what they move, and the minutes band its threshold line", () => {
  const lines = shown(FIRST_SCORING as ScoringSet);
  expect(lines).toHaveLength(STORED.length + 1);
  expect(lines[0]).toBe("FT HUL 2–2 EVE: Joe Gelhardt 6, Sorba Thomas 5, Oliver McBurnie 1");
  expect(lines.slice(-2)).toEqual(["KO HUL v EVE: Joe Gelhardt, Sorba Thomas, Oliver McBurnie", "Line-ups out"]);
  // Only the lineups' men's lines carry points, in the match's own order.
  expect(lines.filter((line) => line.includes(" | ") || /GOAL|YELLOW/.test(line))).toEqual([
    "74' GOAL Mohamed Belloumi, assist Elliot Stroud",
    "68' GOAL Thierno Barry, assist Kiernan Dewsbury-Hall",
    "~60' Joe Gelhardt: 60 minutes | +1",
    "55' GOAL Kiernan Dewsbury-Hall, assist Ainsley Maitland-Niles",
    "48' GOAL Joe Gelhardt, assist Sorba Thomas | Joe Gelhardt +4, Sorba Thomas +3",
    "21' YELLOW Oliver McBurnie | \u22121",
    "13' YELLOW Matt Crooks",
  ]);
});

test("under another set the same lines move other points, and the big chances show a threshold line the first set has none for", () => {
  const lines = shown(OTHER_SET);
  expect(lines).toContain("48' GOAL Joe Gelhardt, assist Sorba Thomas | Joe Gelhardt +7, Sorba Thomas +1");
  expect(lines).toContain("21' YELLOW Oliver McBurnie | \u22122");
  expect(lines).toContain("~58' Joe Gelhardt: 2 big chances created | +1");
  expect(shown(FIRST_SCORING as ScoringSet).filter((line) => line.includes("big chance"))).toEqual([]);
});

test("a goal shows his role's adjustment as his slot's points do: a poacher's goal 1 more, a false 9's 1 less", () => {
  const roles: ScoringSet = {
    ...FIRST_SCORING,
    roles: [pricedRole("poacher", "goals_scored", 1), pricedRole("falseNine", "goals_scored", -1)],
  } as ScoringSet;
  const goalIn = (role: string) => {
    const players = new Map(PLAYERS);
    players.set(CODE.gelhardt, { ...PLAYERS.get(CODE.gelhardt)!, role });
    return vidiprinter([MATCH], players, roles).find((line) => line.text.startsWith("48'"))!.points;
  };
  expect(goalIn("poacher")).toBe("Joe Gelhardt +5, Sorba Thomas +3");
  expect(goalIn("falseNine")).toBe("Joe Gelhardt +3, Sorba Thomas +3");
  // A role the set doesn't adjust moves nothing more.
  expect(goalIn("targetMan")).toBe("Joe Gelhardt +4, Sorba Thomas +3");
});

test("a goal names its one man's points alone, and each further goal is priced at its own count", () => {
  const goal = (sourceId: number, minute: number) => ({ sourceId, text: `${minute}' GOAL Joe Gelhardt`, minute, addedMinute: 0, type: "goal", playerCodes: [CODE.gelhardt] });
  const bands: ScoringSet = { ...OTHER_SET, rules: [{ shape: "bands", stat: "goals_scored", stack: false, values: { all: [{ atLeast: 1, points: 5 }, { atLeast: 2, points: 8 }] } }] };
  const twice = { ...PLAYERS.get(CODE.gelhardt)!, inMatch: new Map([[HULL_EVERTON, played({ goals_scored: 2 }, 8)]]) };
  const lines = vidiprinter([{ ...MATCH, lines: [goal(2, 70), goal(1, 20)], steps: [] }], new Map([[CODE.gelhardt, twice]]), bands);
  expect(lines.map((line) => [line.text, line.points])).toEqual([
    ["70' GOAL Joe Gelhardt", "+3"],
    ["20' GOAL Joe Gelhardt", "+5"],
  ]);
});

test("the matches' lines run newest first among each other, a later kickoff's after the earlier's, each match's own order kept", () => {
  const later: VidiprinterMatch = {
    fixtureCode: 2,
    kickoff: KICKOFF + 30 * MINUTE_MS,
    lines: [
      { sourceId: 9, text: "FT", minute: 1, addedMinute: 0, type: "end 14", playerCodes: [] },
      { sourceId: 8, text: "42' Corner", minute: 42, addedMinute: 0, type: "corner", playerCodes: [] },
      { sourceId: 7, text: "Line-ups out", minute: null, addedMinute: null, type: "lineup", playerCodes: [] },
    ],
    steps: [],
  };
  const texts = vidiprinter([MATCH, later], new Map(), FIRST_SCORING as ScoringSet).map((line) => line.text);
  // 42' of the later match is the earlier's 57th minute, past its break: between 60' and 55'. Its
  // full-time line, which the feed gives minute 1, stays just above its last line.
  expect(texts.slice(texts.indexOf("60' Foul Joe Gelhardt"), texts.indexOf("55' GOAL Kiernan Dewsbury-Hall, assist Ainsley Maitland-Niles") + 1)).toEqual([
    "60' Foul Joe Gelhardt",
    "60' Free kick Jarrad Branthwaite",
    "FT",
    "42' Corner",
    "55' GOAL Kiernan Dewsbury-Hall, assist Ainsley Maitland-Niles",
  ]);
  const priced = vidiprinter([MATCH, later], PLAYERS, OTHER_SET);
  expect(new Set(priced.map((line) => line.key)).size).toBe(priced.length);
});

test("a step to a total already shown is not shown again, nor is one for a man in neither lineup", () => {
  const steps: StoredStep[] = [...STEPS, { ...STEPS[1], from: 1, to: 2 }, { ...STEPS[1], playerCode: CODE.barry }];
  const lines = vidiprinter([{ ...MATCH, steps }], PLAYERS, OTHER_SET).filter((line) => line.text.includes("big chance"));
  expect(lines.map((line) => line.text)).toEqual(["~58' Joe Gelhardt: 2 big chances created"]);
});

test("a line for a man whose record hasn't arrived shows no points yet", () => {
  const waiting = new Map(PLAYERS);
  waiting.set(CODE.thomas, { ...PLAYERS.get(CODE.thomas)!, inMatch: new Map([[HULL_EVERTON, { stats: null, played: true, points: null }]]) });
  const goal = vidiprinter([MATCH], waiting, FIRST_SCORING as ScoringSet).find((line) => line.text.startsWith("48'"));
  expect(goal?.points).toBe("Joe Gelhardt +4");
});

test("a step the clock gave no minute for sorts at its match's kickoff, after the lineups, not as the oldest line", () => {
  const unclocked: StoredStep = { ...STEPS[0], minute: null };
  const texts = vidiprinter([{ ...MATCH, steps: [unclocked] }], PLAYERS, FIRST_SCORING as ScoringSet).map((line) => line.text);
  expect(texts.at(-1)).toBe("Line-ups out");
  expect(texts.indexOf("Joe Gelhardt: 60 minutes")).toBeLessThan(texts.indexOf("Line-ups out"));
});

// Every point movement, up or down, gets a line (#835; spec/10, The commentary: Craig, 31 Oct
// 2026). Oliver McBurnie, put at the back, is the defender.

/** A step of Oliver McBurnie's, his minutes then the clock's minute. */
const mcBurnie = (stat: string, from: number, to: number, minute: number): StoredStep => ({ playerCode: CODE.mcBurnie, stat, from, to, minutes: minute, minute });
const mcBurniesLines = (steps: StoredStep[], set = FIRST_SCORING as ScoringSet) => shown(set, [{ ...MATCH, steps }]).filter((line) => line.includes("Oliver McBurnie:"));

test("an own goal is priced like a card: the set's own-goal points", () => {
  const ownGoal = { sourceId: 900, text: "77' OWN GOAL Oliver McBurnie", minute: 77, addedMinute: 0, type: "own goal", playerCodes: [CODE.mcBurnie] }; // one-home-ok: the feed's event type, not words on screen
  const players = new Map(PLAYERS);
  players.set(CODE.mcBurnie, { ...PLAYERS.get(CODE.mcBurnie)!, inMatch: new Map([[HULL_EVERTON, played({ own_goals: 1 }, -1)]]) });
  const line = vidiprinter([{ ...MATCH, lines: [ownGoal, ...STORED] }], players, FIRST_SCORING as ScoringSet).find((each) => each.text === ownGoal.text);
  expect(line?.points).toBe("−2");
});

test.each([[FEED_TYPE.penaltyGoal, "S24.5"], [FEED_TYPE.ownGoal, "S24.11"]])("a %s the assist rules gave an assister shows his points too (%s)", (type, _) => {
  const goal = { sourceId: 902, text: "77' GOAL", minute: 77, addedMinute: 0, type, playerCodes: [CODE.barry, CODE.thomas] };
  const line = vidiprinter([{ ...MATCH, lines: [goal] }], PLAYERS, FIRST_SCORING as ScoringSet).find((each) => each.text === goal.text);
  expect(line?.points).toBe("Sorba Thomas +3");
});

test("S14.27 a second yellow's line costs the red less the first yellow's: −1 then −2, −3 in all", () => {
  const secondYellow = { sourceId: 901, text: "80' RED Oliver McBurnie, second yellow", minute: 80, addedMinute: 0, type: "secondyellow card", playerCodes: [CODE.mcBurnie] };
  const players = new Map(PLAYERS);
  players.set(CODE.mcBurnie, { ...PLAYERS.get(CODE.mcBurnie)!, inMatch: new Map([[HULL_EVERTON, played({ yellow_cards: 1, red_cards: 1, second_yellow: 1 }, -2)]]) });
  const lines = vidiprinter([{ ...MATCH, lines: [secondYellow, ...STORED] }], players, FIRST_SCORING as ScoringSet).filter((line) => line.text.includes("Oliver McBurnie"));
  expect(lines.filter((line) => line.points !== null && /RED|YELLOW/.test(line.text)).map((line) => `${line.text} | ${line.points}`)).toEqual([
    "80' RED Oliver McBurnie, second yellow | −2",
    "21' YELLOW Oliver McBurnie | −1",
  ]);
});

test("a defender's clean sheet shows +4 at the read that shows it and −4 when a goal ends it; goals conceded crossing 2 shows −1", () => {
  const steps = [mcBurnie("clean_sheets", 0, 1, 61), mcBurnie("clean_sheets", 1, 0, 70), mcBurnie("goals_conceded", 0, 1, 70), mcBurnie("goals_conceded", 1, 2, 85)];
  expect(mcBurniesLines(steps)).toEqual(["~85' Oliver McBurnie: 2 goals conceded | −1", "~70' Oliver McBurnie: clean sheet gone | −4", "~61' Oliver McBurnie: 1 clean sheet | +4"]);
});

test("a clean sheet he now has the minutes for, its count already 1, shows +4", () => {
  expect(mcBurniesLines([mcBurnie("clean_sheets", 1, 1, 60)])).toEqual(["~60' Oliver McBurnie: 1 clean sheet | +4"]);
});

test("a two-at-the-back side's defender's lines show its back line's points: a clean sheet +3, every goal conceded −1 (#1754)", () => {
  const twoAtTheBack: VidiprinterTeam = { scoring: { instructions: [], backLine: { formation: "2-3-5", scoring: TWO_AT_THE_BACK } }, instructions: [] };
  const players = new Map(PLAYERS);
  players.set(CODE.mcBurnie, { ...PLAYERS.get(CODE.mcBurnie)!, team: twoAtTheBack });
  const steps = [
    mcBurnie("clean_sheets", 0, 1, 61),
    mcBurnie("clean_sheets", 1, 0, 70),
    mcBurnie("goals_conceded", 0, 1, 70),
    mcBurnie("goals_conceded", 1, 2, 80),
    mcBurnie("goals_conceded", 2, 3, 85),
  ];
  const lines = vidiprinter([{ ...MATCH, steps }], players, FIRST_SCORING as ScoringSet).filter((line) => line.text.includes("Oliver McBurnie:"));
  expect(lines.map((line) => `${line.text} | ${line.points}`)).toEqual([
    "~85' Oliver McBurnie: 3 goals conceded | −1",
    "~80' Oliver McBurnie: 2 goals conceded | −1",
    "~70' Oliver McBurnie: clean sheet gone | −3",
    "~70' Oliver McBurnie: 1 goal conceded | −1",
    "~61' Oliver McBurnie: 1 clean sheet | +3",
  ]);
});

test("his minutes past 60 show a line, past 1 none: his kick-off line says he played", () => {
  const steps: StoredStep[] = [{ ...STEPS[0], from: 0, to: 30, minutes: 30, minute: 30 }, STEPS[0]];
  expect(shown(FIRST_SCORING as ScoringSet, [{ ...MATCH, steps }]).filter((line) => line.includes("minutes"))).toEqual(["~60' Joe Gelhardt: 60 minutes | +1"]);
});

test("a step carries what it moves his role's points by, as his slot's points do", () => {
  const roles = { ...FIRST_SCORING, roles: [pricedRole("attackingFullBack", "clean_sheets", -1)] } as ScoringSet;
  const players = new Map(PLAYERS);
  players.set(CODE.mcBurnie, { ...PLAYERS.get(CODE.mcBurnie)!, role: "attackingFullBack" });
  const line = vidiprinter([{ ...MATCH, steps: [mcBurnie("clean_sheets", 0, 1, 61)] }], players, roles).find((each) => each.text.includes("Oliver McBurnie:"));
  expect(line?.points).toBe("+3");
});

test("a step on a stat no rule prices shows his role's points alone, and nothing for a man whose role doesn't score it (#868)", () => {
  const roles = { ...FIRST_SCORING, roles: [pricedRole("attackingFullBack", "accurate_cross", 1)] } as ScoringSet;
  const steps = [mcBurnie("accurate_cross", 1, 2, 30)];
  expect(mcBurniesLines(steps, roles)).toEqual([]);
  const players = new Map(PLAYERS);
  players.set(CODE.mcBurnie, { ...PLAYERS.get(CODE.mcBurnie)!, role: "attackingFullBack" });
  const lines = vidiprinter([{ ...MATCH, steps }], players, roles).filter((each) => each.text.includes("Oliver McBurnie:"));
  expect(lines.map(({ text, points }) => `${text} | ${points}`)).toEqual(["~30' Oliver McBurnie: 2 accurate crosses | +1"]);
});

test("a falling step and the same count sent again each show; only a step the same as the last shown is left out", () => {
  const chance = (from: number, to: number): StoredStep => ({ ...STEPS[1], from, to });
  const steps = [chance(1, 2), chance(2, 1), chance(1, 2), chance(1, 2)];
  const lines = vidiprinter([{ ...MATCH, steps }], PLAYERS, OTHER_SET).filter((line) => line.text.includes("big chance"));
  expect(lines.map((line) => line.points)).toEqual(["+1", "−1", "+1"]);
});

test("the full-time line names only the lineups' men, though a man in none has his lines priced", () => {
  const players = new Map(PLAYERS);
  players.set(CODE.barry, { name: "Thierno Barry", cell: ATTACK, role: undefined, line: undefined, inLineup: false, team: undefined, inMatch: new Map([[HULL_EVERTON, played({ goals_scored: 1 }, 6)]]) });
  const lines = vidiprinter([MATCH], players, FIRST_SCORING as ScoringSet);
  expect(lines[0].text).toBe("FT HUL 2–2 EVE: Joe Gelhardt 6, Sorba Thomas 5, Oliver McBurnie 1");
  expect(lines.find((line) => line.text === "68' GOAL Thierno Barry, assist Kiernan Dewsbury-Hall")?.points).toBe("Thierno Barry +4");
});

test("the kick-off line names only the lineups' men in the match, is about each of them, and stays plain with none; the second half's restart names nobody", () => {
  const restart = { sourceId: 903, text: "46' Second half", minute: 46, addedMinute: 0, type: FEED_TYPE.start, playerCodes: [] };
  const players = new Map(PLAYERS);
  players.set(CODE.barry, { ...PLAYERS.get(CODE.gelhardt)!, name: "Thierno Barry", inLineup: false });
  players.set(CODE.thomas, { ...PLAYERS.get(CODE.thomas)!, inMatch: new Map() });
  const lines = vidiprinter([{ ...MATCH, lines: [restart, ...STORED], steps: [] }], players, FIRST_SCORING as ScoringSet);
  const kickOff = lines.find(({ text }) => text.startsWith("KO"))!;
  expect([kickOff.text, kickOff.points, kickOff.priced.about]).toEqual(["KO HUL v EVE: Joe Gelhardt, Oliver McBurnie", null, [CODE.gelhardt, CODE.mcBurnie]]);
  expect(lines.some(({ text }) => text === restart.text)).toBe(true);
  expect(vidiprinter([MATCH], new Map(), FIRST_SCORING as ScoringSet).some(({ text }) => text === "KO HUL v EVE")).toBe(true);
});

test("S22.19 in a classic league a goal moves the scorer by his line's row of classic's set, whatever cell he stands in", () => {
  const goalAs = (line: Line) => {
    const players = new Map(PLAYERS).set(CODE.gelhardt, { ...PLAYERS.get(CODE.gelhardt)!, line });
    return vidiprinter([MATCH], players, CLASSIC_SCORING as ScoringSet).find((each) => each.text.startsWith("48' GOAL Joe Gelhardt"))?.points;
  };
  // He stands up front either way: a goal is 5 to an attacking midfielder and 4 to a forward (`S22.13`).
  expect(goalAs("AM")).toBe("Joe Gelhardt +5, Sorba Thomas +3");
  expect(goalAs("FWD")).toBe("Joe Gelhardt +4, Sorba Thomas +3");
});

test("S22.19 in a classic league a count's step is worth what it adds to his total by his line's row, whatever cell he stands in", () => {
  const steps = [mcBurnie("clean_sheets", 0, 1, 61), mcBurnie("clean_sheets", 1, 0, 70), mcBurnie("goals_conceded", 1, 2, 85)];
  const linesAs = (line: Line, cell: Cell) => {
    const players = new Map(PLAYERS).set(CODE.mcBurnie, { ...PLAYERS.get(CODE.mcBurnie)!, line, cell });
    const lines = vidiprinter([{ ...MATCH, steps }], players, CLASSIC_SCORING as ScoringSet).filter((each) => each.text.includes("Oliver McBurnie:"));
    return lines.map(({ text, points }) => `${text} | ${points}`);
  };
  const defence = PLAYERS.get(CODE.mcBurnie)!.cell;
  for (const cell of [defence, MIDFIELD]) {
    expect(linesAs("DEF", cell)).toEqual(["~85' Oliver McBurnie: 2 goals conceded | −1", "~70' Oliver McBurnie: clean sheet gone | −4", "~61' Oliver McBurnie: 1 clean sheet | +4"]);
    // A midfielder's row: a clean sheet is 2, and goals conceded cost him nothing, so they show no line.
    expect(linesAs("CM", cell)).toEqual(["~70' Oliver McBurnie: clean sheet gone | −2", "~61' Oliver McBurnie: 1 clean sheet | +2"]);
  }
});
