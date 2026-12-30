import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Lineup } from "../../../convex/lineup/lineup";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB } from "../../support/convex/leagues.harness";
import { availabilityIs, FOUR_FOUR_TWO, sent } from "../../support/convex/lineupSquad.harness";
import { tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { NEXT, PALMER, SAKA } from "../../support/convex/waivers.harness";

// S05.78: a starter traded away hands his slot on as a signing does (S05.76): to the man who came
// in if he fits, else to the first sub. SAKA and PALMER, Bob's, play centre midfield only here
// (lineupSquad.harness `holdPlayers`), as does Ann's bench.

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
const centreMids = inArea("midfield").filter(({ lane }) => lane.endsWith("entre"));
const [striker] = inArea("attack");
const [firstSub] = FOUR_FOUR_TWO.bench;
const withoutRoles = (starters: Lineup["starters"]) => starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }));
const codesOf = (starters: Lineup["starters"]) => starters.map(({ playerCode }) => playerCode);

describe("a trade made", () => {
  let w: TradeLeague;
  const annsLineup = (gameweek = NEXT) => w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, gameweek));
  const trade = async (gives: number[], gets: number[]) => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, gives, gets);
    await w.accept(BOB, offerId);
    // A new league's trades wait out the commissioner's veto before they're made.
    await w.reviewEnds(offerId);
  };
  beforeEach(async () => {
    w = await tradeLeague();
    await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
  });

  test("S05.78 the man who came in takes the slot of the starter traded for him, and the rest stay put", async () => {
    const [centreMid] = centreMids;
    await trade([centreMid.playerCode], [SAKA]);

    const lineup = await annsLineup();
    expect(withoutRoles(lineup.starters)).toEqual(withoutRoles(FOUR_FOUR_TWO.starters).map((starter) => (starter.playerCode === centreMid.playerCode ? { ...starter, playerCode: SAKA } : starter)));
    expect(lineup).toMatchObject({ bench: FOUR_FOUR_TWO.bench, joinedBench: [], vacated: [] });
  });

  test("S05.78 two starters for two men: each fitting man takes a slot, and the first sub takes the one neither fits", async () => {
    // Ann holds only two forwards, a new league's fewest (S03.13).
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    const [centreMid] = centreMids;
    await trade([striker.playerCode, centreMid.playerCode], [SAKA, PALMER]);

    const lineup = await annsLineup();
    const starting = codesOf(lineup.starters);
    expect(starting).toContain(SAKA);
    expect(starting).toContain(firstSub);
    expect(starting).not.toContain(striker.playerCode);
    expect(starting).not.toContain(centreMid.playerCode);
    expect(lineup.bench).toEqual([...FOUR_FOUR_TWO.bench.slice(1), PALMER]);
    expect(lineup.vacated).toEqual([]);
  });

  test("S05.95 a starter traded for a man who can't play his slot hands it to a fit sub ahead of an injured one first on the bench", async () => {
    // Ann holds only two forwards, a new league's fewest (S03.13).
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));
    const [, secondSub] = FOUR_FOUR_TWO.bench;
    await availabilityIs(w.t, firstSub, "out", "Knee Injury", "injury");
    await trade([striker.playerCode], [SAKA]);

    const starting = codesOf((await annsLineup()).starters);
    expect(starting).toContain(secondSub);
    expect(starting).not.toContain(firstSub);
  });

  test("S05.78 a gameweek already begun keeps the eleven it locked", async () => {
    await w.gameweekEnds(NEXT);
    const locked = await annsLineup();
    const [centreMid] = centreMids;
    await trade([centreMid.playerCode], [SAKA]);

    expect(await annsLineup()).toEqual(locked);
    expect(codesOf((await annsLineup(NEXT + 1)).starters)).toContain(SAKA);
  });
});
