import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Lineup, LineupMode } from "../../../convex/lineup/lineup";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { heldCell } from "../../../convex/lineup/pitch";
import { withSigningsIn } from "../../../convex/lineup/signedIn";
import type { Position } from "../../../convex/positions/positionTables";
import type { Line } from "../../../convex/shared/lineNames";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { FOUR_FOUR_TWO, sent } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, NEXT, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// S05.76: a man signed for a starter goes straight into that starter's slot if he can play it, by
// a free agent pickup or a bid won; otherwise he joins the end of the bench. SAKA, PALMER and RICE
// play centre midfield only here (lineupSquad.harness `holdPlayers`).

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
const centreMid = inArea("midfield").find(({ lane }) => lane.endsWith("entre"))!;
const [striker] = inArea("attack");
const withoutRoles = (starters: Lineup["starters"]) => starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }));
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

  test("S05.76 one who can't play the slot joins the end of the bench, the slot left empty", async () => {
    // Ann holds only two forwards, a new league's fewest (S03.13).
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    await w.runWaivers();
    await w.pickUp(ANN, SAKA, striker.playerCode);

    const lineup = await annsLineup();
    expect(lineup.bench).toEqual([...FOUR_FOUR_TWO.bench, SAKA]);
    expect(lineup.vacated.map(({ playerCode }) => playerCode)).toEqual([striker.playerCode]);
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
});

describe("the swap alone", () => {
  const NORMAL: LineupMode = { classic: false };
  const CM: Position[] = ["CM"];
  const swap = { signed: SAKA, dropped: centreMid.playerCode };
  const noStars = () => [];
  const ELEVEN = { starters: FOUR_FOUR_TWO.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })), bench: [...FOUR_FOUR_TWO.bench] };

  test("S05.76 swaps are taken in order: a man signed then dropped for another hands the slot on", () => {
    const swaps = [swap, { signed: RICE, dropped: SAKA }];
    const lineup = withSigningsIn(ELEVEN, swaps, new Map([[SAKA, CM], [RICE, CM]]), NORMAL, noStars);
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(RICE, centreMid.playerCode));
  });

  test("S05.76 a man the saved lineup still names among the bench men, signed back for a starter, is in it once", () => {
    const [back] = FOUR_FOUR_TWO.bench;
    const lineup = withSigningsIn(ELEVEN, [{ ...swap, signed: back }], new Map([[back, CM]]), NORMAL, noStars);
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(back, centreMid.playerCode));
    expect(lineup!.bench).not.toContain(back);
  });

  test("S05.76 in a classic league he goes in only for a man locked to the same line", () => {
    const classic = (his: Line | null): LineupMode => ({ classic: true, lines: new Map([[SAKA, his], [centreMid.playerCode, "CM"]]), lineLimits: lineLimitsOf({}) });
    const signedAs = (his: Line | null) => withSigningsIn(ELEVEN, [swap], new Map(), classic(his), noStars);
    expect(withoutRoles(signedAs("CM")!.starters)).toEqual(swappedIn(SAKA, centreMid.playerCode));
    expect(signedAs("FWD")).toBeNull();
    expect(signedAs(null)).toBeNull();
  });
});
