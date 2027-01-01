import { describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import type { TestConvex } from "../../support/convex/test.harness";
import { draftStarted } from "../../support/convex/draft.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague } from "../../support/convex/leagues.harness";
import { leagueHomeOf } from "../../support/convex/screenReads.harness";

// What League home says a manager's team still has to do before the draft (spec/12 S12.80; #5026):
// a name while it keeps the one it was made with, and players queued while its queue is empty, until
// the draft is over (runLeague.ts's `draftToCome`), for a reader who runs a team.

const beforeDraftOf = async (t: TestConvex, leagueId: Id<"leagues">, email = ANN) => (await leagueHomeOf(await actingAs(t, email), leagueId, Date.now())).beforeDraft;
const renamed = (t: TestConvex, teamId: Id<"teams">, name: string) => t.run((ctx) => ctx.db.patch("teams", teamId, { name }));

describe("S12.80 League home's list before the draft", () => {
  test("S12.80 a Team 9 is asked for a name; a Rovers isn't", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
    await renamed(t, teams[0]!, teamNumbered(9));
    expect((await beforeDraftOf(t, leagueId))?.nameToSet).toBe(true);
    await renamed(t, teams[0]!, "Rovers");
    expect((await beforeDraftOf(t, leagueId))?.nameToSet).toBe(false);
  });

  test("S12.80 an empty queue shows its line; a filled one doesn't", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
    expect((await beforeDraftOf(t, leagueId))?.queueEmpty).toBe(true);
    await t.run((ctx) => ctx.db.insert("draftLists", { leagueId, teamId: teams[0]!, queue: [1], doNotDraft: [] }));
    expect((await beforeDraftOf(t, leagueId))?.queueEmpty).toBe(false);
  });

  test("S12.80 a commissioner with no team sees no list", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN] });
    expect(await beforeDraftOf(t, leagueId, COMMISSIONER)).toBeNull();
  });

  test("S12.80 while the draft is under way the list stays, and once it is over it goes", async () => {
    const live = await freshLeague({ managers: [ANN] });
    await draftStarted(live.t, live.leagueId, live.teams, 15);
    expect(await beforeDraftOf(live.t, live.leagueId)).not.toBeNull();

    const over = await freshLeague({ managers: [ANN] });
    await draftStarted(over.t, over.leagueId, over.teams);
    expect(await beforeDraftOf(over.t, over.leagueId)).toBeNull();
  });
});
