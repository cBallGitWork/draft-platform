// Scouting's players list (#373, spec/19 The players list): reached from the menu's Scouting, in
// place of Players, by anyone in the league; every player with his club, positions and owner; the
// filters ask the server; season points and role fit read "—", saying why on hover.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MY_TEAM_PATH, SCOUTING_PATH } from "../../../src/frame/menu";
import { mainMenuLabel } from "../../../src/frame/words";
import {
  availabilityWords,
  clubLabel,
  columns,
  countWords,
  everyClubWords,
  everyPositionWords,
  loadingWords,
  noFigureWords,
  noneMatchWords,
  nameLabel,
  onWaiversWords,
  positionLabel,
  releasedExplained,
  SCOUTING_TITLE,
  seasonColumns,
  seasonPointsColumn,
} from "../../../src/scouting/words";
import { freeAgentWords, menuWords, noPointsYetWords, notLastSeasonWords, POSITION_NAMES } from "../../../src/shared/words";
import { columnHeadName } from "../../../src/shared/controls/words";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";
import { columnHeadIn } from "../../support/src/columnHeads";
import { HELD, lastAsk, namesShown, openOnAll, openScouting, RICE, rowOf, table } from "../../support/src/scoutingScreen.harness";
import { NO_WAIVERS } from "../../support/src/myTeam.harness";
import { MINUTE_MS } from "../../../convex/shared/time";
import { commissioner, league, manager, managerIn, miniBeta, openApp } from "../../support/src/shell.harness";
import { TWELVE_HOUR } from "../../support/src/twelveHour";

/** A run on a Thursday still to come, whenever the tests run, so bids on it are open. */
const THURSDAY_TO_COME = { at: Date.parse("2099-11-12T18:00:00Z"), skippedIf: null };

describe("reaching it", () => {
  it.each([
    ["a manager", manager],
    ["a commissioner running no team", commissioner],
  ])("%s opens it from the menu's Scouting, for the league the app is in", async (_, session) => {
    const app = openApp(MY_TEAM_PATH, session, { scouting: HELD });
    await userEvent.click(await screen.findByRole("link", { name: menuWords.scouting }));

    expect(await screen.findByRole("heading", { level: 1, name: SCOUTING_TITLE })).toBeTruthy();
    expect(app.path()).toBe(SCOUTING_PATH);
    expect(lastAsk(app)[0]).toBe(league.leagueId);
  });

  it("the menu has no Players any more", async () => {
    openApp(MY_TEAM_PATH, manager);
    const main = await screen.findByRole("navigation", { name: mainMenuLabel });
    expect(within(main).queryByRole("link", { name: "Players" })).toBeNull();
  });

  it("says so while the players load", async () => {
    openScouting({ loading: true });
    expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
  });
});

describe("the list", () => {
  it("opens on free agents, most points first, and says how many", async () => {
    const app = openScouting();
    await screen.findByRole("table");
    expect(lastAsk(app).slice(1)).toEqual([{ availability: "freeAgents", position: null, clubId: null }, { by: "points", descending: true }, null, "season", undefined]);
    expect((screen.getByRole("radio", { name: availabilityWords.freeAgents }) as HTMLInputElement).checked).toBe(true);
    expect(namesShown()).toEqual(["Rice"]);
    expect(screen.getByText(countWords(1))).toBeTruthy();
  });

  it("gives each player his club and positions as short codes, the full names on hover", async () => {
    openScouting();
    await screen.findByRole("table");
    const rice = within(rowOf("Rice"));
    expect(rice.getByText("ARS").getAttribute("title")).toBe("Arsenal");
    expect(rice.getByText("ARS").previousElementSibling!.getAttribute("data-club-mark")).toBe("drawn");
    // His main position's chip, every position of his on hover.
    expect(rice.getByText("DM").closest("td")!.getAttribute("title")).toBe("DM, CM");
    expect(rice.queryByText("CM")).toBeNull();
    expect(rowOf("Rice").querySelector("th")!.getAttribute("title")).toBe("Rice in full");
  });

  it("says who owns each player in this league, or that he is a free agent", async () => {
    await openOnAll();
    expect(columnHeadIn(table(), columns.owner)).toBeTruthy();
    expect(rowOf("Saka").textContent).toContain("Saka Potatoes");
    expect(rowOf("Rice").textContent).toContain(freeAgentWords);
  });

  it("the Status column shows in every view but Free agents", async () => {
    openScouting();
    await screen.findByRole("table");
    expect(within(table()).queryByRole("columnheader", { name: columnHeadName(columns.owner) })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.owned }));
    expect(columnHeadIn(table(), columns.owner)).toBeTruthy();
  });

  it("S08.35: Released draws the Status column its line points to, saying when bids on him settle", async () => {
    const firstRun = THURSDAY_TO_COME;
    openScouting({ ...HELD, players: [...HELD.players!, { ...RICE, playerId: 9, name: "James", onWaivers: { firstRun } }] });
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText(releasedExplained("reverseStandings"))).toBeTruthy();
    expect(columnHeadIn(table(), columns.owner)).toBeTruthy();
    expect(rowOf("James").textContent).toContain(onWaiversWords(firstRun, false));
  });

  it("reads '—' for season points, saying why on hover", async () => {
    await openOnAll();
    const points = within(rowOf("Saka")).getAllByRole("cell").at(-4)!;
    expect(points.textContent).toBe(noFigureWords);
    expect(points.getAttribute("title")).toBe(noPointsYetWords);
  });

  it("before the new season's first match, heads the points with last season's ('Pts 25/26'), a newcomer's '—' saying why (#956)", async () => {
    await openOnAll({ ...HELD, players: HELD.players!.map((player) => ({ ...player, points: player.name === "Rice" ? 180 : null })), pointsSeason: 2025 });
    const head = columnHeadIn(table(), seasonPointsColumn(2025));
    expect(head.textContent).toContain("Pts 25/26");
    expect(within(rowOf("Rice")).getAllByRole("cell").at(-4)!.textContent).toBe("180");
    expect(within(rowOf("Saka")).getAllByRole("cell").at(-4)!.getAttribute("title")).toBe(notLastSeasonWords);
  });

  it("before the new season's first match, the figures' hovers name last season too, not 'this season' (#1566)", async () => {
    await openOnAll({ ...HELD, pointsSeason: 2025 });
    const heads = seasonColumns(2025);
    expect([heads.minutes.long, heads.goals.long, heads.assists.long, heads.shotsOnTarget.long]).toEqual([
      "Minutes in 25/26",
      "Goals in 25/26",
      "Assists in 25/26",
      "Shots on target in 25/26",
    ]);
    for (const head of [heads.minutes, heads.goals, heads.assists, heads.shotsOnTarget]) expect(columnHeadIn(table(), head)).toBeTruthy();
  });

  it("heads each column with a short code, named by it and its full name, which shows on hover", async () => {
    await openOnAll();
    const shown = [columns.positions, columns.name, columns.nextMatches, columns.owner, columns.minutes, columns.seasonPoints, columns.goals, columns.assists, columns.shotsOnTarget];
    const heads = shown.map((words) => columnHeadIn(table(), words));
    expect(within(table()).getAllByRole("columnheader")).toEqual(heads);
    // The sorted column's head adds its arrow after the short code.
    expect(heads.map((head, at) => head.textContent!.startsWith(shown[at].short))).not.toContain(false);
    expect(heads.map((head) => head.getAttribute("title"))).toEqual(shown.map((column) => column.long));
  });
});

describe("beside each player (the approved picture)", () => {
  const KICKOFF = Date.parse("2099-11-14T15:00:00Z");
  const NEXT = [{ gameweek: 10, kickoff: KICKOFF, opponent: CHELSEA, home: false }];

  it("shows his club's next matches straight after his name, and nothing where they aren't held", async () => {
    await openOnAll({ ...HELD, beside: { nextFixtures: new Map([[ARSENAL.clubId, NEXT]]) } });
    expect(rowOf("Rice").querySelectorAll("td")[1].textContent).toContain("CHE (A)");
    expect(rowOf("Palmer").querySelectorAll("td")[1].textContent).not.toContain("(A)");
  });

  it("marks a man out or doubtful after his name, saying why, and nobody else", async () => {
    await openOnAll({ ...HELD, beside: { flags: new Map([[RICE.playerId, { availability: "doubtful", availabilityReason: "Ankle" }]]) } });
    expect(within(rowOf("Rice").querySelector("th")!).getByRole("img", { name: /Ankle/ })).toBeTruthy();
    expect(within(rowOf("Saka").querySelector("th")!).queryByRole("img", { name: /Ankle/ })).toBeNull();
  });

  it("says on the title plate which season it is and how far it has gone", async () => {
    await openOnAll({ ...HELD, beside: { season: { startYear: 2026, latest: { gameweek: 9, live: true } } } });
    expect(screen.getByText(/2026\/27/).textContent).toContain("9");
  });
});

describe("the name box", () => {
  it("finds a player by his short or full name as you type, accents aside, with the filters", async () => {
    await openOnAll();
    await userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "pal");
    expect(namesShown()).toEqual(["Palmer"]);
    expect(screen.getByText(countWords(1))).toBeTruthy();
    await userEvent.clear(screen.getByRole("searchbox", { name: nameLabel }));
    await userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "IN FULL");
    expect(namesShown()).toEqual(["Palmer", "Rice", "Saka"]);
  });

  it("finds nobody by his club", async () => {
    await openOnAll();
    await userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "Arsenal");
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
  });
});

describe("the filters ask the server", () => {
  it.each([
    ["freeAgents", ["Rice"]],
    ["owned", ["Palmer", "Saka"]],
  ] as const)("by who holds him: %s", async (availability, names) => {
    const app = openScouting();
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords[availability] }));
    expect(lastAsk(app)[1].availability).toBe(availability);
    expect(namesShown()).toEqual(names);
  });

  it("on waivers keeps those on waivers, All's Status saying the run that can first take him, and free agents leaves them out (#1200)", async () => {
    const firstRun = THURSDAY_TO_COME;
    const james = { ...RICE, playerId: 9, name: "James", onWaivers: { firstRun } };
    openScouting({ ...HELD, players: [...HELD.players!, james] });
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    expect(namesShown()).toEqual(["James"]);
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.all }));
    expect(rowOf("James").textContent).toContain(onWaiversWords(firstRun, false));
    expect(onWaiversWords(firstRun, false)).toMatch(new RegExp(`^Released, Thu ${TWELVE_HOUR}$`));
    // One that may fall in a gameweek's lock waits on its last match (#1467).
    expect(onWaiversWords({ ...firstRun, skippedIf: 12 }, false)).toBe("Released, after GW12's last match");

    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.freeAgents }));
    expect(namesShown()).toEqual(["Rice"]);
  });

  it("opens on released players when nobody is a free agent, as after a draft, and stays on Free agents once chosen", async () => {
    const released = HELD.players!.map((player) => (player.playerId === RICE.playerId ? { ...player, onWaivers: { firstRun: THURSDAY_TO_COME } } : player));
    openScouting({ ...HELD, players: released });
    const onReleased = await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.onWaivers });
    expect(onReleased.checked).toBe(true);
    expect(namesShown()).toEqual(["Rice"]);
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.freeAgents }));
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
  });

  it("says in one line what released means, only while Released is chosen (#2655)", async () => {
    openScouting();
    await screen.findByRole("radio", { name: availabilityWords.onWaivers });
    const line = releasedExplained("reverseStandings");
    expect(screen.queryByText(line)).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText(line)).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.all }));
    expect(screen.queryByText(line)).toBeNull();
  });

  it("S08.35: the Released line says who bids first in the league's own order (#2999)", async () => {
    openScouting();
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText("The Status column shows when bids on a released player settle. Bottom of the table bids first.")).toBeTruthy(); // one-home-ok: pins the whole line a manager reads
    expect(releasedExplained("rotating")).toBe("The Status column shows when bids on a released player settle. Last winner goes to the back.");
    expect(releasedExplained(undefined)).toBe("The Status column shows when bids on a released player settle.");
  });

  it("S08.39: the Released line says nothing on who bids first while bids have closed and not settled", async () => {
    openScouting({ ...HELD, waivers: { ...NO_WAIVERS, runs: [{ at: Date.now() - 2 * MINUTE_MS, skippedIf: null }] } });
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText(releasedExplained(undefined))).toBeTruthy();
  });

  it("S08.39: once bids on him have closed and until they settle, his Status and his panel say they closed, never a past time as still to come", async () => {
    const firstRun = { at: Date.now() - 2 * MINUTE_MS, skippedIf: null };
    openScouting({ ...HELD, players: [{ ...RICE, name: "James", onWaivers: { firstRun } }] });
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    const closed = onWaiversWords(firstRun, true);
    expect(closed).toMatch(new RegExp(`^Released, bids closed \\w{3} ${TWELVE_HOUR}$`));
    expect(rowOf("James").textContent).toContain(closed);
    await userEvent.click(rowOf("James"));
    expect(screen.getAllByText(closed)).toHaveLength(2);
  });

  it("on waivers with nobody on them says none matches", async () => {
    openScouting();
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("a player on waivers with no run times set says just Released", () => {
    expect(onWaiversWords(null, false)).toBe("Released");
  });

  it("by position", async () => {
    const app = await openOnAll();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: positionLabel }), POSITION_NAMES.CAM);
    expect(lastAsk(app)[1].position).toBe("CAM");
    expect(namesShown()).toEqual(["Palmer"]);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: positionLabel }), everyPositionWords);
    expect(lastAsk(app)[1].position).toBeNull();
  });

  it("by club, from the clubs the server holds", async () => {
    const app = await openOnAll();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: clubLabel }), "Arsenal");
    expect(lastAsk(app)[1].clubId).toBe(ARSENAL.clubId);
    expect(namesShown()).toEqual(["Rice", "Saka"]);
  });

  it("while the next list loads, the last stays up and the club filter keeps its clubs and choice", async () => {
    const app = await openOnAll();
    const held = app.scouting.usePlayersList.getMockImplementation()!;
    app.scouting.usePlayersList.mockImplementation((leagueId, filters, sort, stat) =>
      filters.clubId === null ? held(leagueId, filters, sort, stat) : undefined,
    );
    const club = await screen.findByRole("combobox", { name: clubLabel });
    await userEvent.selectOptions(club, "Arsenal");

    expect((club as HTMLSelectElement).value).toBe(String(ARSENAL.clubId));
    expect(within(club).getAllByRole("option").map((option) => option.textContent)).toEqual([everyClubWords, "Arsenal", "Chelsea"]);
    expect(namesShown()).toEqual(["Palmer", "Rice", "Saka"]);
    expect(screen.queryByText(loadingWords)).toBeNull();
  });

  it("a league switch drops the last league's list rather than keeping it up while the next loads", async () => {
    const app = openScouting();
    await screen.findByRole("table");
    app.scouting.usePlayersList.mockImplementation(() => undefined);
    app.becomes(managerIn(miniBeta, league));

    expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says so when none match", async () => {
    openScouting();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: positionLabel }), POSITION_NAMES.GK);
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
  });
});
