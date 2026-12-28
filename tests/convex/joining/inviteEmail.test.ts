import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { adminByline } from "../../../convex/mail/letterWords";
import { asCommissioner, invite, lastEmailTo } from "../../support/convex/joining.harness";
import { ANN, BOB, COMMISSIONER, LEAGUE_NAME, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// Who an invite's email says sent it: the person invited is in neither the league nor the admin's
// seat, so they never see the sender's address (spec/02 S02.6, S13.19, S16.11).

let t: TestConvex;
let sent: SentEmail[];
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague());
});

test("S16.11 S13.19: an invite's email names the commissioner who sent it by display name, never by email", async () => {
  await (await asCommissioner(t)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
  await invite(t, leagueId, ANN);
  const text = lastEmailTo(sent, ANN).text;
  expect(text).toContain(`Gaffer has invited you to run a new team in ${LEAGUE_NAME}`);
  expect(text).not.toContain(COMMISSIONER);
});

test("S16.11: an invite's email from the admin names them as the admin, never by email", async () => {
  await (await actingAs(t, ADMIN)).mutation(api.joining.invites.send, { leagueId, email: BOB });
  await everyJobRuns(t);
  const text = lastEmailTo(sent, BOB).text;
  expect(text).toContain(`${adminByline} has invited you to run a new team in ${LEAGUE_NAME}`);
  expect(text).not.toContain(ADMIN);
});
