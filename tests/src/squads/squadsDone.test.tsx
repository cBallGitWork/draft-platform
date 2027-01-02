// What the commissioner's squads screen says after a change (#4513; spec/15 Assigning players):
// one line naming the player and the team or teams, until he picks again or makes another change,
// and a man up for bids found as Released, never a free agent.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { COMMISSIONER_SQUADS_PATH } from "../../../src/frame/menu";
import { addPlayerWords, doneWords, foundListLabel, freeAgentWords, moveWords, releasedWords, releaseWords, TEAMS_TITLE } from "../../../src/squads/words";
import { commissioner, league, openApp } from "../../support/src/shell.harness";
import { squadWithWarnings, type SquadsData } from "../../support/src/squads.harness";

const saka = { playerId: 1001, name: "Saka", clubShortName: "ARS", gone: false };
const DATA: SquadsData = {
  squads: [squadWithWarnings("team-1", "Team 1", [saka]), squadWithWarnings("team-2", "Team 2")],
  found: [
    { playerId: 2002, name: "Alexander Isak", fullName: "Alexander Isak", teamName: null, released: false },
    { playerId: 3003, name: "Tyrique George", fullName: "Tyrique George", teamName: null, released: true },
  ],
};
const DRAFT_LIVE = "Squads can't be changed while the draft is live.";
const openSquads = () => openApp(COMMISSIONER_SQUADS_PATH, commissioner, { squads: DATA });
const pickTeam = async (name: string) => userEvent.click(within(await screen.findByRole("table", { name: TEAMS_TITLE })).getByRole("button", { name }));
const inPanel = (name: string) => within(screen.getByRole("region", { name }));
const found = (name: string) => within(screen.getByRole("list", { name: foundListLabel })).getByRole("button", { name });
const said = (words: string) => screen.queryAllByRole("status").find((status) => status.textContent === words);

async function release() {
  await userEvent.click(await screen.findByRole("button", { name: "Saka ARS" }));
  await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.button }));
  await userEvent.click(inPanel("Saka").getByRole("button", { name: releaseWords.yes }));
}
async function add(fullName: string, label: string, teamName: string) {
  await userEvent.type(screen.getByRole("searchbox", { name: freeAgentWords }), fullName);
  await userEvent.click(found(`${fullName} ${label}`));
  await userEvent.click(screen.getByRole("button", { name: addPlayerWords.add(teamName) }));
}

describe("S15.20: after a change, one line says what was done", () => {
  it("with nothing done, says nothing", async () => {
    openSquads();
    await screen.findByRole("region", { name: "Team 1" });
    expect(screen.queryAllByRole("status").filter((status) => status.textContent === "")).not.toHaveLength(0);
    expect(screen.queryByText(/ (added to|moved from|released from) /)).toBeNull();
  });

  it("S15.21 a release names him and his team, read out, until another player is picked", async () => {
    openSquads();
    await release();
    expect(said(doneWords.released("Saka", "Team 1"))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Saka ARS" }));
    expect(said(doneWords.released("Saka", "Team 1"))).toBeUndefined();
  });

  it("a move names him and both teams, until another team is picked", async () => {
    openSquads();
    await userEvent.click(await screen.findByRole("button", { name: "Saka ARS" }));
    await userEvent.click(inPanel("Saka").getByRole("button", { name: moveWords }));
    expect(said(doneWords.moved("Saka", "Team 1", "Team 2"))).toBeTruthy();
    await pickTeam("Team 2");
    expect(said(doneWords.moved("Saka", "Team 1", "Team 2"))).toBeUndefined();
  });

  it("an add names him and the team, until another change is made", async () => {
    const app = openSquads();
    await pickTeam("Team 2");
    await add("Alexander Isak", freeAgentWords, "Team 2");
    expect(said(doneWords.added("Alexander Isak", "Team 2"))).toBeTruthy();

    app.squads.assign.mockResolvedValueOnce(DRAFT_LIVE);
    await add("Alexander Isak", freeAgentWords, "Team 2");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(said(doneWords.added("Alexander Isak", "Team 2"))).toBeUndefined();
  });

  it("a refused release says nothing was done", async () => {
    const app = openSquads();
    app.squads.release.mockResolvedValueOnce(DRAFT_LIVE);
    await release();
    expect((await inPanel("Saka").findByRole("alert")).textContent).toBe(DRAFT_LIVE);
    expect(said(doneWords.released("Saka", "Team 1"))).toBeUndefined();
  });
});

describe("S15.21, S08.38: who the search finds", () => {
  it("a man up for bids reads Released, a free agent Free agent, and either can be added", async () => {
    const app = openSquads();
    await userEvent.type(await screen.findByRole("searchbox", { name: freeAgentWords }), "a");
    expect(found(`Tyrique George ${releasedWords}`)).toBeTruthy();
    expect(found(`Alexander Isak ${freeAgentWords}`)).toBeTruthy();
    await userEvent.clear(screen.getByRole("searchbox", { name: freeAgentWords }));
    await add("Tyrique George", releasedWords, "Team 1");
    expect(app.squads.assign).toHaveBeenCalledExactlyOnceWith(league.leagueId, 3003, "team-1");
  });
});
