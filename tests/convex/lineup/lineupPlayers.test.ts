import { expect, test, vi } from "vitest";
import { namedCodes, reconciled } from "../../../convex/lineup/lineup";
import { lineupPlayersIn } from "../../../convex/lineup/lineupPlayers";
import { latestRules } from "../../../convex/rules/rulesHistory";
import { setLines } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { ANN, freshLeague } from "../../support/convex/leagues.harness";
import { holdSquad, NEXT, SQUAD, STARTER_POSITIONS, STARTERS } from "../../support/convex/lineupSquad.harness";

// What checking a lineup reads of its players: each one's positions row once, for his positions and
// his line both, as a draft pick near Convex's read limit asks for both (#1532).

test.each([{ classic: true }, { classic: false }])("a lineup's players are each read once, for positions and mode alike (classic: $classic)", async ({ classic }) => {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic, before: (t) => holdGameweeks(t, { next: NEXT }) });
  await holdSquad(t, leagueId, annsTeam);
  await t.run((ctx) => setLines(ctx));

  await t.run(async (ctx) => {
    const rules = await latestRules(ctx, leagueId);
    const query = vi.spyOn(ctx.db, "query");
    const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, SQUAD);

    expect(query.mock.calls.filter(([table]) => table === "playerPositions")).toHaveLength(SQUAD.length);
    expect([...positions.keys()]).toEqual(SQUAD);
    for (const starter of STARTERS) expect(positions.get(starter)).toEqual(STARTER_POSITIONS.get(starter));
    expect(mode.classic).toBe(classic);
    if (mode.classic) expect([...mode.lines.keys()]).toEqual(SQUAD);
  });
});

// Why the live check may read a lineup's players off the squad (leagues/liveCheckLeague.ts).
test("a lineup held names the squad and no one else, once a starter and a bench player have left and another has joined", () => {
  const [starterGone, ...starters] = STARTERS;
  const [benchGone, ...bench] = SQUAD.filter((playerCode) => !STARTERS.includes(playerCode));
  const joined = Math.max(...SQUAD) + 1;
  const squad = [...starters, ...bench, joined];
  const saved = { starters: [starterGone!, ...starters].map((playerCode) => ({ playerCode })), bench: [benchGone!, ...bench] };

  expect([...namedCodes(reconciled(saved, squad).lineup)].sort()).toEqual([...squad].sort());
});
