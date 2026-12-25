import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Lineup, LineupMode, PlayerPositions } from "../../../convex/lineup/lineup";
import { playerNameOf } from "../../../convex/football/clubs/players";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import type { TacticsInHour } from "../../../convex/lineup/tactics";
import { heldCell } from "../../../convex/lineup/pitch";
import { withDropIn, withSigningsIn, withTradeIn, type SigningPlayers } from "../../../convex/lineup/signedIn";
import type { Position } from "../../../convex/positions/positionTables";
import type { Line } from "../../../convex/shared/lineNames";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { openLimits } from "../../support/convex/lineup.harness";
import { FOUR_FOUR_TWO, sent, SQUAD, STARTER_POSITIONS } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, NEXT, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// S05.76: a man signed for a starter, by a free agent pickup or a bid won, goes straight into that
// starter's slot if he fits; if not he joins the end of the bench and the first sub comes in, as
// auto-subs pick. SAKA, PALMER and RICE play centre midfield only here (lineupSquad.harness
// `holdPlayers`), as does the bench.

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
const centreMid = inArea("midfield").find(({ lane }) => lane.endsWith("entre"))!;
const [keeper] = inArea("goalkeeper");
const [leftBack] = inArea("defence");
const [striker] = inArea("attack");
const [firstSub, secondSub] = FOUR_FOUR_TWO.bench;
const withoutRoles = (starters: Lineup["starters"]) => starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }));
const codesOf = (starters: Lineup["starters"]) => starters.map(({ playerCode }) => playerCode);
/** The 4-4-2's slots with `signed` where `dropped` stood. */
const swappedIn = (signed: number, dropped: number) =>
  withoutRoles(FOUR_FOUR_TWO.starters).map((starter) => (starter.playerCode === dropped ? { ...starter, playerCode: signed } : starter));

describe("in a league", () => {
  let w: WaiverLeague;
  const annSaves = async () => (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
  const annsLineup = (gameweek = NEXT) => w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, gameweek));
  beforeEach(async () => {
    w = await waiverLeague();
    await annSaves();
  });

  test("S05.76 a free agent signed for a starter he can stand in for starts in his slot, and the rest stay put", async () => {
    await w.runWaivers();
    await w.pickUp(ANN, SAKA, centreMid.playerCode);

    const lineup = await annsLineup();
    expect(withoutRoles(lineup.starters)).toEqual(swappedIn(SAKA, centreMid.playerCode));
    expect(lineup).toMatchObject({ bench: FOUR_FOUR_TWO.bench, joinedBench: [], vacated: [] });
  });

  test("S05.76 one who can't play the slot joins the end of the bench, and the first sub comes in", async () => {
    // Ann holds only two forwards, a new league's fewest (S03.13).
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    await w.runWaivers();
    await w.pickUp(ANN, SAKA, striker.playerCode);

    const lineup = await annsLineup();
    expect(codesOf(lineup.starters)).toContain(firstSub);
    expect(codesOf(lineup.starters)).not.toContain(striker.playerCode);
    expect(lineup.bench).toEqual([...FOUR_FOUR_TWO.bench.slice(1), SAKA]);
    expect(lineup.vacated).toEqual([]);
  });

  test("S05.76 when no sub can come in legally, he joins the end of the bench and the slot stays empty", async () => {
    // Nobody on Ann's bench keeps goal.
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    await w.runWaivers();
    await w.pickUp(ANN, SAKA, keeper.playerCode);

    const lineup = await annsLineup();
    expect(lineup.bench).toEqual([...FOUR_FOUR_TWO.bench, SAKA]);
    expect(lineup.vacated.map(({ playerCode }) => playerCode)).toEqual([keeper.playerCode]);
  });

  test("S05.76 one signed for a bench man, or for nobody, joins the end of the bench", async () => {
    await w.runWaivers();
    await w.pickUp(ANN, SAKA, ANNS_FIRST_DROP);
    await w.pickUp(ANN, PALMER);

    const lineup = await annsLineup();
    expect(withoutRoles(lineup.starters)).toEqual(withoutRoles(FOUR_FOUR_TWO.starters));
    expect(lineup.bench).toEqual([...FOUR_FOUR_TWO.bench.filter((code) => code !== ANNS_FIRST_DROP), SAKA, PALMER]);
  });

  test("S05.76 a man won by a bid takes the starter's slot too, and one won for him at a later run takes it after him", async () => {
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, centreMid.playerCode);
    await w.runWaivers();
    expect(withoutRoles((await annsLineup()).starters)).toEqual(swappedIn(SAKA, centreMid.playerCode));

    await w.onWaivers([RICE]);
    await w.claim(ANN, RICE, SAKA);
    await w.runWaivers();
    expect(withoutRoles((await annsLineup()).starters)).toEqual(swappedIn(RICE, centreMid.playerCode));
  });

  test("S05.76 a gameweek already begun keeps the eleven it locked", async () => {
    await w.gameweekEnds(NEXT);
    const locked = await annsLineup();
    await w.runWaivers();
    await w.pickUp(ANN, SAKA, centreMid.playerCode);

    expect(await annsLineup()).toEqual(locked);
    expect(withoutRoles((await annsLineup(NEXT + 1)).starters)).toEqual(swappedIn(SAKA, centreMid.playerCode));
  });

  test("S05.79 a starter dropped with nobody signed for him hands his slot to the first sub at once", async () => {
    await w.drop(ANN, centreMid.playerCode);

    const lineup = await annsLineup();
    expect(withoutRoles(lineup.starters)).toEqual(swappedIn(firstSub, centreMid.playerCode));
    expect(lineup).toMatchObject({ bench: FOUR_FOUR_TWO.bench.slice(1), vacated: [] });
  });

  test("S05.79 a starter dropped when no sub can come in legally leaves his slot empty", async () => {
    // Nobody on Ann's bench keeps goal.
    await w.drop(ANN, keeper.playerCode);

    const lineup = await annsLineup();
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench);
    expect(lineup.vacated.map(({ playerCode }) => playerCode)).toEqual([keeper.playerCode]);
  });

  test("S05.79 a bench man dropped changes nothing in the eleven", async () => {
    await w.drop(ANN, ANNS_FIRST_DROP);

    const lineup = await annsLineup();
    expect(withoutRoles(lineup.starters)).toEqual(withoutRoles(FOUR_FOUR_TWO.starters));
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== ANNS_FIRST_DROP));
  });

  describe("S05.88 what Tactics says came in and dropped out while the manager was elsewhere", () => {
    const sinceSet = async () => {
      const [{ tactics }] = (await (await actingAs(w.t, ANN)).query(api.lineup.tactics.ofMyTeam, { leagueId: w.leagueId, hour: Date.now() })) as [TacticsInHour[number]];
      if (tactics.kind !== "open") throw new Error("No gameweek left to set");
      return tactics.sinceSet;
    };
    const namesOf = (...codes: number[]) => w.t.run((ctx) => Promise.all(codes.map((code) => playerNameOf(ctx, code))));

    test("nobody, as the manager left it", async () => {
      expect(await sinceSet()).toEqual({ cameIn: [], droppedOut: [] });
    });

    test("the sub who took a dropped starter's slot, until the manager saves again", async () => {
      await w.drop(ANN, centreMid.playerCode);
      expect(await sinceSet()).toEqual({ cameIn: await namesOf(firstSub), droppedOut: await namesOf(centreMid.playerCode) });

      const { starters, bench } = await annsLineup();
      await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: { starters, bench } });
      expect(await sinceSet()).toEqual({ cameIn: [], droppedOut: [] });
    });

    test("every change since he last saved, read against his own eleven", async () => {
      await w.runWaivers();
      await w.pickUp(ANN, SAKA, centreMid.playerCode);
      await w.pickUp(ANN, PALMER, SAKA);
      // Saka came and went between his saves, so he is in neither.
      expect(await sinceSet()).toEqual({ cameIn: await namesOf(PALMER), droppedOut: await namesOf(centreMid.playerCode) });
    });

    test("a starter gone with nobody to come in", async () => {
      await w.drop(ANN, keeper.playerCode);
      expect(await sinceSet()).toEqual({ cameIn: [], droppedOut: await namesOf(keeper.playerCode) });
    });
  });

  test("S05.79 a starter dropped once a gameweek has begun leaves its locked eleven alone and hands his slot on from the next", async () => {
    await w.gameweekEnds(NEXT);
    const locked = await annsLineup();
    await w.drop(ANN, centreMid.playerCode);

    expect(await annsLineup()).toEqual(locked);
    expect(withoutRoles((await annsLineup(NEXT + 1)).starters)).toEqual(swappedIn(firstSub, centreMid.playerCode));
  });
});

describe("the swap alone", () => {
  const CM: Position[] = ["CM"];
  const swap = { signed: SAKA, dropped: centreMid.playerCode };
  const noStars = () => [];
  const ELEVEN = { starters: FOUR_FOUR_TWO.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })), bench: [...FOUR_FOUR_TWO.bench] };
  /** Every starter on his slot's positions, the bench and the men signed in centre midfield but as `changed` says. */
  const positionsWith = (changed: [number, Position[]][] = []): PlayerPositions =>
    new Map([...STARTER_POSITIONS, ...[...FOUR_FOUR_TWO.bench, SAKA, RICE].map((code): [number, Position[]] => [code, CM]), ...changed]);
  const normal = (positions = positionsWith(), inSquad: readonly number[] = [...SQUAD, SAKA, RICE]): SigningPlayers => ({
    positions,
    rules: openLimits(),
    ratingsOf: noStars,
    inSquad: new Set(inSquad),
  });
  const LINES: Record<string, Line> = { goalkeeper: "GK", defence: "DEF", midfield: "CM", attack: "FWD" };
  /** A classic league's: each starter on his area's line, the bench and SAKA as given. */
  const classic = (signedLine: Line | null, benchLines: Line[]): SigningPlayers => {
    const lines = new Map<number, Line | null>([
      ...FOUR_FOUR_TWO.starters.map(({ playerCode, area }): [number, Line] => [playerCode, LINES[area]]),
      ...FOUR_FOUR_TWO.bench.map((code, index): [number, Line] => [code, benchLines[index] ?? "CM"]),
      [SAKA, signedLine],
      [RICE, "CM"],
    ]);
    const mode: LineupMode = { classic: true, lines, lineLimits: lineLimitsOf({}) };
    return { ...normal(new Map()), rules: { ...openLimits(), mode } };
  };

  test("S05.76 swaps are taken in order: a man signed then dropped for another hands the slot on", () => {
    const lineup = withSigningsIn(ELEVEN, [swap, { signed: RICE, dropped: SAKA }], normal());
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(RICE, centreMid.playerCode));
  });

  test("S05.76 a man the saved lineup still names among the bench men, signed back for a starter, is in it once", () => {
    const [back] = FOUR_FOUR_TWO.bench;
    const lineup = withSigningsIn(ELEVEN, [{ ...swap, signed: back }], normal());
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(back, centreMid.playerCode));
    expect(lineup!.bench).not.toContain(back);
  });

  test("S05.76 in a normal league one who can't play the slot leaves it to the first sub in bench order who can", () => {
    const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: striker.playerCode }], normal(positionsWith([[secondSub, ["ST"]]])));
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
  });

  test("S05.76 a bench man the saved lineup still names after he left the squad never comes in", () => {
    const gone = normal(positionsWith([[secondSub, ["ST"]]]), [...SQUAD.filter((code) => code !== secondSub), SAKA]);
    const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: striker.playerCode }], gone);
    expect(codesOf(lineup!.starters)).not.toContain(secondSub);
    expect(codesOf(lineup!.starters)).toContain(firstSub);
  });

  test("S05.76 when no sub can come in legally, nobody goes in and the slot stays empty", () => {
    expect(withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: keeper.playerCode }], normal())).toBeNull();
  });

  test("S05.78 a trade's departed starters, in lineup order, each take the first man who came in who fits, then the first sub", () => {
    // The striker leaves first in the trade but stands later in the lineup: the centre mid's slot is
    // handed on first, to RICE, as SAKA plays only up front; then SAKA takes the striker's.
    const sides = { arriving: [RICE, SAKA], departed: [striker.playerCode, centreMid.playerCode] };
    const lineup = withTradeIn(ELEVEN, sides, normal(positionsWith([[SAKA, ["ST"]]])));
    expect(withoutRoles(lineup!.starters)).toEqual(
      swappedIn(RICE, centreMid.playerCode).map((starter) => (starter.playerCode === striker.playerCode ? { ...starter, playerCode: SAKA } : starter)),
    );
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench);
  });

  test("S05.78 two starters traded for one man who fits neither: the first two subs who can come in take the slots", () => {
    const sides = { arriving: [SAKA], departed: [striker.playerCode, leftBack.playerCode] };
    const positions = positionsWith([[firstSub, ["FB"]], [secondSub, ["ST"]]]);
    const lineup = withTradeIn(ELEVEN, sides, normal(positions));
    const expected = swappedIn(firstSub, leftBack.playerCode).map((starter) => (starter.playerCode === striker.playerCode ? { ...starter, playerCode: secondSub } : starter));
    expect(withoutRoles(lineup!.starters)).toEqual(expected);
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.slice(2));
  });

  test("S05.78 two starters traded for one man who fits the first: he takes it and the first sub who can come in takes the other", () => {
    const sides = { arriving: [SAKA], departed: [centreMid.playerCode, striker.playerCode] };
    const lineup = withTradeIn(ELEVEN, sides, normal(positionsWith([[firstSub, ["ST"]]])));
    const expected = swappedIn(SAKA, centreMid.playerCode).map((starter) => (starter.playerCode === striker.playerCode ? { ...starter, playerCode: firstSub } : starter));
    expect(withoutRoles(lineup!.starters)).toEqual(expected);
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.slice(1));
  });

  test("S05.78 in a classic league each departed starter's slot goes to the first man who came in who keeps the eleven valid", () => {
    // A defender and a centre mid out for a striker and a midfielder: 4-4-2 to 3-4-3.
    const sides = { arriving: [SAKA, RICE], departed: [centreMid.playerCode, leftBack.playerCode] };
    const lineup = withTradeIn(ELEVEN, sides, classic("FWD", []));
    expect(withoutRoles(lineup!.starters)).toEqual(
      swappedIn(SAKA, leftBack.playerCode).map((starter) => (starter.playerCode === centreMid.playerCode ? { ...starter, playerCode: RICE } : starter)),
    );
  });

  test("S05.76 in a classic league he takes the slot whatever his line, while the eleven stays valid", () => {
    // 4-4-2 to 3-4-3: a defender out, a striker in.
    const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: leftBack.playerCode }], classic("FWD", []));
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(SAKA, leftBack.playerCode));
  });

  test("S05.76 in a classic league one who'd break the limits leaves the slot to the first sub in bench order who keeps them", () => {
    // A second keeper breaks GK's limit, and so would the first sub, another keeper.
    for (const signedLine of ["GK", null] as const) {
      const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: striker.playerCode }], classic(signedLine, ["GK", "CM"]));
      expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
      expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
    }
  });

  test("S05.79 in a classic league a starter dropped hands his slot to the first sub in bench order who keeps the limits", () => {
    // The first sub is a second keeper, over GK's limit.
    const lineup = withDropIn(ELEVEN, striker.playerCode, classic(null, ["GK", "CM"]));
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
  });

  test("S05.79 a bench man dropped puts nobody in", () => {
    expect(withDropIn(ELEVEN, firstSub, normal())).toBeNull();
  });
});
