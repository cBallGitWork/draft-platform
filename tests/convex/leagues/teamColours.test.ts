import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { TEAM_COLOURS_MOST } from "../../../convex/leagues/leagueLimits";
import { matchupColours, startingColours, TEAM_COLOURS, type TeamColour } from "../../../convex/shared/teamColours";
import { ADMIN, ANN, BOB, CAT, COMMISSIONER, accountOf, actingAs, addManager, adminCreatesLeague, addManagers, freshLeague, teamsIn, type TestConvex } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A team's colours (spec/12, Team colours; #2684): the palette, the random start, and setting them.

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
});

const coloursOf = async (teamId: Id<"teams">) => (await teamsIn(t, leagueId)).find((team) => team._id === teamId)?.colours;
const teamOn = (first: TeamColour) => ({ colours: [first, "white"] }) as Doc<"teams">;

describe("a matchup's two colours", () => {
  test("S12.27: two teams far enough apart each take their first colour, red v royal blue included", () => {
    expect(matchupColours(["red", "white"], ["royalBlue", "white"])).toEqual(["red", "royalBlue"]);
    expect(matchupColours(["red"], ["green"])).toEqual(["red", "green"]);
  });

  test("S12.27: the second team listed shows its second colour when its first is the same or of one family", () => {
    expect(matchupColours(["red", "white"], ["red", "black"])).toEqual(["red", "black"]);
    expect(matchupColours(["navy"], ["skyBlue", "yellow"])).toEqual(["navy", "yellow"]);
    expect(matchupColours(["white"], ["pink", "black"])).toEqual(["white", "black"]);
  });

  test("S12.27: when its second clashes too, it takes its first colour that doesn't", () => {
    expect(matchupColours(["red"], ["red", "maroon", "white"])).toEqual(["red", "white"]);
  });

  test("S12.27: with no colour that doesn't clash, such as two all-red teams, its half is the plate's", () => {
    expect(matchupColours(["red", "red"], ["red", "red"])).toEqual(["red", null]);
    expect(matchupColours(["grey"], ["black", "grey"])).toEqual(["grey", null]);
  });

  test("S12.27: a side with no colours stays on the plate", () => {
    expect(matchupColours(["red"], undefined)).toEqual(["red", null]);
    expect(matchupColours(undefined, ["red", "white"])).toEqual([null, "red"]);
  });
});

describe("the palette and the random start", () => {
  test("S12.32: the palette is 16 different colours", () => {
    expect(new Set(TEAM_COLOURS).size).toBe(16);
  });

  test("S12.33: a new team starts on two different colours from the palette", async () => {
    const [annsTeam] = await addManagers(t, leagueId, [ANN]);
    const [first, second, ...rest] = (await coloursOf(annsTeam)) ?? [];
    expect(TEAM_COLOURS).toContain(first);
    expect(TEAM_COLOURS).toContain(second);
    expect(first).not.toBe(second);
    expect(rest).toEqual([]);
  });

  test("S12.33: a new team's first colour is one no other team starts on, while one is free", () => {
    const teams = TEAM_COLOURS.slice(1).map(teamOn);
    for (const random of [0, 0.5, 0.999]) expect(startingColours(teams, () => random)[0]).toBe(TEAM_COLOURS[0]);
  });

  test("S12.33: with every colour taken, a new team's first colour may repeat one", () => {
    const [first, second] = startingColours(TEAM_COLOURS.map(teamOn), () => 0.999);
    expect(first).toBe(TEAM_COLOURS[15]);
    expect(second).not.toBe(first);
  });
});

describe("setting a team's colours", () => {
  let annsTeam: Id<"teams">;
  beforeEach(async () => {
    [annsTeam] = await addManagers(t, leagueId, [ANN, BOB]);
  });

  test("S12.32: its manager sets one, two or three, and the same colour may fill two", async () => {
    const ann = await actingAs(t, ANN);
    for (const colours of [["red"], ["red", "white"], ["red", "red", "black"]] satisfies TeamColour[][]) {
      await ann.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours });
      expect(await coloursOf(annsTeam)).toEqual(colours);
    }
  });

  test(`S12.32: none, or more than ${TEAM_COLOURS_MOST}, is refused`, async () => {
    const ann = await actingAs(t, ANN);
    await expectRefused(ann.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: [] }), refusals.colourCount);
    const four: TeamColour[] = ["red", "white", "black", "navy"];
    await expectRefused(ann.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: four }), refusals.colourCount);
  });

  test("S12.25: its page reads them, his own team's header and another manager's view of it alike", async () => {
    const colours: TeamColour[] = ["navy", "white", "red"];
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours });
    expect((await accountOf(t, ANN)).leagues).toMatchObject([{ leagueId, teamColours: colours }]);
    expect((await (await actingAs(t, BOB)).query(api.squads.otherSquad.ofTeam, { leagueId, teamId: annsTeam })).colours).toEqual(colours);
  });

  test("S12.32: a colour off the palette is refused", async () => {
    const before = await coloursOf(annsTeam);
    const offPalette = ["red", "lime"] as TeamColour[];
    await expect((await actingAs(t, ANN)).mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: offPalette })).rejects.toThrow(/lime/);
    expect(await coloursOf(annsTeam)).toEqual(before);
  });

  test("S12.33: a new team's random colours aren't chosen until saved, and saving them unchanged counts", async () => {
    const ann = await actingAs(t, ANN);
    const before = await ann.query(api.leagues.teamSettings.ofMyTeam, { leagueId });
    expect(before).toMatchObject({ teamId: annsTeam, coloursChosen: false, colours: await coloursOf(annsTeam) });
    await ann.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: before.colours });
    expect((await ann.query(api.leagues.teamSettings.ofMyTeam, { leagueId })).coloursChosen).toBe(true);
  });

  test("S12.33: the admin saving a team's colours leaves its manager still to pick them, and never undoes his picking", async () => {
    const [admin, ann] = [await actingAs(t, ADMIN), await actingAs(t, ANN)];
    const read = () => ann.query(api.leagues.teamSettings.ofMyTeam, { leagueId });
    await admin.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: ["navy"] });
    expect(await read()).toMatchObject({ colours: ["navy"], coloursChosen: false });
    await ann.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: ["navy"] });
    await admin.mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: ["red"] });
    expect(await read()).toMatchObject({ colours: ["red"], coloursChosen: true });
  });

  test("S12.33: a team handed to a new manager keeps its colours, and he is asked to choose them again", async () => {
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: ["navy", "white"] });
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await addManager(t, leagueId, CAT, annsTeam);
    expect(await (await actingAs(t, CAT)).query(api.leagues.teamSettings.ofMyTeam, { leagueId })).toMatchObject({ colours: ["navy", "white"], coloursChosen: false });
  });

  test("S12.32: the Settings tab reads its own name and the league's other teams' names", async () => {
    const settings = await (await actingAs(t, ANN)).query(api.leagues.teamSettings.ofMyTeam, { leagueId });
    const names = (await teamsIn(t, leagueId)).map((team) => team.name);
    expect([settings.name, ...settings.others.map(({ name }) => name)].sort()).toEqual(names.sort());
  });

  test("S12.32: another manager, or the commissioner, can't set them; the admin can", async () => {
    for (const email of [BOB, COMMISSIONER]) {
      await expectRefused((await actingAs(t, email)).mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: ["navy"] }), refusals.notManager);
    }
    await (await actingAs(t, ADMIN)).mutation(api.leagues.teamSettings.setColours, { teamId: annsTeam, colours: ["navy"] });
    expect(await coloursOf(annsTeam)).toEqual(["navy"]);
  });

  test("S12.32: the admin reads any team's to edit them, and its manager its own; nobody else, and only in its own league", async () => {
    const read = async (email: string, inLeague = leagueId) => (await actingAs(t, email)).query(api.leagues.teamSettings.ofTeam, { leagueId: inLeague, teamId: annsTeam });
    const settings = await (await actingAs(t, ANN)).query(api.leagues.teamSettings.ofMyTeam, { leagueId });
    for (const email of [ADMIN, ANN]) expect(await read(email)).toEqual(settings);
    for (const email of [BOB, COMMISSIONER]) await expectRefused(read(email), refusals.notManager);
    await expectRefused(read(ADMIN, await adminCreatesLeague(t, undefined, "Another league")), refusals.noTeam);
  });

  test("S12.27: they hold the other teams' colours, for the Preview's matchup", async () => {
    const { others } = await (await actingAs(t, ANN)).query(api.leagues.teamSettings.ofMyTeam, { leagueId });
    const teams = (await teamsIn(t, leagueId)).filter((team) => team._id !== annsTeam);
    expect(others).toEqual(teams.map(({ name, colours }) => ({ name, colours })));
  });
});
