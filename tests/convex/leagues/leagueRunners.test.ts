import { describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import {
  ADMIN,
  actingAs,
  ANN,
  BOB,
  CAT,
  COMMISSIONER,
  CO_COMMISSIONER,
  addManager,
  freshLeague,
  noCommissionerLeague,
  TEAM_1,
  TEAM_2,
  TEAM_3,
  type TestConvex,
} from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// Who runs a league and its managers in the order they joined, for the League tab (#3727, #1975).

const runners = async (t: TestConvex, leagueId: Id<"leagues">, email = COMMISSIONER) =>
  (await actingAs(t, email)).query(api.leagues.leagueRunners.runners, { leagueId });

describe("who runs a league, and its managers", () => {
  test("S01.5 the commissioner and co-commissioner by display name, and the managers with their teams in the order they joined", async () => {
    const { t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] });
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await (await actingAs(t, BOB)).mutation(api.signIn.displayName.change, { name: "Bobby" });
    vi.advanceTimersByTime(1000);
    // Ann leaves and Cat takes her team: Cat joined last, though her team was made first.
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    await addManager(t, leagueId, CAT, teams[0]);
    const third = await addManager(t, leagueId, ANN);

    expect(await runners(t, leagueId)).toEqual({
      commissioner: { email: COMMISSIONER, name: "commish" },
      coCommissioner: { email: CO_COMMISSIONER, name: "co" },
      setUpBy: null,
      managers: [
        { email: BOB, name: "Bobby", teamId: teams[1], teamName: TEAM_2 },
        { email: CAT, name: "cat", teamId: teams[0], teamName: TEAM_1 },
        { email: ANN, name: "ann", teamId: third, teamName: TEAM_3 },
      ],
    });
  });

  test("S01.5 the co-commissioner and the admin read it too; a manager is refused", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN] });
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    for (const email of [CO_COMMISSIONER, ADMIN]) expect((await runners(t, leagueId, email)).managers).toHaveLength(1);
    await expectRefused(runners(t, leagueId, ANN), refusals.notRunner);
  });

  test("S01.13 in a league with no commissioner, whoever runs it until its draft, who reads it", async () => {
    const { t, leagueId } = await noCommissionerLeague();
    const read = await runners(t, leagueId, ANN);
    expect(read).toMatchObject({ commissioner: null, coCommissioner: null, setUpBy: { email: ANN, name: "ann" } });
    expect(read.managers.map(({ email }) => email)).toEqual([ANN, BOB, CAT]);
    await expectRefused(runners(t, leagueId, BOB), refusals.notRunner);
  });
});
