import { expect, test } from "vitest";
import type { Cell } from "../../../convex/lineup/pitch";
import type { HandSetFigure } from "../../../convex/matchup/handSetLines";
import { vidiprinter, type VidiprinterMatch, type VidiprinterPlayer } from "../../../convex/matchup/vidiprinter";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import type { ScoringSet } from "../../../convex/scoring/scoringSet";
import { FEED_TYPE } from "../../../convex/football/matches/commentary";
import { HULL_EVERTON, KICKOFF } from "../../support/convex/matchStats.harness";
import { MIDFIELD } from "../../support/convex/teamPoints.harness";
import { commentaryRead } from "../../support/convex/liveStats.harness";

// A card or an assist the admin sets by hand (spec/07 `S07.17`), with no Sportmonks line behind it,
// gets its own line, and one he takes away shows no points: judged against the event lines each
// read, so a move Sportmonks later sends shows once (#4633). Hull 2–2 Everton's recorded lines.

const SET = FIRST_SCORING as ScoringSet;
const DEFENCE: Cell = { area: "defence", lane: "leftCentre" };
const CODE = { thomas: 243951, mcBurnie: 169432 } as const;
const STORED = commentaryRead().lines!;

/** One lineup man with a whole record of these stats in the match, ninety minutes played. */
const playedMan = (name: string, cell: Cell, stats: Record<string, number>, points: number): VidiprinterPlayer => ({
  name,
  cell,
  role: undefined,
  line: undefined,
  inLineup: true,
  team: undefined,
  inMatch: new Map([[HULL_EVERTON, { stats: { minutes: 90, ...stats }, played: true, points }]]),
});

/** McBurnie, a defender, booked at 21' by Sportmonks. */
const mcBurnie = (stats: Record<string, number>, points: number) => new Map([[CODE.mcBurnie, playedMan("Oliver McBurnie", DEFENCE, stats, points)]]);

const match = (handSet: HandSetFigure[], lines = STORED): VidiprinterMatch => ({ fixtureCode: HULL_EVERTON, kickoff: KICKOFF, lines, steps: [], handSet });

/** The lines that move his points, newest first, with what they move. */
const pricedFor = (playerCode: number, lines: ReturnType<typeof vidiprinter>) =>
  lines.filter((line) => line.priced.moves.some((move) => move.playerCode === playerCode)).map(({ text, points }) => `${text} | ${points}`);

const RED_AT_62: HandSetFigure = { playerCode: CODE.mcBurnie, stat: "red_cards", value: 1, minute: 62 };

test("S07.17 a red card the admin sets by hand during play shows one −3 line at the clock he set it", () => {
  const lines = vidiprinter([match([RED_AT_62])], mcBurnie({ yellow_cards: 1, red_cards: 1 }, -3), SET);
  expect(pricedFor(CODE.mcBurnie, lines)).toEqual(["~62' Oliver McBurnie: 1 red card | −3", "21' YELLOW Oliver McBurnie | −1"]);
  // Placed among the match's lines by its clock: every timed line newer than it from the 62nd minute
  // on, every one older before it.
  const minutes = lines.map(({ text }) => Number(/^~?(\d+)/.exec(text)?.[1] ?? Number.NaN));
  const at = lines.findIndex(({ text }) => text === "~62' Oliver McBurnie: 1 red card");
  expect(minutes.slice(0, at).filter((minute) => minute < 62)).toEqual([]);
  expect(minutes.slice(at + 1).filter((minute) => minute > 62)).toEqual([]);
  expect(minutes.slice(at + 1).some((minute) => minute < 62)).toBe(true);
});

test("S07.17 S10.24 a card set by hand after full time shows at the end of the match, after every other line", () => {
  const lines = vidiprinter([match([{ ...RED_AT_62, minute: undefined }])], mcBurnie({ yellow_cards: 1, red_cards: 1 }, -3), SET);
  expect(`${lines[0].text} | ${lines[0].points}`).toBe("Oliver McBurnie: 1 red card | −3");
});

test("S07.17 once Sportmonks sends the red card the admin set, it shows once, on its own line", () => {
  const red = { sourceId: 902, text: "64' RED Oliver McBurnie", minute: 64, addedMinute: 0, type: FEED_TYPE.redCard, playerCodes: [CODE.mcBurnie] };
  const lines = vidiprinter([match([RED_AT_62], [red, ...STORED])], mcBurnie({ yellow_cards: 1, red_cards: 1 }, -3), SET);
  expect(pricedFor(CODE.mcBurnie, lines)).toEqual(["64' RED Oliver McBurnie | −3", "21' YELLOW Oliver McBurnie | −1"]);
});

test("S07.17 a yellow card Sportmonks sent that the admin sets to 0 shows no points, so his lines add up to his match points", () => {
  const lines = vidiprinter([match([{ playerCode: CODE.mcBurnie, stat: "yellow_cards", value: 0, minute: 30 }])], mcBurnie({ yellow_cards: 0 }, 2), SET);
  expect(lines.find((line) => line.text === "21' YELLOW Oliver McBurnie")?.points).toBeNull();
  expect(pricedFor(CODE.mcBurnie, lines)).toEqual([]);
});

test("S07.17 an assist the admin takes away shows no points on the goal's line, and one he gives shows its own", () => {
  const thomasWith = (figure: HandSetFigure) => {
    const players = new Map([[CODE.thomas, playedMan("Sorba Thomas", MIDFIELD, { assists: figure.value }, 2 + 3 * figure.value)]]);
    return pricedFor(CODE.thomas, vidiprinter([match([figure])], players, SET));
  };
  expect(thomasWith({ playerCode: CODE.thomas, stat: "assists", value: 0, minute: 50 })).toEqual([]);
  expect(thomasWith({ playerCode: CODE.thomas, stat: "assists", value: 2, minute: 80 })).toEqual([
    "~80' Sorba Thomas: 2 assists | +3",
    "48' GOAL Joe Gelhardt, assist Sorba Thomas | Sorba Thomas +3",
  ]);
});

// A second yellow the admin sets or takes away by hand: his card lines add up to his card points,
// a second yellow a red with the first yellow gone (spec/14 `S14.27`, #4805).
const SECOND_YELLOW_AT_62: HandSetFigure = { playerCode: CODE.mcBurnie, stat: "second_yellow", value: 1, minute: 62 };
const sentOffAt = (minute: number) => ({
  sourceId: 903,
  text: `${minute}' RED Oliver McBurnie, second yellow`,
  minute,
  addedMinute: 0,
  type: FEED_TYPE.secondYellow,
  playerCodes: [CODE.mcBurnie],
});

test("S07.17 S14.27 a second yellow set by hand after a yellow Sportmonks sent shows one −2 line, −3 in all", () => {
  const lines = vidiprinter([match([SECOND_YELLOW_AT_62])], mcBurnie({ yellow_cards: 1, second_yellow: 1 }, -3), SET);
  expect(pricedFor(CODE.mcBurnie, lines)).toEqual(["~62' Oliver McBurnie: 1 second yellow | −2", "21' YELLOW Oliver McBurnie | −1"]);
});

test("S07.17 S14.27 a yellow and a second yellow both set by hand show −1 and −2, −3 in all", () => {
  const thomas = new Map([[CODE.thomas, playedMan("Sorba Thomas", DEFENCE, { assists: 1, yellow_cards: 1, second_yellow: 1 }, 0)]]);
  const figures: HandSetFigure[] = [
    { playerCode: CODE.thomas, stat: "second_yellow", value: 1, minute: 70 },
    { playerCode: CODE.thomas, stat: "yellow_cards", value: 1, minute: 40 },
  ];
  expect(pricedFor(CODE.thomas, vidiprinter([match(figures)], thomas, SET))).toEqual([
    "~70' Sorba Thomas: 1 second yellow | −2",
    "48' GOAL Joe Gelhardt, assist Sorba Thomas | Sorba Thomas +3",
    "~40' Sorba Thomas: 1 yellow card | −1",
  ]);
});

test("S07.17 S14.27 a second yellow Sportmonks sent that the admin sets to 0, with no red cards figure, shows no points", () => {
  const figure: HandSetFigure = { ...SECOND_YELLOW_AT_62, value: 0 };
  const lines = vidiprinter([match([figure], [sentOffAt(62), ...STORED])], mcBurnie({ yellow_cards: 1, second_yellow: 0 }, 1), SET);
  expect(lines.find((line) => line.text === "62' RED Oliver McBurnie, second yellow")?.points).toBeNull();
  expect(pricedFor(CODE.mcBurnie, lines)).toEqual(["21' YELLOW Oliver McBurnie | −1"]);
});

test("S07.17 S14.27 once Sportmonks sends the second yellow the admin set, it shows once, on its own line", () => {
  const lines = vidiprinter([match([SECOND_YELLOW_AT_62], [sentOffAt(64), ...STORED])], mcBurnie({ yellow_cards: 1, second_yellow: 1 }, -3), SET);
  expect(pricedFor(CODE.mcBurnie, lines)).toEqual(["64' RED Oliver McBurnie, second yellow | −2", "21' YELLOW Oliver McBurnie | −1"]);
});
