// A league's squads (#31; spec/15 Assigning players): reached from "Your leagues" by whoever runs
// the league; find a player and put him on a team, move or release him; each team's squad and the
// league's squad limits it breaks.

import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JUST_CHANGED_MS } from "../../../src/shared/useJustChanged";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { adminSeeing, coCommissioned, commissioner, expectNotOffered, expectSentToLeagues, league, managerIn, openApp, withNoPart } from "../../support/src/shell.harness";
import { squadsPath } from "../../../src/squads/paths";
import type { SquadsData } from "../../support/src/squads.harness";
import { squadWithWarnings } from "../../support/src/squads.harness";
import { UNHELD } from "../../support/convex/footballRows.harness";
import { descriptionOf } from "../../support/src/describedBy";
import { findLabel, findTitle, foundListLabel, noneFoundWords, searchingWords, unheldNoticeWords, unheldPlayerWords } from "../../../src/shared/words";
import {
  assignLabel,
  findHint,
  goneWords,
  loadingWords,
  moveLabel,
  noOtherTeamWords,
  noTeamsWords,
  noTeamToPutOnWords,
  releaseLabel,
  SQUADS_TITLE,
  teamChoiceLabel,
} from "../../../src/squads/words";

const PAGE = squadsPath(league.leagueId);
const saka = { code: 1001, name: "Saka", clubShortName: "ARS", gone: false };
const TWO_TEAMS: SquadsData = {
  squads: [squadWithWarnings("team-1", "Team 1", [saka]), squadWithWarnings("team-2", "Team 2", [], [{ kind: "underMinimum", players: 0, minimum: 11 }])],
  found: [
    { code: 1001, name: "Saka", fullName: "Bukayo Saka", teamName: "Team 1" },
    { code: 2002, name: "Isak", fullName: "Alexander Isak", teamName: null },
  ],
};
const openSquads = (data: SquadsData = TWO_TEAMS) => openApp(PAGE, commissioner, { squads: data });
const search = async (text: string) => userEvent.type(await screen.findByRole("searchbox", { name: findLabel }), text);
const foundRow = (name: string) => within(screen.getByRole("list", { name: foundListLabel })).getByText(name).closest("li")!;

describe("reaching the squads", () => {
  it.each([
    ["the commissioner", commissioner],
    ["the co-commissioner", managerIn(coCommissioned)],
    ["the admin, with no part in the league", adminSeeing(withNoPart(league))],
  ])("%s opens them from the league's row on Your leagues", async (_, session) => {
    const app = openApp(LEAGUES_PATH, session);
    await userEvent.click(await screen.findByRole("link", { name: SQUADS_TITLE }));

    expect(await screen.findByRole("heading", { level: 1, name: SQUADS_TITLE })).toBeTruthy();
    expect(app.path()).toBe(PAGE);
    expect(app.squads.useSquads).toHaveBeenCalledWith(league.leagueId);
  });

  it("a manager isn't offered them, and is sent back to Your leagues if they go there", async () => {
    await expectNotOffered(SQUADS_TITLE, managerIn(league));
    await expectSentToLeagues(PAGE, managerIn(league));
  });
});

describe("each team's squad", () => {
  it("lists its players, says one who has left is not available, and warns of a limit it breaks", async () => {
    openSquads({ squads: [squadWithWarnings("team-1", "Team 1", [saka, { code: 5, name: "Gone", clubShortName: "BRE", gone: true }]), ...TWO_TEAMS.squads!.slice(1)] });

    const team1 = await screen.findByRole("region", { name: "Team 1" });
    expect(within(team1).getByText("2 players")).toBeTruthy();
    expect(within(team1).getByText(goneWords)).toBeTruthy();
    const team2 = screen.getByRole("region", { name: "Team 2" });
    expect(within(team2).getByRole("status").textContent).toBe("0 players. The league needs at least 11.");
  });

  it("warns of an area short of the league's minimum, naming the area (#317)", async () => {
    openSquads({ squads: [squadWithWarnings("team-1", "Team 1", [saka], [{ kind: "underAreaMinimum", area: "defensiveMidfield", players: 1, minimum: 2 }])] });

    const team1 = await screen.findByRole("region", { name: "Team 1" });
    expect(within(team1).getByRole("status").textContent).toBe("Defensive midfield: 1 short. The league needs at least 2.");
  });

  it("keeps a row whose player the football sync doesn't hold, saying his code, under a notice, and every other squad (#323)", async () => {
    openSquads({ squads: [squadWithWarnings("team-1", "Team 1", [saka], [], [UNHELD]), ...TWO_TEAMS.squads!.slice(1)] });

    const team1 = await screen.findByRole("region", { name: "Team 1" });
    expect(within(team1).getByText("2 players")).toBeTruthy();
    expect(within(within(team1).getByRole("list")).getAllByRole("listitem").map((row) => row.textContent)).toEqual([expect.stringContaining("Saka"), unheldPlayerWords(UNHELD)]);
    // Only Saka can be released: there's no player to release in the other row.
    expect(within(team1).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([releaseLabel("Saka")]);
    expect(screen.getByText(unheldNoticeWords)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Team 2" })).toBeTruthy();
  });

  it("shows no notice of missing football data while every player is held", async () => {
    openSquads();
    await screen.findByRole("region", { name: "Team 1" });
    expect(screen.queryByText(unheldNoticeWords)).toBeNull();
  });

  it("releases a player", async () => {
    const app = openSquads();
    await userEvent.click(await screen.findByRole("button", { name: releaseLabel("Saka") }));
    expect(app.squads.release).toHaveBeenCalledExactlyOnceWith(league.leagueId, saka.code);
  });
});

describe("finding a player", () => {
  it("the search box is described by its hint, for screen readers", async () => {
    openSquads();
    expect(descriptionOf(await screen.findByRole("searchbox", { name: findLabel }))).toBe(findHint);
  });

  it("puts a free agent on the team chosen", async () => {
    const app = openSquads();
    await search("Isak");
    const isak = foundRow("Alexander Isak");
    await userEvent.selectOptions(within(isak).getByRole("combobox", { name: teamChoiceLabel("Isak") }), "Team 2");
    await userEvent.click(within(isak).getByRole("button", { name: assignLabel("Isak") }));

    expect(app.squads.assign).toHaveBeenCalledExactlyOnceWith(league.leagueId, 2002, "team-2");
  });

  it("moves a player on a team to another, never offering the one he's on", async () => {
    const app = openSquads();
    await search("Saka");
    const sakaRow = foundRow("Bukayo Saka");
    const choices = within(sakaRow).getAllByRole("option").map((option) => option.textContent);
    expect(choices).toEqual(["Team 2"]);
    await userEvent.click(within(sakaRow).getByRole("button", { name: moveLabel("Saka") }));

    expect(app.squads.move).toHaveBeenCalledExactlyOnceWith(league.leagueId, 1001, "team-2");
  });

  it("offers a free agent every team", async () => {
    openSquads();
    await search("Isak");
    expect(within(foundRow("Alexander Isak")).getAllByRole("option").map((option) => option.textContent)).toEqual(["Team 1", "Team 2"]);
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
    await userEvent.click(within(foundRow("Alexander Isak")).getByRole("button", { name: assignLabel("Isak") }));

    expect((await screen.findByRole("alert")).textContent).toBe("Isak is already on Team 1. Move him instead.");
  });
});

describe("a second, impatient press on Assign", () => {
  afterEach(() => vi.useRealTimers());

  it("puts him on the team chosen and leaves him there; Move works a moment later", async () => {
    const app = openSquads();
    app.squads.assign.mockImplementation(async () => {
      app.squads.nowFinds([{ code: 2002, name: "Isak", fullName: "Alexander Isak", teamName: "Team 2" }]);
      return null;
    });
    await search("Isak");
    const isak = within(foundRow("Alexander Isak"));
    await userEvent.selectOptions(isak.getByRole("combobox", { name: teamChoiceLabel("Isak") }), "Team 2");
    // Every timer stands still from here, so the two presses are as quick as the test.
    vi.useFakeTimers();
    const press = (name: string) => act(async () => void fireEvent.click(isak.getByRole("button", { name })));

    await press(assignLabel("Isak"));
    await press(moveLabel("Isak"));
    expect(app.squads.assign).toHaveBeenCalledExactlyOnceWith(league.leagueId, 2002, "team-2");
    expect(app.squads.move).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(JUST_CHANGED_MS));
    await press(moveLabel("Isak"));
    expect(app.squads.move).toHaveBeenCalledExactlyOnceWith(league.leagueId, 2002, "team-1");
  });
});

describe("with no team to offer", () => {
  it("says the league has no teams yet, and a free agent found has none to go on", async () => {
    openSquads({ ...TWO_TEAMS, squads: [] });
    const find = await screen.findByRole("region", { name: findTitle });
    expect(within(find).getByRole("status").textContent).toBe(noTeamsWords);

    await search("Isak");
    const isak = foundRow("Alexander Isak");
    expect(within(isak).getByText(noTeamToPutOnWords)).toBeTruthy();
    expect(within(isak).queryByRole("combobox")).toBeNull();
    expect(within(isak).queryByRole("button")).toBeNull();
  });

  it("says a player on the league's only team has no other to move to", async () => {
    openSquads({ ...TWO_TEAMS, squads: TWO_TEAMS.squads!.slice(0, 1) });
    await search("Saka");
    const sakaRow = foundRow("Bukayo Saka");
    expect(within(sakaRow).getByText(noOtherTeamWords)).toBeTruthy();
    expect(within(sakaRow).queryByRole("button")).toBeNull();
    expect(within(screen.getByRole("region", { name: findTitle })).queryByText(noTeamsWords)).toBeNull();
  });
});

describe("while the server answers", () => {
  it("says the squads are loading, to screen readers too", async () => {
    openSquads({ loading: true });
    await screen.findByRole("heading", { level: 1, name: SQUADS_TITLE });
    expect(screen.getByRole("status").textContent).toBe(loadingWords);
  });

  it("says a search is under way, to screen readers too", async () => {
    openSquads({ ...TWO_TEAMS, searching: true });
    await search("Isak");
    expect(within(screen.getByRole("region", { name: findTitle })).getByRole("status").textContent).toBe(searchingWords);
  });
});
