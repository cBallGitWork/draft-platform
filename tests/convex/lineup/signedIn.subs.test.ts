import { describe, expect, test } from "vitest";
import { withDropIn, withSigningsIn } from "../../../convex/shared/signedIn";
import { FOUR_FOUR_TWO, RICE, SAKA } from "../../support/convex/lineupSquad.harness";
import { signings } from "../../support/convex/signedIn.harness";

// Which sub comes in when a starter leaves (convex/shared/signedIn.ts), pure: a fit man before an
// injured one (S05.95), and the first sub for a slot whose man came on earlier in the same run (S05.76).

const { centreMid, classic, codesOf, ELEVEN, firstSub, keeper, normal, positionsWith, secondSub, squadAfter, striker, swappedIn, thirdSub, withoutRoles } = signings;

test("S05.95 the fit second sub comes in ahead of an injured first sub, and the bench keeps its manager's order", () => {
  const lineup = withDropIn(ELEVEN, centreMid.playerCode, normal(positionsWith(), squadAfter([centreMid.playerCode]), [firstSub]));
  expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, centreMid.playerCode));
  expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
});

test("S05.95 between two fit subs bench order still decides", () => {
  const lineup = withDropIn(ELEVEN, centreMid.playerCode, normal(positionsWith(), squadAfter([centreMid.playerCode]), [firstSub]));
  expect(codesOf(lineup!.starters)).toContain(secondSub);
  expect(codesOf(lineup!.starters)).not.toContain(thirdSub);
});

test("S05.95 an injured sub comes in when he is the only one who can play the slot, ahead of a fit one who'd change the shape", () => {
  // Only the injured first sub plays up front; the fit rest play centre midfield.
  const lineup = withDropIn(ELEVEN, striker.playerCode, normal(positionsWith([[firstSub, ["ST"]]]), squadAfter([striker.playerCode]), [firstSub]));
  expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(firstSub, striker.playerCode));
});

test("S05.95 in a classic league the first fit sub who keeps the eleven valid comes in ahead of an injured one", () => {
  const lineup = withDropIn(ELEVEN, striker.playerCode, classic(null, [], squadAfter([striker.playerCode]), [firstSub]));
  expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(secondSub, striker.playerCode));
  expect(lineup!.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
});

test("S05.95 in a classic league the man who came in is still tried before a fit sub", () => {
  const lineup = withSigningsIn(ELEVEN, [{ signed: SAKA, dropped: striker.playerCode }], classic("FWD", [], squadAfter([striker.playerCode], [SAKA]), [firstSub]));
  expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(SAKA, striker.playerCode));
});

describe("S05.76 two bids won in one run, each for a starter, where only the second man can play the first's slot", () => {
  // RICE, a centre mid, can't play up front and nobody on the bench can, so SAKA, signed by the
  // other bid, takes the striker's slot; the centre mid's then goes to the first sub.
  const swaps = [
    { signed: RICE, dropped: striker.playerCode },
    { signed: SAKA, dropped: centreMid.playerCode },
  ];
  const inEitherOrder = [
    ["in the order won", swaps],
    ["the other way round", swaps.toReversed()],
  ] as const;

  test.each(inEitherOrder)("S05.76 fills all eleven slots, %s", (_, inOrder) => {
    const players = normal(positionsWith([[SAKA, ["ST"]]]), squadAfter([striker.playerCode, centreMid.playerCode], [RICE, SAKA]));
    const lineup = withSigningsIn(ELEVEN, inOrder, players);
    expect(withoutRoles(lineup!.starters)).toEqual(swappedIn(SAKA, striker.playerCode).map((starter) => (starter.playerCode === centreMid.playerCode ? { ...starter, playerCode: firstSub } : starter)));
    expect(lineup!.bench).toContain(RICE);
  });

  test.each(inEitherOrder.flatMap(([order, inOrder]) => [false, true].map((injuredStriker) => [order, injuredStriker, inOrder] as const)))(
    "S05.76 SAKA, who can play up front and his own centre mid's slot, goes into his own, %s, with an injured sub who plays up front %s",
    (_, injuredStriker, inOrder) => {
      // #4760: while the striker's slot was filled SAKA, at the end of the bench, was offered as its sub.
      const players = normal(
        positionsWith([[SAKA, ["ST", "CM"]], ...(injuredStriker ? [[firstSub, ["ST"]] as [number, ["ST"]]] : [])]),
        squadAfter([striker.playerCode, centreMid.playerCode], [RICE, SAKA]),
        injuredStriker ? [firstSub] : [],
      );
      const lineup = withSigningsIn(ELEVEN, inOrder, players);
      expect(withoutRoles(lineup!.starters).find(({ playerCode }) => playerCode === SAKA)).toEqual({ ...withoutRoles([centreMid])[0], playerCode: SAKA });
      expect(lineup!.bench).toContain(RICE);
    },
  );

  test.each(inEitherOrder)("S05.76 in a classic league a keeper won by the other bid goes in goal and the first sub takes the other slot, %s", (_, inOrder) => {
    // RICE for the keeper can't keep goal; SAKA, a keeper, signed for the centre mid, can.
    const keeperSwaps = inOrder.map((swapped) => (swapped.dropped === striker.playerCode ? { ...swapped, dropped: keeper.playerCode } : swapped));
    const lineup = withSigningsIn(ELEVEN, keeperSwaps, classic("GK", [], squadAfter([keeper.playerCode, centreMid.playerCode], [RICE, SAKA])));
    const codes = codesOf(lineup!.starters);
    expect(codes).toHaveLength(11);
    expect(codes).toContain(firstSub);
    expect(lineup!.starters.find(({ playerCode }) => playerCode === SAKA)?.area).toBe("goalkeeper");
  });
});
