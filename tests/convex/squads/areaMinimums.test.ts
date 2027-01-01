import { describe, expect, test } from "vitest";
import { areasShort, minimumAreas, minimumsFilled } from "../../../convex/squads/areaMinimums";
import { areasOf } from "../../../convex/lineup/pitch";
import { NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import type { Position } from "../../../convex/positions/positionTables";

// A squad against the league's minimum per area (spec/03, Squad make-up; #317): a player who can
// play two areas fills one minimum, whichever helps the squad.

const areas = (...positions: Position[]) => areasOf(positions);
const WING_BACK = areas("WB");
const CENTRE_BACK = areas("CB");
const CENTRE_MID = areas("CM");

describe("a player's areas", () => {
  test("S06.6: a wing back's are defence and defensive midfield, whose wide lanes he plays", () => {
    expect(WING_BACK).toEqual(["defence", "defensiveMidfield"]);
  });

  test("a shadow striker's are attacking midfield and attack; a player with no positions has none", () => {
    expect(areas("SS")).toEqual(["attackingMidfield", "attack"]);
    expect(areas()).toEqual([]);
  });
});

describe("a player no feed has placed (#911, spec/06 `S06.1`)", () => {
  test("counts towards the area the admin set, and with none set fills none", () => {
    expect(minimumAreas([], "defence")).toEqual(["defence"]);
    expect(minimumAreas([], null)).toEqual([]);
  });

  test("once he has positions, they count and the admin's area no longer does", () => {
    expect(minimumAreas(["ST"], "defence")).toEqual(["attack"]);
  });
});

describe("the minimums", () => {
  test("an area short of its minimum is warned, with how many fill it", () => {
    expect(areasShort([CENTRE_BACK, CENTRE_MID], { ...NO_AREA_MINIMUMS, defence: 2, midfield: 1 })).toEqual([{ area: "defence", players: 1, minimum: 2 }]);
  });

  test("a wing back fills the one minimum that helps: defensive midfield, once a centre back fills defence", () => {
    // Taken first, the wing back would fill defence; the centre back, who can fill only defence,
    // moves him on to defensive midfield.
    expect(areasShort([WING_BACK, CENTRE_BACK], { ...NO_AREA_MINIMUMS, defence: 1, defensiveMidfield: 1 })).toEqual([]);
  });

  test("S06.18: a forward is no attacking midfielder: two leave a squad as short of one as it was", () => {
    const minimums = { ...NO_AREA_MINIMUMS, attackingMidfield: 1, attack: 1 };
    expect(areasShort([areas("ST"), areas("CAM")], minimums)).toEqual([]);
    expect(areasShort([areas("ST"), areas("ST")], minimums)).toEqual([{ area: "attackingMidfield", players: 0, minimum: 1 }]);
  });

  test("S06.18: a forward fills his own minimum up front while an attacking midfielder fills his, whoever is read first", () => {
    const minimums = { ...NO_AREA_MINIMUMS, attackingMidfield: 1, attack: 1 };
    expect(minimumsFilled([areas("ST"), areas("CAM")], minimums)).toEqual(["attack", "attackingMidfield"]);
    expect(minimumsFilled([areas("CAM"), areas("ST")], minimums)).toEqual(["attackingMidfield", "attack"]);
  });

  test("S06.24: being allowed to stand there out of position fills nothing: a forward is no midfielder, and a winger no forward", () => {
    expect(areasShort([areas("ST")], { ...NO_AREA_MINIMUMS, midfield: 1 })).toEqual([{ area: "midfield", players: 0, minimum: 1 }]);
    expect(areasShort([areas("W")], { ...NO_AREA_MINIMUMS, attack: 1 })).toEqual([{ area: "attack", players: 0, minimum: 1 }]);
  });

  test("one wing back can't fill both defence and defensive midfield", () => {
    expect(areasShort([WING_BACK], { ...NO_AREA_MINIMUMS, defence: 1, defensiveMidfield: 1 })).toEqual([{ area: "defensiveMidfield", players: 0, minimum: 1 }]);
  });

  test("a player with no positions fills nothing", () => {
    expect(areasShort([[]], { ...NO_AREA_MINIMUMS, goalkeeper: 1 })).toEqual([{ area: "goalkeeper", players: 0, minimum: 1 }]);
  });

  test("no minimums, nothing short", () => {
    expect(areasShort([WING_BACK], NO_AREA_MINIMUMS)).toEqual([]);
  });
});
