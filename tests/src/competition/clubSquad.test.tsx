// A club page's Squad tab (#1937; spec/18 `S18.8`): the club's players in the server's order,
// grouped GK, DEF, MID, AM, FWD, no position last, each row with his position chips, who holds him, his points, his last five gameweeks, his
// starts and minutes, and a greyed doubt chip; a row opens his card. And the club's top three
// scorers beside it (`S18.7`). The read itself is tested in tests/convex/scouting/clubSquad.test.ts.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { playerCardPath } from "../../../src/playerCard/paths";
import { clubPath } from "../../../src/competition/paths";
import type { ClubPageData, ClubSquad, SquadPlayer } from "../../../src/competition/seam";
import {
  clubTabWords,
  noSeasonPointsWords,
  noSquadWords,
  noTopScorersWords,
  topScorersHead,
} from "../../../src/competition/words";
import { freeAgentWords, POSITION_NAMES, teamAndYouWords, waiversWords } from "../../../src/shared/words";
import { ARSENAL, type CompetitionData } from "../../support/src/competition.harness";
import { JOELINTON_NAMES } from "../../support/src/playerCardScreen.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";

const arsenal: ClubPageData = { club: ARSENAL, position: 1, points: 20, form: [], next: null, fixtures: [] };

/** A row of Arsenal's squad, held by nobody and doubted by nobody unless `rest` says. */
const squadPlayer = (code: number, name: string, group: SquadPlayer["group"], positions: SquadPlayer["positions"], rest: Partial<SquadPlayer> = {}): SquadPlayer => ({
  playerId: code,
  name,
  fullName: name,
  positions,
  group,
  ownerTeamName: null,
  ownerTeamId: null,
  mine: false,
  onWaivers: false,
  seasonPoints: null,
  lastGameweeks: [null, null, null, null, null],
  starts: 0,
  minutes: 0,
  availability: "available",
  availabilityReason: null,
  sidelineKind: null,
  noGame: false,
  oneBookingAway: null,
  ...rest,
});

const squad: ClubSquad = {
  gameweeks: [4, 5, 6, 7, 8],
  pointsSeason: null,
  players: [
    squadPlayer(3, "Raya", "GK", ["GK"], { seasonPoints: 30, lastGameweeks: [6, 1, null, 2, 6], starts: 8, minutes: 720 }),
    squadPlayer(2, "Rice", "DEF", ["CB", "CM"], { onWaivers: true, seasonPoints: 25 }),
    squadPlayer(1, "Saka", "AM", ["W", "ST"], { ownerTeamName: "Saka Potatoes", ownerTeamId: "potatoes" as Id<"teams">, mine: true, seasonPoints: 42, availability: "out", availabilityReason: "Red Card Suspension", sidelineKind: "suspension" }),
    squadPlayer(9, "Trialist", null, []),
  ],
  topScorers: [
    { playerId: 1, name: "Saka", seasonPoints: 42 },
    { playerId: 3, name: "Raya", seasonPoints: 30 },
    { playerId: 2, name: "Rice", seasonPoints: 25 },
  ],
};

const openClub = (competition: CompetitionData) => openApp(clubPath(ARSENAL.clubId), manager, { competition: { club: arsenal, ...competition } });
const squadPanel = () => screen.findByRole("region", { name: clubTabWords.squad });

describe("the Squad tab", () => {
  it("shows first, its players grouped GK, DEF, MID, AM, FWD with no position last, each row's owner, points, last five, starts and minutes", async () => {
    const app = openClub({ squad });
    const panel = await squadPanel();
    expect(app.competition.useClubSquad).toHaveBeenLastCalledWith(league.leagueId, ARSENAL.clubId);
    const lines = within(panel)
      .getAllByRole("row")
      .slice(1)
      .map((row) => [...row.children].map((cell) => cell.textContent));
    // The server's order groups them; the position chips mark the groups, with no band rows.
    expect(lines).toEqual([
      ["GK", "Raya", freeAgentWords, "30", "6", "1", "–", "2", "6", "8", "720"],
      ["CBCM", "Rice", waiversWords, "25", "–", "–", "–", "–", "–", "0", "0"],
      ["WST", "Saka", teamAndYouWords("Saka Potatoes"), "42", "–", "–", "–", "–", "–", "0", "0"],
      ["–", "Trialist", freeAgentWords, "–", "–", "–", "–", "–", "–", "0", "0"],
    ]);
    expect(within(panel).getAllByTitle(POSITION_NAMES.CB)).toHaveLength(1);
    expect(within(panel).getByRole("columnheader", { name: /GW4/ })).toBeTruthy();
  });

  it("lights the viewer's own man, and an owner's name opens his team's squad", async () => {
    const app = openClub({ squad });
    const panel = await squadPanel();
    const lit = within(panel).getAllByRole("row").filter((row) => row.className.includes("bg-row-lit"));
    expect(lit.map((row) => row.querySelector("th")!.textContent)).toEqual(["Saka"]);
    await userEvent.click(within(panel).getByRole("link", { name: teamAndYouWords("Saka Potatoes") }));
    expect(app.path()).toBe(otherTeamPath(league.leagueId, "potatoes" as Id<"teams">));
  });

  it("greys a nought so what he scored stands out, and rules off each group", async () => {
    const held = [squadPlayer(3, "Raya", "GK", ["GK"], { lastGameweeks: [6, 0, null, 2, 6] }), squadPlayer(2, "Rice", "DEF", ["CB"]), squadPlayer(5, "Saliba", "DEF", ["CB"])];
    openClub({ squad: { ...squad, players: held } });
    const rows = within(await squadPanel()).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("0", { selector: ".text-muted" })).toBeTruthy();
    expect(rows.map((row) => row.className.includes("border-group-rule"))).toEqual([false, true, false]);
  });

  it("greys a doubt chip's place only for a man out or doubtful, its words on hover", async () => {
    openClub({ squad });
    const chips = within(await squadPanel()).getAllByTitle(/^(Out|Doubtful)/);
    expect(chips).toHaveLength(1);
    expect(chips[0].closest("tr")!.textContent).toContain("Saka");
    expect(chips[0].title).toBe("Out: Red Card Suspension");
  });

  it("opens a player's card from his row, and the tab has no buttons of its own", async () => {
    const app = openClub({ squad });
    const panel = await squadPanel();
    expect(within(panel).queryAllByRole("button")).toHaveLength(0);
    await userEvent.click(within(panel).getAllByRole("row")[1].querySelectorAll("td")[1]);
    expect(app.path()).toBe(playerCardPath(league.leagueId, 3));
  });

  it("says why points are '—', naming last season's before the first match", async () => {
    openClub({ squad: { ...squad, pointsSeason: 2025 } });
    const panel = await squadPanel();
    expect(within(panel).getByRole("columnheader", { name: /Pts 25\/26/ })).toBeTruthy();
    const trialist = within(panel).getAllByRole("row").at(-1)!;
    expect(trialist.querySelectorAll("td")[2].getAttribute("title")).toBe(noSeasonPointsWords(2025));
  });

  it("says so when no players are held at the club", async () => {
    openClub({ squad: { ...squad, players: [], topScorers: [] } });
    expect(within(await squadPanel()).getByText(noSquadWords)).toBeTruthy();
  });

  it("S18.11: names each man, in the squad and the top scorers, by the name he goes by, never his legal one (#5045)", async () => {
    const { name, fullName } = JOELINTON_NAMES;
    const joelinton = squadPlayer(7, name, "MID", ["CM"], { fullName, seasonPoints: 50 });
    openClub({ squad: { ...squad, players: [joelinton], topScorers: [{ playerId: 7, name, seasonPoints: 50 }] } });
    const panel = await squadPanel();
    expect(within(panel).getAllByRole("row")[1].querySelector("th")!.textContent).toBe(name);
    expect(within(await screen.findByRole("list", { name: topScorersHead })).getByRole("link").textContent).toBe(name);
    expect(screen.queryByText(/Cássio/)).toBeNull();
  });
});

describe("the top scorers", () => {
  it("names the club's top three, most points first, each with his position and owner, opening his card", async () => {
    openClub({ squad });
    const scorers = within(await screen.findByRole("list", { name: topScorersHead })).getAllByRole("listitem");
    expect(scorers.map((scorer) => scorer.textContent)).toEqual(["WSakaSaka Potatoes42", `GKRaya${freeAgentWords}30`, `CBRice${waiversWords}25`]);
    expect(within(scorers[0]).getByRole("link").getAttribute("href")).toBe(playerCardPath(league.leagueId, 1));
  });

  it("says so for a club whose players have no points", async () => {
    openClub({ squad: { ...squad, topScorers: [] } });
    expect(within(await screen.findByRole("region", { name: topScorersHead })).getByText(noTopScorersWords)).toBeTruthy();
  });
});
