import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { ANN, BOB, actingAs, freshLeague } from "../../support/convex/leagues.harness";

// A letter from a team, as Mail lists it: the team's name, and its manager's display name to go
// under it (spec/25 S25.12; Craig, 10 Dec 2026, on #3130), both as they are now (S25.13).

test("S25.12: a team's letter carries its manager's display name as it is now", async () => {
  const { t, teams } = await freshLeague({ managers: [ANN, BOB] });
  await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: teams[0], name: "Kroos Control" });
  await (await actingAs(t, ANN)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
  const [newest] = await (await actingAs(t, BOB)).query(api.mail.mail.letters, {});
  expect(newest.sender).toEqual({ by: "team", name: "Kroos Control", manager: "Gaffer" });
});
