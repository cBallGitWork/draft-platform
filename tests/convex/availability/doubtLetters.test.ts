// Mail's injury doubts (spec/16 S16.5): a letter to a player's manager, and to whoever meets that
// team next, as he goes from able to play to doubtful or out, by the feed or the admin.

import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { doubtLetter } from "../../../convex/availability/doubtLetterWords";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ARSENAL, insertClubs, SAKA } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { deletes } from "../../support/convex/leagueDeletion.harness";
import { ADMIN, ANN, BOB, CAT, DAN, freshLeague, TEAM_1, type TestConvex } from "../../support/convex/leagues.harness";
import { NEXT } from "../../support/convex/lineupSquad.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { elapse } from "../../support/convex/test.harness";

const { positions: _positions, ...HIM } = SAKA;
const FIT = { ...HIM, availability: "available" as const, availabilityReason: "" };
const HAMSTRING = { ...HIM, availability: "out" as const, availabilityReason: "Hamstring Injury - Expected back 22 Nov", sidelineKind: "injury" as const };
const KNOCK = { ...HIM, availability: "doubtful" as const, availabilityReason: "Knock", sidelineKind: "injury" as const };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  let teams;
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB, CAT, DAN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  annsTeam = teams[0];
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId: SAKA.playerId });
  });
  await feedSends(FIT);
});

/** The six-hourly sync's write of him, and the letters it schedules. */
async function feedSends(row: typeof FIT | typeof HAMSTRING | typeof KNOCK) {
  await t.mutation(internal.football.matches.footballRows.upsertPlayers, { competition: PREMIER_LEAGUE, rows: [row] });
  await elapse(t, 0);
}

async function adminSets(set: { availability: "out" | "doubtful" | "available" | null; sidelineKind?: "injury" | "suspension" }) {
  await (await asAdmin(t)).mutation(api.availability.availability.set, { playerId: SAKA.playerId, ...set });
  await elapse(t, 0);
}

const doubtsTo = (email: string) =>
  t.run(async (ctx) =>
    (await ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", email)).collect())
      .filter(({ kind }) => kind === "doubt")
      .map(({ subject, body, link, sender }) => ({ subject, body, link, sender })),
  );

/** The one manager who meets Ann's team in NEXT, by the league's own draw. */
async function meetsAnnNext(): Promise<{ email: string; teamId: Id<"teams"> }> {
  const got: string[] = [];
  for (const email of [BOB, CAT, DAN]) if ((await doubtsTo(email)).length > 0) got.push(email);
  expect(got).toHaveLength(1);
  const team = await t.run(async (ctx) => (await ctx.db.query("teams").collect()).find(({ managerEmail }) => managerEmail === got[0]));
  return { email: got[0], teamId: team!._id };
}

test("S16.5, S16.13: a player newly out is told to his manager and to whoever meets his team next, from the league", async () => {
  await feedSends(HAMSTRING);

  expect(await doubtsTo(ANN)).toEqual([{ subject: "Saka is out: Hamstring Injury", body: "Expected back 22 Nov.", link: { to: "tactics" }, sender: undefined }]);
  const { email, teamId } = await meetsAnnNext();
  expect(await doubtsTo(email)).toEqual([
    {
      subject: `${TEAM_1}'s Saka is out: Hamstring Injury`,
      body: `Expected back 22 Nov. You play ${TEAM_1} in gameweek ${NEXT}.`,
      link: { to: "matchup", teamId, gameweek: NEXT },
      sender: undefined,
    },
  ]);
});

test("S16.5, S16.20: he is told of once while he stays out, and again once fit and hurt again", async () => {
  await feedSends(HAMSTRING);
  await feedSends({ ...HAMSTRING, availabilityReason: "Hamstring Injury - Expected back 29 Nov" });
  expect(await doubtsTo(ANN)).toHaveLength(1);

  await feedSends(FIT);
  expect(await doubtsTo(ANN)).toHaveLength(1);
  await feedSends(HAMSTRING);
  expect(await doubtsTo(ANN)).toHaveLength(2);
});

test("S16.5: the admin marking him tells them too, by his pick, and the feed under it tells nobody again", async () => {
  await adminSets({ availability: "out", sidelineKind: "suspension" });
  expect(await doubtsTo(ANN)).toMatchObject([{ subject: "Saka is suspended", body: "No return date yet." }]); // one-home-ok: pins the exact words a manager reads

  await feedSends(HAMSTRING);
  await adminSets({ availability: "doubtful" });
  expect(await doubtsTo(ANN)).toHaveLength(1);
});

test("S16.19: a doubt who is then ruled out is told of again, and not once more as a doubt", async () => {
  await adminSets({ availability: "doubtful" });
  await adminSets({ availability: "out", sidelineKind: "injury" });
  expect(await doubtsTo(ANN)).toMatchObject([{ subject: "Saka is doubtful" }, { subject: "Saka is injured" }]);

  await adminSets({ availability: "doubtful" });
  expect(await doubtsTo(ANN)).toHaveLength(2);
});

test("S16.19: a doubt the feed then has out is told of again, and not once more as a doubt", async () => {
  await feedSends(KNOCK);
  await feedSends(HAMSTRING);
  expect(await doubtsTo(ANN)).toMatchObject([{ subject: "Saka is doubtful: Knock" }, { subject: "Saka is out: Hamstring Injury" }]);

  await feedSends(KNOCK);
  expect(await doubtsTo(ANN)).toHaveLength(2);
});

test("S16.5: clearing the admin's available over a feed that has him out tells them", async () => {
  await adminSets({ availability: "available" });
  await feedSends(HAMSTRING);
  expect(await doubtsTo(ANN)).toEqual([]);

  await adminSets({ availability: null });
  expect(await doubtsTo(ANN)).toHaveLength(1);
});

test("a player nobody owns, or in a league being deleted, is told to nobody", async () => {
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", row._id);
  });
  await feedSends(HAMSTRING);
  expect(await doubtsTo(ANN)).toEqual([]);

  await feedSends(FIT);
  await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerId: SAKA.playerId }));
  await deletes(t, ADMIN, leagueId);
  await feedSends(HAMSTRING);
  expect(await doubtsTo(ANN)).toEqual([]);
});

test("S16.5: a doubt with no reason names the gameweek he may miss", () => {
  expect(doubtLetter({ playerName: "Saka", availability: "doubtful", reason: null, setKind: null }, NEXT, null)).toEqual({
    subject: "Saka is doubtful",
    body: `He's a doubt for gameweek ${NEXT}.`, // one-home-ok: pins the exact words a manager reads
  });
  const theirs = (gameweek: number) => doubtLetter({ playerName: "Saka", availability: "doubtful", reason: null, setKind: null }, NEXT, { teamName: TEAM_1, gameweek }).body;
  expect(theirs(NEXT)).toBe(`You play ${TEAM_1} in gameweek ${NEXT}.`);
  expect(theirs(NEXT + 1)).toBe(`He's a doubt for gameweek ${NEXT}. You play ${TEAM_1} in gameweek ${NEXT + 1}.`); // one-home-ok: pins the exact words a manager reads
});
