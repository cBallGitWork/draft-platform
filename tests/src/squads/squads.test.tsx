// A league's squads (#31; spec/15 Assigning players), as docs/design/approved/commissioner-squads:
// Commissioner > Squads, opened by whoever runs the league; pick a team to see its squad and the
// league's squad limits it breaks, pick a player to move or release him, and add a free agent.

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { playerCardPath } from "../../../src/playerCard/paths";
import { coCommissioned, commissioner, expectNotOffered, league, managerIn, openApp } from "../../support/src/shell.harness";
import { COMMISSIONER_SQUADS_PATH, HOME_PATH } from "../../../src/frame/menu";
import { commissionerMenuWords } from "../../../src/frame/words";
import { SQUAD_MOST, squadWithWarnings, teamPlayer, type SquadsData } from "../../support/src/squads.harness";
import { ARSENAL, CHELSEA, UNHELD } from "../../support/convex/footballRows.harness";
import { noneFoundWords, searchingWords, unheldNoticeWords, unheldPlayerWords } from "../../../src/shared/words";
import {
  addPlayerWords,
  emptySquadWords,
  foundListLabel,
  freeAgentWords,
  goneWords,
  loadingTeamWords,
  loadingWords,
  MANAGER_TITLE,
  moveToLabel,
  moveWords,
  noOtherTeamWords,
  noTeamsWords,
  onTeamWords,
  playerCardWords,
  releaseWords,
  SQUADS_TITLE,
  squadTableLabel,
  TEAMS_TITLE,
} from "../../../src/squads/words";

const PAGE = COMMISSIONER_SQUADS_PATH;
const saka = { playerId: 1001, name: "Saka", clubShortName: "ARS", gone: false };
const TWO_TEAMS: SquadsData = {
  squads: [squadWithWarnings("team-1", "Team 1", [saka]), squadWithWarnings("team-2", "Team 2", [], [{ kind: "underMinimum", players: 0, minimum: 11 }])],
  found: [
    // Found under the name he goes by, never his legal one (#5045).
    { playerId: 1001, name: "Bukayo Saka", fullName: "Bukayo Ayoyinka Temidayo Saka", teamName: "Team 1", released: false },
    { playerId: 2002, name: "Alexander Isak", fullName: "Alexander Isak", teamName: null, released: false },  ],
};
const openSquads = (data: SquadsData = TWO_TEAMS) => openApp(PAGE, commissioner, { squads: data });
const teams = async () => within(await screen.findByRole("table", { name: TEAMS_TITLE }));
const pickTeam = async (name: string) => userEvent.click((await teams()).getByRole("button", { name }));
const pickPlayer = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
const inPanel = (name: string) => within(screen.getByRole("region", { name }));
const adding = async () => within(await screen.findByRole("region", { name: addPlayerWords.title }));
const search = async (text: string) => userEvent.type((await adding()).getByRole("searchbox", { name: freeAgentWords }), text);
const found = (name: string) => within(screen.getByRole("list", { name: foundListLabel })).getByRole("button", { name });
const FREE_ISAK = `Alexander Isak ${freeAgentWords}`;

describe("reaching the squads", () => {
  it.each([
    ["the commissioner", commissioner],
    ["the co-commissioner", managerIn(coCommissioned)],
  ])("S12.18: %s opens them on Commissioner > Squads, as someone may have saved it", async (_, session) => {
    const app = openApp(PAGE, session);
    expect(await screen.findByRole("heading", { level: 1, name: commissionerMenuWords.commissioner })).toBeTruthy();
    expect(screen.getByRole("link", { name: commissionerMenuWords.squads, current: "page" })).toBeTruthy();
    expect(app.path()).toBe(PAGE);
    expect(app.squads.useSquads).toHaveBeenCalledWith(league.leagueId);
  });

  it("S12.18: a manager isn't offered them, and is sent Home if they go there", async () => {
    await expectNotOffered(SQUADS_TITLE, managerIn(league));
    const app = openApp(PAGE, managerIn(league));
    await waitFor(() => expect(app.path()).toBe(HOME_PATH));
  });
});

describe("the league's teams", () => {
  it("are listed with their managers and how many each holds, the first one open", async () => {
    openSquads({ squads: [TWO_TEAMS.squads![0], { ...TWO_TEAMS.squads![1], managerName: null, managerEmail: null }] });
    const rows = (await teams()).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(["Team 1Team 1's manager1", "Team 2No manager0"]);
    expect((await teams()).getByRole("button", { name: "Team 1", pressed: true })).toBeTruthy();
  });

  it("open one at a time, closing the player open on the last", async () => {
    openSquads();
    await pickPlayer("Saka ARS");
    expect(screen.getByRole("region", { name: "Saka" })).toBeTruthy();
    await pickTeam("Team 2");
    expect(screen.queryByRole("region", { name: "Saka" })).toBeNull();
    expect(inPanel("Team 2").getByText(emptySquadWords)).toBeTruthy();
  });
});

describe("each team's squad", () => {
  it("lists each player's positions, club, next match and season points, under how many of the most it holds", async () => {
    const palmer = { playerId: 1002, name: "Palmer", clubShortName: "CHE", gone: false };
    openSquads({
      squads: [squadWithWarnings("team-1", "Team 1", [saka, palmer])],
      players: [teamPlayer(palmer, { positions: ["CAM", "W"], next: { opponent: ARSENAL, home: false }, seasonPoints: 63 }), teamPlayer(saka, { positions: ["W"], next: { opponent: CHELSEA, home: true } })],
    });
    const rows = within(await screen.findByRole("table", { name: squadTableLabel("Team 1") })).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(["AMWPalmer CHEARS (A)63", "WSaka ARSCHE (H)–"]);
    expect(inPanel("Team 1").getByText(`of ${SQUAD_MOST}`, { exact: false }).textContent).toBe(`2 of ${SQUAD_MOST}`);
  });

  it("lists its players, says one who has left is not available, and warns of a limit it breaks", async () => {
    openSquads({ squads: [squadWithWarnings("team-1", "Team 1", [saka, { playerId: 5, name: "Gone", clubShortName: "BRE", gone: true }]), ...TWO_TEAMS.squads!.slice(1)] });

    expect(within(await screen.findByRole("table", { name: squadTableLabel("Team 1") })).getByText(goneWords)).toBeTruthy();
    await pickTeam("Team 2");
    expect(inPanel("Team 2").getByRole("status").textContent).toBe("0 players. The league needs at least 11.");
  });

  it("warns of an area short of the league's minimum, naming the area (#317)", async () => {
    openSquads({ squads: [squadWithWarnings("team-1", "Team 1", [saka], [{ kind: "underAreaMinimum", area: "defensiveMidfield", players: 1, minimum: 2 }])] });

    const team1 = await screen.findByRole("region", { name: "Team 1" });
    expect(within(team1).getByRole("status").textContent).toBe("Defensive midfield: 1 short. The league needs at least 2.");
  });

  it("keeps a row whose player the football sync doesn't hold, saying his code, under a notice, and every other squad (#323)", async () => {
    openSquads({ squads: [squadWithWarnings("team-1", "Team 1", [saka], [], [UNHELD]), ...TWO_TEAMS.squads!.slice(1)] });

    const team1 = within(await screen.findByRole("region", { name: "Team 1" }));
    expect(team1.getByText(`of ${SQUAD_MOST}`, { exact: false }).textContent).toBe(`2 of ${SQUAD_MOST}`);
    expect(team1.getAllByRole("row").slice(1).map((row) => row.textContent)).toEqual([expect.stringContaining("Saka"), unheldPlayerWords(UNHELD)]);
    // Only Saka can be opened: there's no player to release in the other row.
    expect(team1.getAllByRole("button").map((button) => button.textContent)).toEqual(["Saka ARS"]);
    expect(screen.getByText(unheldNoticeWords)).toBeTruthy();
    expect((await teams()).getByRole("button", { name: "Team 2" })).toBeTruthy();
  });

  it("shows no notice of missing football data while every player is held", async () => {
    openSquads();
    await screen.findByRole("region", { name: "Team 1" });
    expect(screen.queryByText(unheldNoticeWords)).toBeNull();
  });
});

describe("the player picked", () => {
  it("is released once asked first", async () => {
    const app = openSquads();
    await pickPlayer("Saka ARS");
    await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.button }));
    expect(inPanel("Saka").getByText(releaseWords.confirm("Saka", "Team 1"))).toBeTruthy();
    expect(app.squads.release).not.toHaveBeenCalled();

    await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.yes }));
    expect(app.squads.release).toHaveBeenCalledExactlyOnceWith(league.leagueId, saka.playerId);
    expect(screen.queryByRole("region", { name: "Saka" })).toBeNull();
  });

  it("S15.20: a refused release brings Release back beside the problem, with no question still up", async () => {
    const app = openSquads();
    app.squads.release.mockResolvedValueOnce("Squads can't be changed while the draft is live.");
    await pickPlayer("Saka ARS");
    await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.button }));
    await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.yes }));
    expect((await inPanel("Saka").findByRole("alert")).textContent).toBe("Squads can't be changed while the draft is live.");
    expect(inPanel("Saka").getByRole("button", { name: releaseWords.button })).toBeTruthy();
    expect(inPanel("Saka").queryByText(releaseWords.confirm("Saka", "Team 1"))).toBeNull();
  });

  it("is kept when the answer is no", async () => {
    const app = openSquads();
    await pickPlayer("Saka ARS");
    await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.button }));
    await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.no }));
    expect(app.squads.release).not.toHaveBeenCalled();
    expect(inPanel("Saka").getByRole("button", { name: releaseWords.button })).toBeTruthy();
  });

  it("moves to another team, never offered the one he's on", async () => {
    const app = openSquads();
    await pickPlayer("Saka ARS");
    const choices = within(inPanel("Saka").getByRole("combobox", { name: moveToLabel })).getAllByRole("option").map((option) => option.textContent);
    expect(choices).toEqual(["Team 2"]);
    await userEvent.click(inPanel("Saka").getByRole("button", { name: moveWords }));

    expect(app.squads.move).toHaveBeenCalledExactlyOnceWith(league.leagueId, saka.playerId, "team-2");
  });

  it("on the league's only team has no other to move to", async () => {
    openSquads({ squads: TWO_TEAMS.squads!.slice(0, 1) });
    await pickPlayer("Saka ARS");
    expect(inPanel("Saka").getByText(noOtherTeamWords)).toBeTruthy();
    expect(inPanel("Saka").queryByRole("button", { name: moveWords })).toBeNull();
  });

  it("stays open, saying why, when the change is refused", async () => {
    const app = openSquads();
    app.squads.move.mockResolvedValueOnce("Squads can't be changed while the draft is live.");
    await pickPlayer("Saka ARS");
    await userEvent.click(inPanel("Saka").getByRole("button", { name: moveWords }));
    expect((await inPanel("Saka").findByRole("alert")).textContent).toBe("Squads can't be changed while the draft is live.");
  });

  it("opens his card from his name", async () => {
    openSquads();
    await pickPlayer("Saka ARS");
    expect(inPanel("Saka").getByRole("link", { name: "Saka" }).getAttribute("href")).toBe(playerCardPath(league.leagueId, saka.playerId));
  });
});

describe("finding a player", () => {
  it("puts a free agent on the team open", async () => {
    const app = openSquads();
    await pickTeam("Team 2");
    await search("Isak");
    await userEvent.click(found(FREE_ISAK));
    await userEvent.click(screen.getByRole("button", { name: addPlayerWords.add("Team 2") }));

    expect(app.squads.assign).toHaveBeenCalledExactlyOnceWith(league.leagueId, 2002, "team-2");
  });

  it("adds nobody until one is picked, and goes to the box to find him", async () => {
    const app = openSquads();
    await userEvent.click(await screen.findByRole("button", { name: addPlayerWords.add("Team 1") }));
    expect(app.squads.assign).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: freeAgentWords }));
  });

  it("opens one already on a team there, to be moved or released", async () => {
    const app = openSquads();
    await pickTeam("Team 2");
    await search("Saka");
    await userEvent.click(found(`Bukayo Saka ${onTeamWords("Team 1")}`));

    expect((await teams()).getByRole("button", { name: "Team 1", pressed: true })).toBeTruthy();
    expect(inPanel("Saka").getByRole("button", { name: moveWords })).toBeTruthy();
    // The pressed row went with the last team, so the focus is on this one's squad, not lost.
    expect(document.activeElement?.contains(screen.getByRole("region", { name: "Team 1" }))).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(app.squads.assign).not.toHaveBeenCalled();
  });

  it("links each one found to his card", async () => {
    openSquads();
    await search("Isak");
    expect(screen.getByRole("link", { name: `${playerCardWords}, Alexander Isak` }).getAttribute("href")).toBe(playerCardPath(league.leagueId, 2002));
  });

  it("says so when nobody matches", async () => {
    openSquads({ ...TWO_TEAMS, found: [] });
    await search("Nobody");
    expect(await screen.findByText(noneFoundWords)).toBeTruthy();
  });

  it("shows why a change was refused", async () => {
    const app = openSquads();
    app.squads.assign.mockResolvedValueOnce("Isak is already on Team 1. Move him instead.");
    await search("Isak");
    await userEvent.click(found(FREE_ISAK));
    await userEvent.click(screen.getByRole("button", { name: addPlayerWords.add("Team 1") }));

    expect((await screen.findByRole("alert")).textContent).toBe("Isak is already on Team 1. Move him instead.");
  });

  it("a second, impatient press on Add adds nobody else and moves nobody", async () => {
    const app = openSquads();
    app.squads.assign.mockImplementation(async () => {
      app.squads.nowFinds([{ playerId: 2002, name: "Alexander Isak", fullName: "Alexander Isak", teamName: "Team 1", released: false }]);
      return null;
    });
    await search("Isak");
    await userEvent.click(found(FREE_ISAK));
    const press = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: addPlayerWords.add("Team 1") })));
    await press();
    await press();
    expect(app.squads.assign).toHaveBeenCalledExactlyOnceWith(league.leagueId, 2002, "team-1");
    expect(app.squads.move).not.toHaveBeenCalled();
  });
});

describe("with no team to offer", () => {
  it("says the league has no teams yet, and offers nobody to add", async () => {
    openSquads({ ...TWO_TEAMS, squads: [] });
    expect(await screen.findByText(noTeamsWords)).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("region", { name: MANAGER_TITLE })).toBeNull();
  });
});

describe("while the server answers", () => {
  it("says the squads are loading, to screen readers too", async () => {
    openSquads({ loading: true });
    await screen.findByRole("heading", { level: 1, name: commissionerMenuWords.commissioner });
    expect(screen.getByRole("status").textContent).toBe(loadingWords);
  });

  it("says the picked team's squad is loading, under its name", async () => {
    openSquads({ ...TWO_TEAMS, loadingTeam: true });
    await screen.findByRole("region", { name: "Team 1" });
    expect(inPanel("Team 1").getByRole("status").textContent).toBe(loadingTeamWords);
  });

  it("says a search is under way, to screen readers too", async () => {
    openSquads({ ...TWO_TEAMS, searching: true });
    await search("Isak");
    expect((await adding()).getByRole("status").textContent).toBe(searchingWords);
  });
});
