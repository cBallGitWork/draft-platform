import { expect, test } from "vitest";
import type { Doc } from "../../../convex/_generated/dataModel";
import { eachTeam } from "../../../convex/shared/leagueJobFailures";
import { GAMEWEEK } from "../../support/convex/deadlineRecorder.harness";
import { silenceConsoleError } from "../../support/convex/test.harness";

// A league job's step for each team: one team that throws is logged and named for the admin's
// email, and never stops the others (S15.15). The email itself: admin/leagueJobEmails.test.ts.

const teams = ["Ann's XI", "Bob's XI", "Cat's XI"].map((name, i) => ({ _id: `team${i}`, name }) as unknown as Doc<"teams">);

test("S15.15: a team whose step throws is logged and named for the admin, and the teams after it still run", async () => {
  const logged = silenceConsoleError();
  const ran: string[] = [];

  const failures = await eachTeam(GAMEWEEK, teams, (team) => `${team.name}'s step failed`, async (team) => {
    ran.push(team.name);
    if (team.name === "Bob's XI") throw new Error("lineup unreadable");
  });

  expect(ran).toEqual(["Ann's XI", "Bob's XI", "Cat's XI"]);
  expect(failures).toEqual([`Gameweek ${GAMEWEEK}, Bob's XI: lineup unreadable`]);
  expect(logged.mock.calls).toEqual([["Bob's XI's step failed: lineup unreadable"]]);
});

test("S15.15: with every team's step done, there is nothing to tell the admin", async () => {
  expect(await eachTeam(GAMEWEEK, teams, ({ name }) => name, async () => {})).toEqual([]);
});
