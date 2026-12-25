import { describe, expect, it } from "vitest";
import { defaultPairOf, FIRST_INSTRUCTIONS, keptOrSwitched, offeredOn, pairRefusal, type Instruction } from "../../../convex/lineup/instructions";
import { instructionPointsOf, switchedWords } from "../../../convex/lineup/instructionsWords";
import { FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { ACCURATE_CROSSES } from "../../../convex/scoring/statKeys";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { presetCells } from "../../support/convex/lineup.harness";

// Team instructions (spec/05, Team instructions; #990): each offered only where the formation's
// shape allows it, by Craig's answers on #990 (6 Nov 2026), and kept or switched on a change of
// formation.

const offers = (name: string, key: string) =>
  [...offeredOn("attacking", presetCells(name), FIRST_INSTRUCTIONS), ...offeredOn("defensive", presetCells(name), FIRST_INSTRUCTIONS)].some((each) => each.key === key);
const offeredBy = (key: string) => FIRST_PRESETS.filter(({ name }) => offers(name, key)).map(({ name }) => name);
const ALL = FIRST_PRESETS.map(({ name }) => name);

describe("each instruction's shape gate", () => {
  it("offers the any-shape instructions everywhere", () => {
    for (const key of ["playOutFromTheBack", "shootOnSight", "clearIt", "getStuckIn", "keepItTightEarly"]) expect(offeredBy(key)).toEqual(ALL);
  });

  it("offers Park the bus only with five at the back, wing-backs not counted", () => {
    expect(offeredBy("parkTheBus")).toEqual(["5-3-2", "5-4-1", "5-2-3", "5-3-1-1"]);
  });

  it("offers Gung-ho only with two at the back", () => {
    expect(offeredBy("gungHo")).toEqual(["2-3-5", "2-3-2-3"]);
  });

  it("offers Hold a high line in no formation, as the first set no longer holds it (S05.37)", () => {
    expect(offeredBy("holdAHighLine")).toEqual([]);
  });

  it("still reads Hold a high line's gate from a set saved before #1452: a back three or four, a 3-5-2 a back three", () => {
    const saved: Instruction[] = [...FIRST_INSTRUCTIONS, { key: "holdAHighLine", side: "defensive", name: "Hold a high line", description: "", needs: "backThreeOrFour" }];
    const offersSaved = (name: string) => offeredOn("defensive", presetCells(name), saved).some(({ key }) => key === "holdAHighLine");
    expect(offersSaved("3-5-2")).toBe(true);
    expect(offersSaved("4-4-2")).toBe(true);
    expect(offersSaved("5-3-2")).toBe(false);
    expect(offersSaved("2-3-5")).toBe(false);
  });

  it("offers Boot it with one up top and no winger wide in attacking midfield or attack", () => {
    for (const name of ["4-4-1-1", "4-5-1", "4-1-4-1", "5-4-1"]) expect(offers(name, "bootItToTheBigMan")).toBe(true);
    expect(offers("4-2-3-1", "bootItToTheBigMan")).toBe(false);
    expect(offers("4-4-2", "bootItToTheBigMan")).toBe(false);
  });

  it("offers Get it wide with both flanks filled above the defence, full-backs not counted", () => {
    for (const name of ["4-4-2", "4-3-3", "3-5-2"]) expect(offers(name, "getItWide")).toBe(true);
    for (const name of ["4-3-1-2", "4-1-2-1-2"]) expect(offers(name, "getItWide")).toBe(false);
  });

  it("offers Press high with two or more up front, attacking midfielders counted (S05.42)", () => {
    for (const name of ["4-4-2", "4-3-3", "4-2-3-1", "4-4-1-1", "2-3-5"]) expect(offers(name, "pressHigh")).toBe(true);
    for (const name of ["4-1-4-1", "4-5-1", "5-4-1"]) expect(offers(name, "pressHigh")).toBe(false);
  });

  it("still reads a league's set saved before #1452, its Press high needing three in one row", () => {
    const saved = FIRST_INSTRUCTIONS.map((each) => (each.key === "pressHigh" ? { ...each, needs: "threeInARow" as const } : each));
    const offersSaved = (name: string) => offeredOn("defensive", presetCells(name), saved).some(({ key }) => key === "pressHigh");
    expect(offersSaved("4-5-1")).toBe(true);
    expect(offersSaved("4-2-2-2")).toBe(false);
  });
});

describe("each formation's defaults", () => {
  it("start most on Play out from the back and Keep it tight early, five at the back on Park the bus, two at the back on Gung-ho", () => {
    expect(defaultPairOf(presetCells("4-4-2"), FIRST_PRESETS, FIRST_INSTRUCTIONS)).toEqual({ attacking: "playOutFromTheBack", defensive: "keepItTightEarly" });
    expect(defaultPairOf(presetCells("5-3-2"), FIRST_PRESETS, FIRST_INSTRUCTIONS)).toEqual({ attacking: "playOutFromTheBack", defensive: "parkTheBus" });
    expect(defaultPairOf(presetCells("2-3-5"), FIRST_PRESETS, FIRST_INSTRUCTIONS)).toEqual({ attacking: "gungHo", defensive: "keepItTightEarly" });
  });

  it("are the league's preset's own pair, held as a rule", () => {
    const presets = [{ cells: presetCells("4-4-2"), instructions: { attacking: "getItWide", defensive: "pressHigh" } }];
    expect(defaultPairOf(presetCells("4-4-2"), presets, FIRST_INSTRUCTIONS)).toEqual({ attacking: "getItWide", defensive: "pressHigh" });
  });

  it("are each offered by the preset's own shape", () => {
    for (const { name, cells, instructions } of FIRST_PRESETS) expect([name, pairRefusal(instructions!, cells, FIRST_INSTRUCTIONS)]).toEqual([name, null]);
  });
});

describe("keep or switch on a formation change", () => {
  it("keeps a pick the new shape offers", () => {
    const { pair, switched } = keptOrSwitched({ attacking: "getItWide", defensive: "pressHigh" }, presetCells("3-5-2"), FIRST_PRESETS, FIRST_INSTRUCTIONS);
    expect(pair).toEqual({ attacking: "getItWide", defensive: "pressHigh" });
    expect(switched).toEqual([]);
  });

  it("switches one it blocks to the new formation's default, and says so", () => {
    const { pair, switched } = keptOrSwitched({ attacking: "shootOnSight", defensive: "parkTheBus" }, presetCells("4-4-2"), FIRST_PRESETS, FIRST_INSTRUCTIONS);
    expect(pair).toEqual({ attacking: "shootOnSight", defensive: "keepItTightEarly" });
    expect(switchedWords(switched)).toBe("Park the bus needs 5 at the back: switched to Keep it tight early");
  });

  it("takes the defaults without a word for no pick, or one the league no longer holds", () => {
    expect(keptOrSwitched(undefined, presetCells("5-4-1"), FIRST_PRESETS, FIRST_INSTRUCTIONS)).toEqual({ pair: { attacking: "playOutFromTheBack", defensive: "parkTheBus" }, switched: [] });
    expect(keptOrSwitched({ attacking: "gone", defensive: "clearIt" }, presetCells("4-4-2"), FIRST_PRESETS, FIRST_INSTRUCTIONS).switched).toEqual([]);
  });
});

describe("a pair refused", () => {
  it("names a key the league doesn't hold on that side, or one the shape blocks", () => {
    expect(pairRefusal({ attacking: "pressHigh", defensive: "clearIt" }, presetCells("4-4-2"), FIRST_INSTRUCTIONS)).toEqual({ side: "attacking", key: "pressHigh" });
    expect(pairRefusal({ attacking: "gungHo", defensive: "clearIt" }, presetCells("4-4-2"), FIRST_INSTRUCTIONS)).toEqual({ side: "attacking", key: "gungHo", blockedBy: "twoAtTheBack" });
  });

  it("offers a shape none of a side fits the whole side, so a team always has one to pick", () => {
    const set: Instruction[] = [{ key: "bus", side: "defensive", name: "Bus", description: "", needs: "fiveAtTheBack" }];
    expect(offeredOn("defensive", presetCells("4-4-2"), set).map(({ key }) => key)).toEqual(["bus"]);
  });
});

describe("each instruction's points in numbers", () => {
  const pointsOf = (key: string) => instructionPointsOf({ ...FIRST_SCORING_WITH_ROLES, instructions: [...FIRST_INSTRUCTION_SCORING] }).find(({ instruction }) => instruction === key);

  it("S05.84 splits what it can gain from what it can cost, each line read from the scoring set", () => {
    expect(pointsOf("getStuckIn")).toMatchObject({
      instruction: "getStuckIn",
      gains: [expect.stringMatching(/\+1 per 5$/)],
      costs: [expect.stringMatching(/−2 each$/), expect.stringMatching(/−5 each$/), expect.stringMatching(/−1 per 2$/)],
    });
  });

  it("S05.84 says each line as the stats it counts and the points it gives for them", () => {
    // The stats' names are the catalogue's (#265).
    expect(pointsOf("shootOnSight")).toMatchObject({ instruction: "shootOnSight", gains: ["Shots +1 each"], costs: ["Shots off target −1 per 2"] });
  });

  it("S05.84 names the positions a line scores, and a clean sheet's minutes", () => {
    expect(pointsOf("parkTheBus")?.gains).toEqual([expect.stringMatching(/ by GK, FB, CB, WB \+1 each, if he plays 60 minutes$/)]);
  });

  it("S05.84 says what an instruction scores one man by his slot, without naming whom, and leaves out a slot it never scores", () => {
    const bySlot = pointsOf("parkTheBus")?.bySlot ?? [];
    const keeper = bySlot.find(({ position }) => position === "GK");
    expect(keeper?.lines[0]).toMatch(/ \+1 each, if he plays 60 minutes$/);
    expect(keeper?.lines[0]).not.toMatch(/ by /);
    expect(bySlot.find(({ position }) => position === "ST")?.lines ?? []).not.toContain(keeper?.lines[0]);
    const passes = pointsOf("playOutFromTheBack")?.bySlot.map(({ position }) => position);
    expect(passes).toContain("CB");
  });

  it("S05.84 follows the scoring set, so a patch's new value shows with no words changed", () => {
    const scoring = { ...FIRST_SCORING_WITH_ROLES, instructions: [{ instruction: "getItWide", lines: [{ stats: [{ stat: ACCURATE_CROSSES, weight: 1 }], every: 3, points: 2, most: 4 }] }] };
    expect(instructionPointsOf(scoring)).toMatchObject([{ instruction: "getItWide", gains: [expect.stringMatching(/ \+2 per 3, up to 4$/)], costs: [] }]);
  });
});
