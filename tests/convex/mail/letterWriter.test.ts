import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { startingName } from "../../../convex/mail/letterWords";
import { ANN, COMMISSIONER, actingAs, addManagers, freshLeague } from "../../support/convex/leagues.harness";

// Who a letter to the league is from, as Mail lists it: the writer's display name, and the team they
// manage in its league, the name going under the team's (spec/25 S25.12).

test("S25.12: a letter from a writer who manages a team in its league carries that team's name as it is now; with none, no team", async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN] });
  const commissioner = await actingAs(t, COMMISSIONER);
  await commissioner.mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Draft night", body: "Friday at eight." });
  const annsMail = async () => (await (await actingAs(t, ANN)).query(api.mail.mail.letters, {})).find((letter) => letter.subject === "Draft night");
  expect(await annsMail()).toMatchObject({ subject: "Draft night", from: startingName(COMMISSIONER), fromTeam: null });

  const [teamId] = await addManagers(t, leagueId, [COMMISSIONER]);
  await t.run((ctx) => ctx.db.patch("teams", teamId, { name: "Kroos Control" }));
  expect(await annsMail()).toMatchObject({ subject: "Draft night", from: startingName(COMMISSIONER), fromTeam: "Kroos Control" });
});
