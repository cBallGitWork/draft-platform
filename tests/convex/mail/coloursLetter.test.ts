import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { pickColoursLetter } from "../../../convex/mail/letterWords";
import { LETTERS_SHOWN } from "../../../convex/mail/mailLimits";
import { actingAs, addManager, ANN, BOB, COMMISSIONER, freshLeague, TEAM_1, type TestConvex } from "../../support/convex/leagues.harness";

// "Pick your team's colours" (S12.33): in a manager's Needs you from the day he gets the team until
// he saves its colours, whichever he saves; nothing else waits on it.

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN] }));
});

const colourLetters = async (email: string) =>
  (await (await actingAs(t, email)).query(api.mail.mail.letters, { leagueId }))
    .filter(({ kind }) => kind === "colours")
    .map(({ subject, body, link, needsYou, read }) => ({ subject, body, link, needsYou, read }));
const coloursOf = (teamId: Id<"teams">) => t.run(async (ctx) => (await ctx.db.get("teams", teamId))!.colours!);
const savesColours = async (email: string, teamId: Id<"teams">) =>
  (await actingAs(t, email)).mutation(api.leagues.teamSettings.setColours, { teamId, colours: await coloursOf(teamId) });
const letter = (handedOn: boolean) => ({ ...pickColoursLetter(TEAM_1, handedOn), link: { to: "teamSettings" }, read: false });

test("S12.33: a new team's manager gets it alone, and it leaves Needs you once he saves, even the random ones", async () => {
  expect(await colourLetters(ANN)).toEqual([{ ...letter(false), needsYou: true }]);
  expect(await colourLetters(COMMISSIONER)).toEqual([]);

  await savesColours(ANN, annsTeam);
  expect(await colourLetters(ANN)).toEqual([{ ...letter(false), needsYou: false }]);
  // Changing them again asks for nothing.
  await savesColours(ANN, annsTeam);
  expect(await colourLetters(ANN)).toHaveLength(1);
});

test("S12.33: opening it doesn't clear it, and League home's Needs you holds it too", async () => {
  const ann = await actingAs(t, ANN);
  const [{ letterId }] = (await ann.query(api.mail.mail.letters, { leagueId })).filter(({ kind }) => kind === "colours");
  await ann.mutation(api.mail.mail.open, { letterId });

  expect((await colourLetters(ANN))[0]).toMatchObject({ needsYou: true, read: true });
  expect((await ann.query(api.mail.mail.latest, { leagueId }))!.needsYou.map((each) => each.letterId)).toEqual([letterId]);
});

test("S12.33: a team handed on asks its new manager, and not the one who left", async () => {
  await savesColours(ANN, annsTeam);
  await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
  await addManager(t, leagueId, BOB, annsTeam);

  expect(await colourLetters(BOB)).toEqual([{ ...letter(true), needsYou: true }]);
  expect((await colourLetters(ANN)).filter(({ needsYou }) => needsYou)).toEqual([]);
});

test("S12.33: a manager who left and came back has one waiting, not two", async () => {
  await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
  await addManager(t, leagueId, ANN, annsTeam);

  expect((await colourLetters(ANN)).map(({ needsYou }) => needsYou)).toEqual([true, false]);
});

test(`S12.33 S16.8: it stays in Home's Needs you under ${LETTERS_SHOWN + 1} newer letters, and goes once she saves`, async () => {
  const commissioner = await actingAs(t, COMMISSIONER);
  for (let each = 0; each <= LETTERS_SHOWN; each += 1) {
    await commissioner.mutation(api.mail.mail.writeToLeague, { leagueId, subject: `Letter ${each}`, body: "Hello" });
  }
  const ann = await actingAs(t, ANN);
  const waiting = async () => (await ann.query(api.mail.mail.latest, { leagueId }))!.needsYou.map(({ kind }) => kind);

  expect(await waiting()).toEqual(["colours"]);
  await savesColours(ANN, annsTeam);
  expect(await waiting()).toEqual([]);
});

test(`S12.33 S12.21: under ${LETTERS_SHOWN + 1} newer letters, the one Home and Continue name is on Mail's newest page too, after its own, and opens there`, async () => {
  const commissioner = await actingAs(t, COMMISSIONER);
  for (let each = 0; each <= LETTERS_SHOWN; each += 1) {
    await commissioner.mutation(api.mail.mail.writeToLeague, { leagueId, subject: `Letter ${each}`, body: "Hello" });
  }
  const ann = await actingAs(t, ANN);
  const [named] = (await ann.query(api.mail.mail.latest, { leagueId }))!.needsYou;
  const newest = await ann.query(api.mail.mail.letters, { leagueId });

  expect(newest.slice(LETTERS_SHOWN)).toEqual([named]);
  expect(named).toMatchObject({ ...letter(false), needsYou: true });
  // The page Older opens, under the newest page's own last letter, holds it in its place, once.
  const older = await ann.query(api.mail.mail.letters, { leagueId, before: newest[LETTERS_SHOWN - 1].letterId });
  expect(older.filter(({ letterId }) => letterId === named.letterId)).toHaveLength(1);

  await savesColours(ANN, annsTeam);
  expect(await ann.query(api.mail.mail.letters, { leagueId })).toHaveLength(LETTERS_SHOWN);
});
