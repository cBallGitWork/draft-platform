import { describe, expect, test } from "vitest";
import { autoSubs, gameweekPlay, type MatchPlayed } from "../../../convex/lineup/autoSubs";
import type { Lineup } from "../../../convex/lineup/lineup";
import { filledLineup, openLimits, presetNamed, withPositions } from "../../support/convex/lineup.harness";
import {
  KEEPER,
  LEFT_BACK,
  LEFT_CENTRE_BACK,
  LEFT_CENTRE_MIDFIELDER,
  LEFT_MIDFIELDER,
  STRIKER,
  OTHER_STRIKER,
  FIRST,
  SECOND,
  THIRD,
  FOURTH,
  withBench,
  plays,
  subbed,
  untouched,
  strikerReplacedBy,
  STRIKERS_CELL,
} from "../../support/convex/autoSubs.harness";

describe("a starter who didn't play is replaced", () => {
  test("by the bench's first who can play his slot, and sits where that sub sat", () => {
    const { lineup, positions } = withBench(["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]));

    expect(result.substitutions).toEqual([strikerReplacedBy(FIRST)]);
    expect(result.unfilled).toEqual([]);
    expect(result.lineup.starters).toContainEqual({ playerCode: FIRST, ...STRIKERS_CELL });
    expect(result.lineup.bench).toEqual([STRIKER]);
  });

  test("not while his match is still to come, and not once he has played", () => {
    const { lineup, positions } = withBench(["ST"]);
    const stillToPlay = plays(lineup, [], [[STRIKER, "stillToPlay"]]);

    expect(subbed(lineup, positions, stillToPlay)).toEqual(untouched(lineup));
    expect(subbed(lineup, positions, plays(lineup, []))).toEqual(untouched(lineup));
  });

  test("every one who didn't play, with no limit", () => {
    const { lineup, positions } = withBench(["GK"], ["CB"], ["CM"], ["ST"]);
    const absent = [KEEPER, LEFT_BACK, LEFT_MIDFIELDER, STRIKER];
    const result = subbed(lineup, positions, plays(lineup, absent));

    expect(result.substitutions.map(({ off, on }) => [off, on])).toEqual([
      [KEEPER, FIRST],
      [LEFT_BACK, SECOND],
      [LEFT_MIDFIELDER, THIRD],
      [STRIKER, FOURTH],
    ]);
    expect(result.lineup.bench).toEqual(absent);
  });
});

describe("who comes on", () => {
  test("the first on the bench who can play the slot's area takes the slot", () => {
    const { lineup, positions } = withBench(["CB"], ["CM"], ["SS"], ["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]));

    expect(result.substitutions).toEqual([strikerReplacedBy(THIRD)]);
  });

  test("S05.69 a bench player with no position is never brought on, even first on the bench", () => {
    const { lineup, positions } = withBench([], ["ST"]);
    expect(subbed(lineup, positions, plays(lineup, [STRIKER])).substitutions).toEqual([strikerReplacedBy(SECOND)]);

    const alone = withBench([]);
    const result = subbed(alone.lineup, alone.positions, plays(alone.lineup, [STRIKER]));
    expect(result.substitutions).toEqual([]);
    expect(result.unfilled).toEqual([STRIKER]);
  });

  test("S05.71 S06.15 a starter who lost his only position counts as not playing, though he played: the first who fits comes on", () => {
    const { lineup, positions } = withBench([], ["ST"]);
    const lost = withPositions(positions, STRIKER, []);
    const result = autoSubs(lineup, lost, plays(lineup, []), openLimits(), []);
    expect(result.substitutions).toEqual([strikerReplacedBy(SECOND)]);
    expect(result.positionless).toEqual([STRIKER]);
    expect(result.lineup.bench).toEqual([FIRST, STRIKER]);
  });

  test("S05.71 with no one on the bench to cover him, his slot is left unfilled and nothing throws", () => {
    const { lineup, positions } = withBench(["GK"]);
    const result = autoSubs(lineup, withPositions(positions, STRIKER, []), plays(lineup, []), openLimits(), []);
    expect(result.substitutions).toEqual([]);
    expect(result.unfilled).toEqual([STRIKER]);
    expect(result.positionless).toEqual([STRIKER]);
  });

  test("a sub who also didn't play is passed over", () => {
    const { lineup, positions } = withBench(["ST"], ["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [STRIKER, FIRST]));

    expect(result.substitutions).toEqual([strikerReplacedBy(SECOND)]);
    expect(result.lineup.bench).toEqual([FIRST, STRIKER]);
  });

  test("a sub still to play comes on, provisionally, in his bench order", () => {
    const { lineup, positions } = withBench(["ST"], ["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [STRIKER], [[FIRST, "stillToPlay"]]));

    expect(result.substitutions).toEqual([strikerReplacedBy(FIRST)]);
  });

  test("a wide midfielder can't take a central midfield slot, only a wide one", () => {
    const leftCentreMidfielder = LEFT_MIDFIELDER + 1;
    const { lineup, positions } = withBench(["WM"], ["CM"]);
    const centralSlot = subbed(lineup, positions, plays(lineup, [leftCentreMidfielder]));
    const wideSlot = subbed(lineup, positions, plays(lineup, [LEFT_MIDFIELDER]));

    expect(centralSlot.substitutions.map(({ on, into }) => [on, into])).toEqual([[SECOND, "theSlot"]]);
    expect(wideSlot.substitutions.map(({ on, into }) => [on, into])).toEqual([[FIRST, "theSlot"]]);
  });

  test("absentees are filled back to front, so the bench's first goes to the deepest slot he plays", () => {
    const { lineup, positions } = withBench(["CB", "ST"], ["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [STRIKER, LEFT_CENTRE_BACK]));

    expect(result.substitutions.map(({ off, on }) => [off, on])).toEqual([
      [LEFT_CENTRE_BACK, FIRST],
      [STRIKER, SECOND],
    ]);
  });
});

describe("when no one on the bench can play the slot", () => {
  test("the first who keeps the area limits legal comes on in his own area, and the formation changes", () => {
    const { lineup, positions } = withBench(["CB"], ["CM"]);
    const backFourOnly = openLimits({ defence: { minimum: 3, maximum: 4 } });
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]), backFourOnly);

    expect(result.substitutions).toEqual([
      { off: STRIKER, on: SECOND, area: "midfield", lane: "centre", into: "hisOwnArea" },
    ]);
  });

  test("S06.23: a full-back comes on at wing back, where he fills in, only when defence takes no more", () => {
    const { lineup, positions } = withBench(["FB"]);
    const room = subbed(lineup, positions, plays(lineup, [STRIKER]));
    expect(room.substitutions).toEqual([{ off: STRIKER, on: FIRST, area: "defence", lane: "centre", into: "hisOwnArea" }]);
    const fourAtTheBack = openLimits({ defence: { minimum: 0, maximum: 4 } });
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]), fourAtTheBack);

    expect(result.substitutions).toEqual([
      { off: STRIKER, on: FIRST, area: "defensiveMidfield", lane: "left", into: "hisOwnArea" },
    ]);
  });

  test("he takes the slot's lane in his own area when it is free", () => {
    // A number ten plays no slot in defence.
    const { lineup, positions } = withBench(["CAM"]);
    const result = subbed(lineup, positions, plays(lineup, [LEFT_CENTRE_BACK]));

    expect(result.substitutions).toEqual([
      { off: LEFT_CENTRE_BACK, on: FIRST, area: "attackingMidfield", lane: "leftCentre", into: "hisOwnArea" },
    ]);
  });

  test("otherwise the nearest free lane, the left one on a tie", () => {
    // 4-3-3: the three in central midfield stand left-centre, centre and right-centre; 11 is the
    // lone striker, in the centre.
    const { lineup: filled, positions: starters } = filledLineup(presetNamed("4-3-3"));
    const fourThreeThree = { ...filled, bench: [FIRST] };
    const loneStriker = 11;
    const positions = withPositions(starters, FIRST, ["WM"]);
    const result = subbed(fourThreeThree, positions, plays(fourThreeThree, [loneStriker]));

    expect(result.substitutions).toEqual([
      { off: loneStriker, on: FIRST, area: "midfield", lane: "left", into: "hisOwnArea" },
    ]);
  });

  test("the nearest area before the nearest lane", () => {
    // The other striker drops into the hole behind: a sub who plays the area in front of the
    // midfield, or the one behind it, takes the nearer, though only the other has a free lane.
    const { lineup, positions } = withBench(["W", "CDM"]);
    const supportStriker = withPositions(positions, OTHER_STRIKER, ["SS"]);
    const strikerInTheHole = {
      ...lineup,
      starters: lineup.starters.map((starter) =>
        starter.playerCode === OTHER_STRIKER ? { ...starter, area: "attackingMidfield", lane: "leftCentre" } : starter,
      ),
    };
    const result = subbed(strikerInTheHole, supportStriker, plays(strikerInTheHole, [STRIKER]));

    expect(result.substitutions).toEqual([
      { off: STRIKER, on: FIRST, area: "attackingMidfield", lane: "left", into: "hisOwnArea" },
    ]);
  });

  test("the further back of two areas as near", () => {
    // Defence and midfield each stand one row from the holding slot, and each has its centre free.
    const { lineup, positions } = withBench(["CB", "WM"]);
    const oneHolding: Lineup = {
      ...lineup,
      starters: lineup.starters.map((starter) =>
        starter.playerCode === LEFT_CENTRE_MIDFIELDER ? { ...starter, area: "defensiveMidfield", lane: "centre" } : starter,
      ),
    };
    const result = subbed(oneHolding, positions, plays(oneHolding, [LEFT_CENTRE_MIDFIELDER]));

    expect(result.substitutions).toEqual([
      { off: LEFT_CENTRE_MIDFIELDER, on: FIRST, area: "defence", lane: "centre", into: "hisOwnArea" },
    ]);
  });

  test("of his areas, the nearest the slot's", () => {
    // A support striker plays attacking midfield and attack: for a full back's slot, the nearer.
    const { lineup, positions } = withBench(["SS"]);
    const result = subbed(lineup, positions, plays(lineup, [LEFT_BACK]));

    expect(result.substitutions).toEqual([
      { off: LEFT_BACK, on: FIRST, area: "attackingMidfield", lane: "leftCentre", into: "hisOwnArea" },
    ]);
  });
});

describe("a keeper", () => {
  test("is replaced only by a keeper, even with outfield players first on the bench", () => {
    const { lineup, positions } = withBench(["CB"], ["GK"]);
    const result = subbed(lineup, positions, plays(lineup, [KEEPER]));

    expect(result.substitutions).toEqual([
      { off: KEEPER, on: SECOND, area: "goalkeeper", lane: "centre", into: "theSlot" },
    ]);
  });

  // S05.5
  test("never comes on for an outfield player, even with room in goal", () => {
    const { lineup, positions } = withBench(["GK"]);
    const roomForTwo = openLimits({ goalkeeper: { minimum: 1, maximum: 2 } });
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]), roomForTwo);

    expect(result).toEqual(untouched(lineup, [STRIKER]));
  });

  test("with no keeper on the bench, the keeper's slot scores nothing", () => {
    const { lineup, positions } = withBench(["CB"], ["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [KEEPER]));

    expect(result).toEqual(untouched(lineup, [KEEPER]));
  });
});

describe("S05.103 out of position, only for a slot that would otherwise stand empty", () => {
  const noRoomElsewhere = openLimits({
    defence: { minimum: 4, maximum: 4 },
    defensiveMidfield: { minimum: 0, maximum: 0 },
    midfield: { minimum: 4, maximum: 4 },
    attackingMidfield: { minimum: 0, maximum: 0 },
    attack: { minimum: 2, maximum: 2 },
  });

  test("S05.103 S06.26 the first bench man who may stand there comes on, in the slot, with no role: a winger, not the midfielder two rows away above him", () => {
    const { lineup, positions } = withBench(["CM"], ["W"], ["CDM"]);
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]), noRoomElsewhere);
    expect(result.substitutions).toEqual([strikerReplacedBy(SECOND)]);
    expect(result.lineup.starters.find(({ playerCode }) => playerCode === SECOND)).toEqual({ playerCode: SECOND, ...STRIKERS_CELL });
  });

  test("S05.103 one who plays the slot comes before him, however low on the bench", () => {
    const { lineup, positions } = withBench(["W"], ["ST"]);
    expect(subbed(lineup, positions, plays(lineup, [STRIKER]), noRoomElsewhere).substitutions).toEqual([strikerReplacedBy(SECOND)]);
  });

  test("S05.103 one with room in his own area comes before him too", () => {
    const { lineup, positions } = withBench(["W"], ["CB"]);
    const defenceTakesOne = { ...noRoomElsewhere, areaLimits: { ...noRoomElsewhere.areaLimits, defence: { minimum: 4, maximum: 5 }, attack: { minimum: 1, maximum: 2 } } };
    expect(subbed(lineup, positions, plays(lineup, [STRIKER]), defenceTakesOne).substitutions).toMatchObject([{ off: STRIKER, on: SECOND, area: "defence", into: "hisOwnArea" }]);
  });

  test("S06.25 in a gameweek kept before it, a central midfielder still takes a wide slot, ahead of a wide man below him", () => {
    const { lineup, positions } = withBench(["CM"], ["WM"]);
    const comesOn = (outOfPosition: boolean) =>
      autoSubs(lineup, positions, plays(lineup, [LEFT_MIDFIELDER]), openLimits(), [], undefined, outOfPosition).substitutions.map(({ on, into }) => [on, into]);
    expect(comesOn(false)).toEqual([[FIRST, "theSlot"]]);
    expect(comesOn(true)).toEqual([[SECOND, "theSlot"]]);
  });

  test("S06.25 in a gameweek kept before it, one who comes on wide in his own area still takes his best-star role there", () => {
    const { lineup: filled, positions: starters } = filledLineup(presetNamed("4-3-3"));
    const loneStriker = 11;
    const fourThreeThree = { ...filled, bench: [FIRST] };
    const ratings = [{ area: "midfield", role: "crosser", stars: 5 }] as const;
    const { lineup } = autoSubs(fourThreeThree, withPositions(starters, FIRST, ["CM"]), plays(fourThreeThree, [loneStriker]), openLimits(), [], () => ratings, false);
    expect(lineup.starters.find(({ playerCode }) => playerCode === FIRST)).toEqual({ playerCode: FIRST, area: "midfield", lane: "left", role: "crosser" });
  });

  test("S06.20 nobody fills in at the back: a missing centre-back's slot with no defender on the bench scores nothing", () => {
    const { lineup, positions } = withBench(["ST"]);
    const result = subbed(lineup, positions, plays(lineup, [LEFT_CENTRE_BACK]), noRoomElsewhere);
    expect(result).toEqual(untouched(lineup, [LEFT_CENTRE_BACK]));
  });
});

describe("when no one can come on legally", () => {
  test("no one does, and the slot scores nothing", () => {
    // Both are keepers, and the goal is taken.
    const { lineup, positions } = withBench(["GK"], ["GK"]);
    const noRoomElsewhere = openLimits({
      defence: { minimum: 4, maximum: 4 },
      midfield: { minimum: 4, maximum: 4 },
      attack: { minimum: 2, maximum: 2 },
    });
    const result = subbed(lineup, positions, plays(lineup, [STRIKER]), noRoomElsewhere);

    expect(result).toEqual(untouched(lineup, [STRIKER]));
  });

  test("one slot scoring nothing doesn't stop the next being filled", () => {
    const { lineup, positions } = withBench(["CB"]);
    const result = subbed(lineup, positions, plays(lineup, [KEEPER, OTHER_STRIKER]));

    expect(result.unfilled).toEqual([KEEPER]);
    expect(result.substitutions.map(({ off, on }) => [off, on])).toEqual([[OTHER_STRIKER, FIRST]]);
  });
});

describe("a double gameweek", () => {
  const finished = (minutes: number) => ({ finished: true, minutes, postponed: false });
  const toCome = { finished: false, minutes: 0, postponed: false };
  const postponed = { finished: false, minutes: 0, postponed: true };

  // S05.4
  test("a postponed match counts as one he didn't play, so he is subbed straight away (#900)", () => {
    expect(gameweekPlay([postponed])).toBe("didNotPlay");
    const { lineup, positions } = withBench(["ST"]);
    expect(subbed(lineup, positions, plays(lineup, [], [[STRIKER, gameweekPlay([postponed])]])).substitutions).toEqual([
      strikerReplacedBy(FIRST),
    ]);
  });

  test("with a postponed match and one still to come, he waits for the one to come (#900)", () => {
    expect(gameweekPlay([postponed, toCome])).toBe("stillToPlay");
    expect(gameweekPlay([postponed, finished(0)])).toBe("didNotPlay");
    expect(gameweekPlay([postponed, finished(60)])).toBe("played");
  });

  test("a starter who plays in either match played", () => {
    expect(gameweekPlay([finished(0), finished(30)])).toBe("played");
    expect(gameweekPlay([finished(90), toCome])).toBe("played");
  });

  test("a starter on 0 minutes after his first match is still to play until the second ends", () => {
    expect(gameweekPlay([finished(0), toCome])).toBe("stillToPlay");
    expect(gameweekPlay([finished(0), finished(0)])).toBe("didNotPlay");
  });

  test("is subbed only once both his matches end with him on 0 minutes", () => {
    const { lineup, positions } = withBench(["ST"]);
    const after = (matches: MatchPlayed[]) =>
      subbed(lineup, positions, plays(lineup, [], [[STRIKER, gameweekPlay(matches)]])).substitutions;

    expect(after([finished(0), toCome])).toEqual([]);
    expect(after([finished(0), finished(1)])).toEqual([]);
    expect(after([finished(0), finished(0)])).toEqual([strikerReplacedBy(FIRST)]);
  });

  test("a player with no match in the gameweek didn't play", () => {
    expect(gameweekPlay([])).toBe("didNotPlay");
  });
});
