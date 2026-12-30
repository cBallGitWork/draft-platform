import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import type { PlayerPositions } from "../../../convex/lineup/lineup";
import { withDropIn, withSigningsIn, withTradeIn, type SigningPlayers } from "../../../convex/shared/signedIn";
import { openLimits } from "../../support/convex/lineup.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { availabilityIs, FOUR_FOUR_TWO, sent, SQUAD } from "../../support/convex/lineupSquad.harness";
import { signings } from "../../support/convex/signedIn.harness";
import { ANNS_FIRST_DROP, NEXT, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// S05.76: a man signed for a starter, by a free agent pickup or a bid won, goes straight into that
// starter's slot if he fits; if not he joins the end of the bench and the first sub comes in, as
// auto-subs pick. SAKA, PALMER and RICE play centre midfield only here (lineupSquad.harness
// `holdPlayers`), as does the bench. Which sub comes in, pure: signedIn.subs.test.ts.

const { centreMid, classic, codesOf, ELEVEN, firstSub, keeper, leftBack, normal, positionsWith, secondSub, squadAfter, striker, swappedIn, withoutRoles } = signings;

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

  test("S05.95 a starter dropped hands his slot to a fit sub ahead of one the feed has injured", async () => {
    await availabilityIs(w.t, firstSub, "out", "Hamstring Injury", "injury");
    await w.drop(ANN, centreMid.playerCode);

    const lineup = await annsLineup();
    expect(withoutRoles(lineup.starters)).toEqual(swappedIn(secondSub, centreMid.playerCode));
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
  });

  test("S05.95 a sub the admin has marked injured is passed over, whatever the feed says", async () => {
    await w.t.run((ctx) => ctx.db.insert("availabilitySettings", { code: firstSub, availability: "out", sidelineKind: "injury" }));
    await w.drop(ANN, centreMid.playerCode);

    expect(withoutRoles((await annsLineup()).starters)).toEqual(swappedIn(secondSub, centreMid.playerCode));
  });

  test("S05.95 a suspended sub isn't passed over", async () => {
    await w.t.run((ctx) => ctx.db.insert("availabilitySettings", { code: firstSub, availability: "out", sidelineKind: "suspension" }));
    await w.drop(ANN, centreMid.playerCode);

    expect(withoutRoles((await annsLineup()).starters)).toEqual(swappedIn(firstSub, centreMid.playerCode));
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

  test("S05.79 a starter dropped once a gameweek has begun leaves its locked eleven alone and hands his slot on from the next", async () => {
    await w.gameweekEnds(NEXT);
    const locked = await annsLineup();
    await w.drop(ANN, centreMid.playerCode);

    expect(await annsLineup()).toEqual(locked);
    expect(withoutRoles((await annsLineup(NEXT + 1)).starters)).toEqual(swappedIn(firstSub, centreMid.playerCode));
  });
});

describe("the swap alone", () => {
  const swap = { signed: SAKA, dropped: centreMid.playerCode };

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
    const players = normal(positionsWith([[secondSub, ["ST"]]]), squadAfter([striker.playerCode], [SAKA]));
    const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: striker.playerCode }], players);
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
    expect(lineup!.bench).toEqual([...FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub), SAKA]);
  });

  describe("#4721: at most four in midfield, a striker in for the left back and only centre mids on the bench", () => {
    const fourInMidfield = (positions: PlayerPositions, inSquad: readonly number[]): SigningPlayers => ({
      ...normal(positions, inSquad),
      rules: openLimits({ midfield: { minimum: 0, maximum: 4 } }),
    });
    const strikerIn = positionsWith([[SAKA, ["ST"]]]);
    const inAttack = ({ starters }: typeof ELEVEN) => starters.filter(({ area }) => area === "attack").map(({ playerCode }) => playerCode);
    const bySigning = (positions: PlayerPositions) =>
      withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: leftBack.playerCode }], fourInMidfield(positions, squadAfter([leftBack.playerCode], [SAKA])));
    const byTrade = (positions: PlayerPositions) =>
      withTradeIn(ELEVEN, { arriving: [SAKA], departed: [leftBack.playerCode] }, fourInMidfield(positions, squadAfter([leftBack.playerCode], [SAKA])));

    test.each([
      ["S05.76", bySigning],
      ["S05.78", byTrade],
    ])("%s nobody on the bench can come on, so the man who came in does, up front, and she has eleven", (_, moved) => {
      const lineup = moved(strikerIn)!;
      expect(lineup.starters).toHaveLength(11);
      expect(inAttack(lineup)).toContain(SAKA);
      expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench);
    });

    test.each([
      ["S05.76", bySigning],
      ["S05.78", byTrade],
    ])("%s a sub who can come on still comes on before the man who came in", (_, moved) => {
      const lineup = moved(positionsWith([[SAKA, ["ST"]], [secondSub, ["ST"]]]))!;
      expect(inAttack(lineup)).toContain(secondSub);
      expect(lineup.bench).toEqual([...FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub), SAKA]);
    });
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
    const lineup = withTradeIn(ELEVEN, sides, normal(positionsWith([[SAKA, ["ST"]]]), squadAfter(sides.departed, sides.arriving)));
    expect(withoutRoles(lineup!.starters)).toEqual(
      swappedIn(RICE, centreMid.playerCode).map((starter) => (starter.playerCode === striker.playerCode ? { ...starter, playerCode: SAKA } : starter)),
    );
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench);
  });

  test("S05.78 two starters traded for one man who fits neither: the first two subs who can come in take the slots", () => {
    const sides = { arriving: [SAKA], departed: [striker.playerCode, leftBack.playerCode] };
    const positions = positionsWith([[firstSub, ["FB"]], [secondSub, ["ST"]]]);
    const lineup = withTradeIn(ELEVEN, sides, normal(positions, squadAfter(sides.departed, sides.arriving)));
    const expected = swappedIn(firstSub, leftBack.playerCode).map((starter) => (starter.playerCode === striker.playerCode ? { ...starter, playerCode: secondSub } : starter));
    expect(withoutRoles(lineup!.starters)).toEqual(expected);
    expect(lineup!.bench).toEqual([...FOUR_FOUR_TWO.bench.slice(2), SAKA]);
  });

  test("S05.78 two starters traded for one man who fits the first: he takes it and the first sub who can come in takes the other", () => {
    const sides = { arriving: [SAKA], departed: [centreMid.playerCode, striker.playerCode] };
    const lineup = withTradeIn(ELEVEN, sides, normal(positionsWith([[firstSub, ["ST"]]]), squadAfter(sides.departed, sides.arriving)));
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
      const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: striker.playerCode }], classic(signedLine, ["GK", "CM"], squadAfter([striker.playerCode], [SAKA])));
      expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
      expect(lineup!.bench).toEqual([...FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub), SAKA]);
    }
  });

  test("S05.79 in a classic league a starter dropped hands his slot to the first sub in bench order who keeps the limits", () => {
    // The first sub is a second keeper, over GK's limit.
    const lineup = withDropIn(ELEVEN, striker.playerCode, classic(null, ["GK", "CM"], squadAfter([striker.playerCode])));
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
    expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
  });

  test("S05.79 a bench man dropped puts nobody in", () => {
    expect(withDropIn(ELEVEN, firstSub, normal())).toBeNull();
  });
});
