import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { playerNameOf } from "../../../convex/football/clubs/players";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import type { TacticsInHour } from "../../../convex/lineup/tactics";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { FOUR_FOUR_TWO, sent } from "../../support/convex/lineupSquad.harness";
import { NEXT, PALMER, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// S05.88: what Tactics says came in and dropped out since the manager last set his eleven, after
// a signing or a drop changed it (signedIn.ts). SAKA and PALMER play centre midfield only here
// (lineupSquad.harness `holdPlayers`), as does the bench.

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
const centreMid = inArea("midfield").find(({ lane }) => lane.endsWith("entre"))!;
const [keeper] = inArea("goalkeeper");
const [firstSub] = FOUR_FOUR_TWO.bench;

describe("S05.88 what Tactics says came in and dropped out while the manager was elsewhere", () => {
  let w: WaiverLeague;
  const annsLineup = () => w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, NEXT));
  /** Ann saves her lineup as it stands now. */
  const annSavesAsItStands = async () => {
    const { starters, bench } = await annsLineup();
    await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: { starters, bench } });
  };
  const sinceSet = async () => {
    const [{ tactics }] = (await (await actingAs(w.t, ANN)).query(api.lineup.tactics.ofMyTeam, { leagueId: w.leagueId, hour: Date.now() })) as [TacticsInHour[number]];
    if (tactics.kind !== "open") throw new Error("No gameweek left to set");
    return tactics.sinceSet;
  };
  const namesOf = (...codes: number[]) => w.t.run((ctx) => Promise.all(codes.map((code) => playerNameOf(ctx, code))));
  beforeEach(async () => {
    w = await waiverLeague();
    await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
  });

  test("nobody, as the manager left it", async () => {
    expect(await sinceSet()).toEqual({ cameIn: [], droppedOut: [] });
  });

  test("the sub who took a dropped starter's slot, until the manager saves again", async () => {
    await w.drop(ANN, centreMid.playerCode);
    expect(await sinceSet()).toEqual({ cameIn: await namesOf(firstSub), droppedOut: await namesOf(centreMid.playerCode) });

    await annSavesAsItStands();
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

  test("nobody once the manager saves with the gone starter's slot left empty (#4298)", async () => {
    await w.drop(ANN, keeper.playerCode);
    await annSavesAsItStands();

    expect(await sinceSet()).toEqual({ cameIn: [], droppedOut: [] });
  });
});
