import { describe, expect, test } from "vitest";
import { whyNotLegal, type DraftPlayer } from "../../../convex/draft/legalPlayers";
import { snakeOrder } from "../../../convex/draft/snakeOrder";
import { areasOf } from "../../../convex/lineup/pitch";
import { POSITIONS, type Position } from "../../../convex/positions/positionTables";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { areasShort } from "../../../convex/squads/areaMinimums";
import { NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { seededRandom } from "../../support/seededDraw";

// Which players a team may draft (spec/04, The picks; #1088): a pick that would break the squad's
// rules is greyed out, so every finished squad is legal; so is one leaving no legal finish from the
// players still undrafted, unless no legal finish exists at all (Craig, 5 Nov 2026).

const ARSENAL = 3;
const CHELSEA = 8;
const LIVERPOOL = 14;

const player = (clubCode: number, ...positions: Position[]): DraftPlayer => ({ clubCode, areas: areasOf(positions), positions });
const KEEPER = player(ARSENAL, "GK");
const CENTRE_BACK = player(ARSENAL, "CB");
const CENTRE_MID = player(ARSENAL, "CM");
const HOLDING_MID = player(ARSENAL, "CDM");
const STRIKER = player(ARSENAL, "ST");
const WING_BACK = player(ARSENAL, "WB");

/** Undrafted players enough for any finish: every kind, at twenty clubs. */
const PLENTY: DraftPlayer[] = Array.from({ length: 20 }, (_, club) =>
  POSITIONS.map((position) => player(club + 1, position)),
).flat();

/** Whether the team may pick a player: `whyNotLegal` has no reason against him. */
const mayPick =
  (...team: Parameters<typeof whyNotLegal>) =>
  (one: DraftPlayer): boolean =>
    whyNotLegal(...team)(one) === null;

const squadRules =(change: Partial<LeagueRules["squad"]>): LeagueRules["squad"] => ({
  size: { minimum: 15, maximum: 15 },
  minimumByArea: null,
  maxPerClub: null,
  ...change,
});

describe("the club maximum", () => {
  const rules = squadRules({ maxPerClub: 2 });

  test("a player whose club the team is already at the maximum for is greyed out", () => {
    const legal = mayPick([player(ARSENAL, "CB"), player(ARSENAL, "ST")], 10, rules, PLENTY);
    expect(legal(player(ARSENAL, "CM"))).toBe(false);
    expect(legal(player(CHELSEA, "CM"))).toBe(true);
  });

  test("one under the maximum, the club's players can still be picked", () => {
    expect(mayPick([player(ARSENAL, "CB")], 10, rules, PLENTY)(player(ARSENAL, "CM"))).toBe(true);
  });

  test("with no maximum, any number from one club can be picked", () => {
    const squad = Array.from({ length: 10 }, () => player(ARSENAL, "CB"));
    expect(mayPick(squad, 5, squadRules({}), PLENTY)(player(ARSENAL, "CM"))).toBe(true);
  });
});

describe("the area minimums", () => {
  test("2 picks left and 2 keepers needed: every outfielder is greyed out, a keeper isn't", () => {
    const rules = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 2 } });
    const legal = mayPick([CENTRE_BACK, CENTRE_MID, STRIKER], 2, rules, PLENTY);
    expect([CENTRE_BACK, CENTRE_MID, STRIKER, WING_BACK].map(legal)).toEqual([false, false, false, false]);
    expect(legal(KEEPER)).toBe(true);
  });

  test("3 picks left and 2 keepers needed: an outfielder can still be picked", () => {
    const rules = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 2 } });
    expect(mayPick([CENTRE_BACK], 3, rules, PLENTY)(STRIKER)).toBe(true);
  });

  test("a minimum the squad already fills greys out no one", () => {
    const rules = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    expect(mayPick([KEEPER], 1, rules, PLENTY)(STRIKER)).toBe(true);
  });

  test("short in two areas with as many picks left: only a player for one of them can be picked", () => {
    const rules = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1, attack: 1 } });
    const legal = mayPick([CENTRE_BACK], 2, rules, PLENTY);
    expect([KEEPER, STRIKER, CENTRE_MID].map(legal)).toEqual([true, true, false]);
  });

  test("no picks left: no one can be picked", () => {
    expect(mayPick([], 0, squadRules({}), PLENTY)(KEEPER)).toBe(false);
  });
});

describe("positions with two areas", () => {
  const rules = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, defence: 1, defensiveMidfield: 1 } });

  test("a wing back fills one short area, so with one pick left after him he is legal", () => {
    expect(mayPick([], 2, rules, PLENTY)(WING_BACK)).toBe(true);
  });

  test("a wing back can't fill both short areas with the last pick", () => {
    expect(mayPick([], 1, rules, PLENTY)(WING_BACK)).toBe(false);
  });

  test("a wing back moves to midfield when a centre back fills defence, so the last pick can be him", () => {
    // The squad's wing back fills defence until the centre back comes, then defensive midfield.
    expect(mayPick([WING_BACK], 1, rules, PLENTY)(CENTRE_BACK)).toBe(true);
  });

  test("the squad's wing back moves to midfield when only centre backs are left for defence", () => {
    const left = [player(CHELSEA, "CB"), player(CHELSEA, "ST")];
    expect(mayPick([WING_BACK], 2, rules, left)(player(LIVERPOOL, "ST"))).toBe(true);
  });
});

describe("both rules at once", () => {
  test("a keeper the team needs is greyed out when his club is at the maximum", () => {
    const rules = squadRules({ maxPerClub: 1, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    const legal = mayPick([player(ARSENAL, "CB")], 1, rules, PLENTY);
    expect(legal(player(ARSENAL, "GK"))).toBe(false);
    expect(legal(player(CHELSEA, "GK"))).toBe(true);
  });
});

describe("the players still undrafted", () => {
  test("a pick that would put the team at the maximum for the only club with keepers left is greyed out", () => {
    const rules = squadRules({ maxPerClub: 2, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    const left = [player(ARSENAL, "GK"), player(ARSENAL, "ST"), player(CHELSEA, "ST")];
    const legal = mayPick([player(ARSENAL, "CB")], 2, rules, left);
    expect(legal(player(ARSENAL, "ST"))).toBe(false);
    expect(legal(player(CHELSEA, "ST"))).toBe(true);
    expect(legal(player(ARSENAL, "GK"))).toBe(true);
  });

  test("a player picked is gone from those left: two keepers needed, one picked leaves the other", () => {
    const rules = squadRules({ maxPerClub: 1, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 2 } });
    const left = [player(CHELSEA, "GK"), player(CHELSEA, "GK"), player(LIVERPOOL, "GK"), player(LIVERPOOL, "ST"), player(ARSENAL, "ST")];
    const legal = mayPick([], 3, rules, left);
    // After a Chelsea keeper, only Liverpool's can be the second: a Liverpool striker would block him.
    expect(legal(player(CHELSEA, "GK"))).toBe(true);
    expect(mayPick([player(CHELSEA, "GK")], 2, rules, left.slice(1))(player(LIVERPOOL, "ST"))).toBe(false);
  });

  test("with no legal finish at all, the squad-only checks apply", () => {
    const rules = squadRules({ maxPerClub: 1, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    // Every keeper left plays for Arsenal, the team's at its maximum for: no finish fills the minimum.
    const left = [player(ARSENAL, "GK"), player(CHELSEA, "ST"), player(LIVERPOOL, "ST")];
    const legal = mayPick([player(ARSENAL, "CB")], 2, rules, left);
    expect(legal(player(CHELSEA, "ST"))).toBe(true);
    expect(legal(player(ARSENAL, "GK"))).toBe(false);
  });
});

// The other teams' minimums count too (S04.35): "Stop Ann taking him" (Craig, 22 Dec 2026).
describe("what the other teams still need", () => {
  const twoKeepers = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 2 } });

  test("S04.35: Ann can't take a third keeper while Bob still needs him, and can once there is one to spare", () => {
    const bob = [CENTRE_BACK, KEEPER];
    const why = whyNotLegal([KEEPER, KEEPER], 1, twoKeepers, [KEEPER, STRIKER], [bob]);
    expect(why(KEEPER)).toBe("othersShort");
    expect(why(STRIKER)).toBeNull();
    expect(whyNotLegal([KEEPER, KEEPER], 1, twoKeepers, [KEEPER, KEEPER, STRIKER], [bob])(KEEPER)).toBeNull();
  });

  test("S04.35: the others are counted together: two teams a keeper short need two left", () => {
    const why = whyNotLegal([KEEPER, KEEPER], 1, twoKeepers, [KEEPER, KEEPER, STRIKER], [[KEEPER], [KEEPER]]);
    expect(why(KEEPER)).toBe("othersShort");
  });

  test("S04.35: a keeper he needs himself is his to take, though another team needs one too", () => {
    expect(whyNotLegal([KEEPER], 1, twoKeepers, [KEEPER, KEEPER, STRIKER], [[KEEPER]])(KEEPER)).toBeNull();
  });

  test("S04.35: a keeper at a club the other team is at its maximum for is no use to it", () => {
    const rules = squadRules({ maxPerClub: 1, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    const bob = [player(ARSENAL, "ST")];
    const left = [player(ARSENAL, "GK"), player(CHELSEA, "GK"), player(CHELSEA, "ST")];
    const why = whyNotLegal([player(LIVERPOOL, "GK")], 1, rules, left, [bob]);
    expect(why(player(CHELSEA, "GK"))).toBe("othersShort");
    expect(why(player(ARSENAL, "GK"))).toBeNull();
  });

  test("S04.35: a player who plays two areas is needed when he is the last for either", () => {
    const rules = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, defence: 1, defensiveMidfield: 1 } });
    const ann = [CENTRE_BACK, HOLDING_MID];
    expect(whyNotLegal(ann, 1, rules, [WING_BACK, CENTRE_BACK, STRIKER], [[]])(CENTRE_BACK)).toBe("othersShort");
    expect(whyNotLegal(ann, 1, rules, [WING_BACK, CENTRE_BACK, STRIKER], [[]])(WING_BACK)).toBe("othersShort");
    expect(whyNotLegal(ann, 1, rules, [WING_BACK, CENTRE_BACK, HOLDING_MID], [[]])(CENTRE_BACK)).toBeNull();
  });

  test("S04.35: when the players left can't meet every team's minimums whoever is picked, it greys out no one", () => {
    const why = whyNotLegal([KEEPER, KEEPER], 1, twoKeepers, [KEEPER, STRIKER], [[]]);
    expect([KEEPER, STRIKER].map(why)).toEqual([null, null]);
  });

  test("S04.35: his own squad's reasons come first", () => {
    expect(whyNotLegal([CENTRE_BACK], 2, twoKeepers, [KEEPER, KEEPER, STRIKER], [[KEEPER]])(STRIKER)).toBe("areasShort");
  });
});

// Whole drafts from a pool with only a few players over what the teams need, every pick drawn from
// those the rule allows: each always has one, and every squad ends legal.
describe("a draft from a tight pool", () => {
  const MINIMUMS = { ...NO_AREA_MINIMUMS, goalkeeper: 1, defence: 1, defensiveMidfield: 1 };
  const ROUNDS = 5;
  const KINDS: Position[] = ["GK", "CB", "CDM", "WB", "ST"];
  const CLUBS = 6;

  test.each([null, 2])("S04.35: at most %s from a club, no team is ever left without a legal pick or a legal squad", (maxPerClub) => {
    const rules = squadRules({ size: { minimum: ROUNDS, maximum: ROUNDS }, minimumByArea: MINIMUMS, maxPerClub });
    let greyed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const random = seededRandom(seed);
      const teams = random.between(2, 5);
      // Each team's own legal squad, at clubs of its own, and three to spare: a legal finish for all.
      const pool = Array.from({ length: teams }, (_, team) =>
        (["GK", "CB", random.oneOf(["CDM", "WB"] as const), "ST", "ST"] as const).map((position, index) => player(((team + index) % CLUBS) + 1, position)),
      ).flat();
      for (let extra = 0; extra < 3; extra++) pool.push(player(random.between(1, CLUBS), random.oneOf(KINDS)));
      const squads: DraftPlayer[][] = Array.from({ length: teams }, () => []);
      for (const [pick, team] of snakeOrder([...squads.keys()], ROUNDS).entries()) {
        const why = whyNotLegal(squads[team], ROUNDS - squads[team].length, rules, pool, squads.filter((_, other) => other !== team));
        const legal = [...pool.keys()].filter((index) => why(pool[index]) === null);
        greyed += pool.filter((each) => why(each) === "othersShort").length;
        expect(legal, `seed ${seed}, pick ${pick + 1}`).not.toEqual([]);
        squads[team].push(...pool.splice(random.oneOf(legal), 1));
      }
      for (const squad of squads) expect(areasShort(squad.map(({ areas }) => areas), MINIMUMS), `seed ${seed}`).toEqual([]);
    }
    expect(greyed).toBeGreaterThan(0);
  });
});

describe("why a player is greyed out, as the draft room's list says it", () => {
  test("each squad rule names itself, and a pick leaving no legal finish from those left says so", () => {
    const rules = squadRules({ maxPerClub: 2, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    const left = [player(ARSENAL, "GK"), player(ARSENAL, "ST"), player(CHELSEA, "ST")];
    const why = whyNotLegal([player(ARSENAL, "CB")], 2, rules, left);
    expect(why(player(ARSENAL, "ST"))).toBe("noFinish");
    expect(why(player(CHELSEA, "ST"))).toBeNull();
    expect(whyNotLegal([player(ARSENAL, "CB"), player(ARSENAL, "ST")], 10, rules, PLENTY)(player(ARSENAL, "CM"))).toBe("clubFull");
    expect(whyNotLegal([CENTRE_BACK], 1, rules, PLENTY)(STRIKER)).toBe("areasShort");
    expect(whyNotLegal([], 0, rules, PLENTY)(KEEPER)).toBe("squadFull");
  });
});
