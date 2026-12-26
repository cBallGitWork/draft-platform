// Another team's squad, read-only (#1027; Craig, 9 Nov 2026: "a read-only page of that team, its
// Squad table (players, positions, club, season points), with nothing changeable and no tactics
// shown"), opened from its name as a player's owner on his card.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { ERROR_PAGE_TITLE, readFailedWords } from "../../../src/frame/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { otherTeamPath } from "../../../src/myTeam/paths";
import type { OtherSquad } from "../../../src/myTeam/seam";
import { goneWords, otherSquadEmptyWords, otherSquadLoadingWords, squadTableLabel } from "../../../src/myTeam/squad/words";
import { pitchLabel, selectionTableLabel } from "../../../src/myTeam/tactics/words";
import { awardLong, awardsHead, awardWords, moreAwardsWords } from "../../../src/myTeam/words";
import { playerCardPath } from "../../../src/playerCard/paths";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";
import { HELD, RICE, SAKA, SAKA_POTATOES } from "../../support/src/playerCardScreen.harness";
import type { MyTeamData } from "../../support/src/myTeam.harness";
import { league, manager, managerIn, miniBeta, openApp } from "../../support/src/shell.harness";
import { silenceConsoleError } from "../../support/convex/test.harness";
import { drawn, teamPaintShown, wordsInk } from "../../support/src/teamPaint";
import { INKS } from "../../../convex/football/clubs/clubColours";

const POTATOES: OtherSquad = {
  teamName: "Saka Potatoes",
  colours: [],
  players: [
    { playerId: 2001, name: "Palmer", fullName: "Cole Palmer", positions: ["CAM", "W"], club: CHELSEA, gone: false, seasonPoints: 41.5 },
    { playerId: SAKA.playerId, name: "Saka", fullName: "Bukayo Saka", positions: ["W"], club: ARSENAL, gone: true, seasonPoints: null },
  ],
  awards: [],
};

const openTeam = (myTeam: MyTeamData = { otherSquad: POTATOES }) => openApp(otherTeamPath(league.leagueId, SAKA_POTATOES), manager, { myTeam, playerCard: HELD });
const table = async () => within(await screen.findByRole("table", { name: squadTableLabel(POTATOES.teamName) }));

describe("from the card", () => {
  it("the owner's name opens his team's squad", async () => {
    const app = openApp(playerCardPath(league.leagueId, SAKA.playerId), manager, { myTeam: { otherSquad: POTATOES }, playerCard: HELD });
    await userEvent.click(await screen.findByRole("link", { name: "Saka Potatoes" }));

    expect(await screen.findByRole("heading", { level: 1, name: POTATOES.teamName })).toBeTruthy();
    expect(app.path()).toBe(otherTeamPath(league.leagueId, SAKA_POTATOES));
    expect(app.myTeam.useOtherSquad.mock.lastCall).toEqual([league.leagueId, SAKA_POTATOES]);
  });

  it("a free agent's says so, and opens nothing", async () => {
    openApp(playerCardPath(league.leagueId, RICE.playerId), manager, { playerCard: HELD });
    const head = within(await screen.findByRole("region", { name: RICE.fullName }));
    expect(head.getByText("Free agent").closest("a")).toBeNull();
  });
});

describe("the page", () => {
  it("lists each player with his positions, club and season points, and nothing to change", async () => {
    openTeam();
    const rows = (await table()).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))).toEqual([
      ["AM W", "41.5"],
      ["W", "–"],
    ]);
    expect(within(rows[0]).getByRole("rowheader").textContent).toContain("CHE");
    expect(within(rows[1]).getByRole("rowheader").textContent).toContain(goneWords);
    const page = within(screen.getByRole("main"));
    expect(page.queryByRole("button")).toBeNull();
    expect(page.queryByRole("combobox")).toBeNull();
  });

  it("TC-061 (S12.35): shows no tactics, and no move, preset or plan control", async () => {
    openTeam();
    await table();
    const page = within(screen.getByRole("main"));
    expect(page.queryByRole("group", { name: pitchLabel })).toBeNull();
    expect(page.queryByRole("table", { name: selectionTableLabel })).toBeNull();
    expect(page.queryByRole("button")).toBeNull();
    expect(page.queryByRole("link", { name: /tactics/i })).toBeNull();
  });

  it("a player's name opens his card", async () => {
    const app = openTeam();
    await userEvent.click(await screen.findByRole("link", { name: "Palmer" }));
    expect(app.path()).toBe(playerCardPath(league.leagueId, 2001));
  });

  it("says so while the squad loads", async () => {
    openTeam({ loading: true });
    expect((await screen.findByRole("status")).textContent).toBe(otherSquadLoadingWords);
  });

  it("says so when the squad is empty", async () => {
    openTeam({ otherSquad: { teamName: "Team 2", colours: [], players: [], awards: [] } });
    expect(await screen.findByText(otherSquadEmptyWords)).toBeTruthy();
  });

  it("UI-059 (spec/12 The frame: the plain-words error page): a team the server refuses shows the error page, never a blank one", async () => {
    silenceConsoleError();
    const app = openTeam();
    app.myTeam.useOtherSquad.mockImplementation(() => {
      throw new ConvexError("That team isn't in this league.");
    });
    expect(await screen.findByRole("heading", { level: 1, name: ERROR_PAGE_TITLE })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(readFailedWords);
  });

  it("S09.8 lists the awards the team has won, each with its year on hover", async () => {
    openTeam({ otherSquad: { ...POTATOES, awards: ["2026-10", "2027-01"] } });
    await table();
    const awards = screen.getByText(awardsHead).nextElementSibling!;
    const each = [...awards.firstElementChild!.children];
    expect(each.map((award) => award.textContent)).toEqual([awardWords("2026-10"), awardWords("2027-01")]);
    expect(each[0].getAttribute("title")).toBe(awardLong("2026-10"));
    // The spec's own words (S09.8): the month short, its year on the hover.
    expect([awardWords("2026-10"), awardLong("2027-01")]).toEqual(["Manager of the Month, Oct", "Manager of the Month, January 2027"]); // one-home-ok: S09.8's wording, pinned
  });

  it("S09.8 a team that has won nothing shows no awards", async () => {
    openTeam();
    await table();
    expect(screen.queryByText(awardsHead)).toBeNull();
  });

  it("S12.25 S12.32 its header takes its dark first colour, inked light, over a stripe of its second and third", async () => {
    openTeam({ otherSquad: { ...POTATOES, colours: ["navy", "white", "red"] } });
    await table();
    expect(teamPaintShown()).toEqual({ header: drawn("navy"), plated: false, ink: INKS.light, stripe: [drawn("white"), drawn("red")] });
  });

  it("S12.25 S12.32 a light single colour inks its header dark and fills its stripe", async () => {
    openTeam({ otherSquad: { ...POTATOES, colours: ["yellow"] } });
    await table();
    expect(teamPaintShown()).toEqual({ header: drawn("yellow"), plated: false, ink: INKS.dark, stripe: [drawn("yellow")] });
  });

  it("S12.25 on a light first colour, its awards are in dark ink too, their head and \"and 1 more\" with them", async () => {
    openTeam({ otherSquad: { ...POTATOES, colours: ["yellow"], awards: ["2026-08", "2026-09", "2026-10", "2026-11"] } });
    await table();
    const words = wordsInk(screen.getByRole("heading", { level: 1 }).parentElement!);
    expect(words.map(({ words }) => words)).toEqual(expect.arrayContaining([awardsHead, moreAwardsWords(1)]));
    expect(words.filter(({ ink }) => ink !== INKS.dark)).toEqual([]);
  });

  it("S12.25 a team holding no colours keeps the plate's, with no stripe", async () => {
    openTeam();
    await table();
    expect(teamPaintShown()).toMatchObject({ plated: true, stripe: null });
  });

  it("someone not in the league is sent to their leagues", async () => {
    const app = openApp(otherTeamPath(league.leagueId, SAKA_POTATOES), managerIn(miniBeta), { myTeam: { otherSquad: POTATOES } });
    await screen.findByRole("heading", { level: 1 });
    expect(app.path()).toBe(LEAGUES_PATH);
  });
});
