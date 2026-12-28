// "Your leagues" (spec/12): a person's leagues, the page saying they're in none (spec/02), and
// the admin's "Create a league".

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { COMMISSIONER_PATH, HOME_PATH, MY_TEAM_PATH } from "../../../src/frame/menu";
import { commissionerMenuWords, mainMenuLabel, signOutWords } from "../../../src/frame/words";
import { joinFailedWords, joiningALeagueWords, yourJoinRequestWords } from "../../../src/joining/words";
import { MAIL_TITLE } from "../../../src/mail/words";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { admin, adminSeeing, beingDeleted, coCommissioned, commissioned, league, manager, managerIn, miniBeta, newcomer, openApp, visitor, withNoPart, yourLeaguesHeading } from "../../support/src/shell.harness";
import { rulesPath } from "../../../src/leagueSettings/paths";
import { GAMEWEEKS_TITLE } from "../../../src/gameweeks/words";
import { scoringPath } from "../../../src/scoring/paths";
import { SCORING_TITLE } from "../../../src/scoring/words";
import { LEAGUES_PATH, NEW_LEAGUE_PATH } from "../../../src/leagues/paths";
import {
  adminWords,
  LEAGUES_TITLE,
  leagueColumns,
  leaguesCutWords,
  NEW_LEAGUE_TITLE,
  newLeagueLabels,
  noTeamCellWords,
  notInALeagueWords,
  rolesWords,
  teamsOfMostWords,
  unsentLink,
  unsentLinkWords,
} from "../../../src/leagues/words";
import { menuWords } from "../../../src/shared/words";
import { tableTabWords } from "../../../src/table/words";
import { signInWords } from "../../../src/signIn/words";
import { expectColumnHeads } from "../../support/src/columnHeads";

const requestId = (id: string) => id as Id<"joinRequests">;

describe("someone signed in, in no league", () => {
  it.each(["/", MY_TEAM_PATH, SIGN_IN_PATH])("opening %s sees their leagues page, saying they're in none", async (path) => {
    const app = openApp(path, newcomer);
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(screen.getByText(notInALeagueWords("manager@example.com"))).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });

  // "Your invite to <league> expired / was cancelled / couldn't be used: <reason>. Ask the
  // commissioner for a new one." (Craig, 22 Oct 2026), the reason its own sentence.
  it.each([
    [{ leagueName: "Mini beta", ended: "expired", reason: null }, "Your invite to Mini beta expired. Ask the commissioner for a new one."],
    [{ leagueName: "Mini beta", ended: "cancelled", reason: null }, "Your invite to Mini beta was cancelled. Ask the commissioner for a new one."],
    [
      { leagueName: "Mini beta", ended: "couldNotJoin", reason: "The league is full: it has all 4 of its teams." },
      "Your invite to Mini beta couldn't be used. The league is full: it has all 4 of its teams. Ask the commissioner for a new one.",
    ],
    // Still live, but a fault at sign-in kept them out (Craig, 12 Nov 2026, on #1437).
    [{ leagueName: "Mini beta", ended: "joinFailed", reason: null }, joinFailedWords],
  ] as const)("whose newest invite ended without them joining is told how, and to ask for a new one", async (endedInvite, line) => {
    openApp(LEAGUES_PATH, newcomer, { joining: { endedInvite } });
    expect(await screen.findByText(line)).toBeTruthy();
    expect(screen.getByText(notInALeagueWords("manager@example.com"))).toBeTruthy();
  });

  it("whose invite couldn't be used, with no reason kept, never sees 'null'", async () => {
    openApp(LEAGUES_PATH, newcomer, { joining: { endedInvite: { leagueName: "Mini beta", ended: "couldNotJoin", reason: null } } });
    const line = await screen.findByText("Your invite to Mini beta couldn't be used. Ask the commissioner for a new one.");
    expect(line.textContent).not.toContain("null");
  });

  it("with no invite to tell of, is told only that they're in none", async () => {
    openApp(LEAGUES_PATH, newcomer, { joining: { endedInvite: null } });
    await screen.findByText(notInALeagueWords("manager@example.com"));
    expect(screen.queryByText(/Your invite to/)).toBeNull();
  });

  it("is told beside it how joining a league goes", async () => {
    openApp(LEAGUES_PATH, newcomer);
    const panel = await screen.findByRole("region", { name: joiningALeagueWords.title });
    expect(panel.textContent).toContain(joiningALeagueWords.how);
  });

  it("sees each league they asked to join waiting for its commissioner (spec/13, Joining)", async () => {
    openApp(LEAGUES_PATH, newcomer, { joining: { waitingRequests: [{ requestId: requestId("1"), leagueName: "Sunday Funday" }] } });
    const panel = await screen.findByRole("region", { name: yourJoinRequestWords.title });
    expect(within(panel).getByText("Sunday Funday")).toBeTruthy();
    expect(within(panel).getByText(yourJoinRequestWords.waiting)).toBeTruthy();
  });

  it("sees two leagues of the same name they asked to join, each on its own row", async () => {
    const waitingRequests = ["1", "2"].map((id) => ({ requestId: requestId(id), leagueName: "Sunday League" }));
    openApp(LEAGUES_PATH, newcomer, { joining: { waitingRequests } });
    const panel = await screen.findByRole("region", { name: yourJoinRequestWords.title });
    expect(within(panel).getAllByText("Sunday League")).toHaveLength(2);
  });

  it("sees a Main menu of only their leagues and Mail, no section tabs, no Create a league, and can sign out", async () => {
    const app = openApp(LEAGUES_PATH, newcomer);
    await yourLeaguesHeading();
    const main = screen.getByRole("navigation", { name: mainMenuLabel });
    expect(within(main).getAllByRole("link").map((tab) => tab.textContent)).toEqual([LEAGUES_TITLE, MAIL_TITLE]);
    expect(screen.getAllByRole("navigation")).toEqual([main]);
    expect(screen.queryByRole("link", { name: NEW_LEAGUE_TITLE })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: signOutWords }));
    expect(app.auth.signOut).toHaveBeenCalledOnce();
    app.becomes(visitor);
    expect(await screen.findByRole("textbox", { name: signInWords.emailLabel })).toBeTruthy();
    expect(app.path()).toBe(SIGN_IN_PATH);
  });

  it("opening Create a league, not being the admin, is sent back to their leagues", async () => {
    const app = openApp(NEW_LEAGUE_PATH, newcomer);
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });
});

describe("the regression catalogue's empty states (#2306)", () => {
  // UI-142 is S02.4's test below, under "the admin, with no part in a league".
  it("UI-143 (spec/13 Joining): a newcomer whose invite to L1 expired is told on signing in that it expired, and to ask the commissioner for a new one", async () => {
    const app = openApp(SIGN_IN_PATH, newcomer, { joining: { endedInvite: { leagueName: "L1", ended: "expired", reason: null } } });
    expect(await screen.findByText("Your invite to L1 expired. Ask the commissioner for a new one.")).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });
});

describe("the admin, with no part in a league", () => {
  it("is offered Create a league, which opens its form", async () => {
    const app = openApp("/", admin);
    await userEvent.click(await screen.findByRole("link", { name: NEW_LEAGUE_TITLE }));
    expect(await screen.findByRole("heading", { level: 1, name: NEW_LEAGUE_TITLE })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: newLeagueLabels.name })).toBeTruthy();
    expect(app.path()).toBe(NEW_LEAGUE_PATH);
  });

  // Craig, 15 Nov 2026, on #2358: Create a league replaces the not-in-a-league words.
  it("S02.4, UI-142: in no league, sees Create a league instead of the page saying he's in none", async () => {
    openApp(LEAGUES_PATH, admin);
    expect(await screen.findByRole("link", { name: NEW_LEAGUE_TITLE })).toBeTruthy();
    expect(screen.queryByText(notInALeagueWords(admin.email))).toBeNull();
    expect(screen.queryAllByRole("rowheader")).toEqual([]);
    expectColumnHeads(screen.getByRole("table"), Object.values(leagueColumns));
  });

  it("sees every league, as the admin where he has no other part, and a commissioner's link that didn't go", async () => {
    const email = "unreached@example.com";
    const unsentCommissionerLink = { email, reply: "paused" } as const;
    openApp(LEAGUES_PATH, adminSeeing({ ...withNoPart(league), unsentCommissionerLink }));

    const row = await rowOf(league.name);
    expect(cellsOf(row)).toEqual([adminWords, noTeamCellWords, teamsOfMost(3, 4)]);
    expect(screen.getByText(unsentLink(email, unsentLinkWords.paused))).toBeTruthy();
    expect(screen.getByRole("link", { name: NEW_LEAGUE_TITLE })).toBeTruthy();
    expect(screen.queryByText(leaguesCutWords)).toBeNull();
  });

  it("S01.2: once in a league he has no part in, by its name, has its Commissioner section and its Table's scoring", async () => {
    const seeing = adminSeeing(withNoPart(league));
    const app = openApp(LEAGUES_PATH, seeing);
    await userEvent.click(await screen.findByRole("link", { name: league.name }));
    app.becomes({ ...seeing, inLeague: true, currentLeagueId: league.leagueId });

    await userEvent.click(await screen.findByRole("link", { name: commissionerMenuWords.commissioner }));
    await waitFor(() => expect(app.path()).toBe(COMMISSIONER_PATH));
    await userEvent.click(screen.getByRole("link", { name: menuWords.table }));
    expect(await screen.findByRole("button", { name: tableTabWords.scoring })).toBeTruthy();
  });

  it("is offered no way into a league being deleted, and its pages send him back to his leagues", async () => {
    const deleting = adminSeeing(beingDeleted(withNoPart(league)));
    openApp(LEAGUES_PATH, deleting);
    await yourLeaguesHeading();
    expect(screen.queryByRole("rowheader", { name: new RegExp(`^${league.name}`) })).toBeNull();
    expect(screen.queryByRole("link", { name: GAMEWEEKS_TITLE })).toBeNull();
    expect(screen.queryByRole("link", { name: SCORING_TITLE })).toBeNull();

    const app = openApp(scoringPath(league.leagueId), deleting);
    await yourLeaguesHeading();
    expect(app.path()).toBe(LEAGUES_PATH);
  });

  it("is told when there are more leagues than the list shows (#144)", async () => {
    openApp(LEAGUES_PATH, { ...adminSeeing(withNoPart(league)), leaguesCut: true });
    await rowOf(league.name);
    expect(screen.getByRole("status").textContent).toBe(leaguesCutWords);
  });

  it.each([
    ["Rules", rulesPath],
    ["Player scoring", scoringPath],
  ])("opening %s of a league past the list's cut lands on his leagues, which says some are missing (#297)", async (_, pathOf) => {
    const app = openApp(pathOf("league-past-the-cut"), { ...adminSeeing(withNoPart(league)), leaguesCut: true });
    await yourLeaguesHeading();
    expect(app.path()).toBe(LEAGUES_PATH);
    expect(screen.getByRole("status").textContent).toBe(leaguesCutWords);
  });
});

/** The row headed by a league's name, once the page shows it. */
async function rowOf(leagueName: string) {
  const header = await screen.findByRole("rowheader", { name: new RegExp(`^${leagueName}`) });
  return header.closest("tr")!;
}
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent);
/** A row's Teams cell, its teams and its most: "3 of 4". */
const teamsOfMost = (teams: number, most: number) => `${teams}${teamsOfMostWords}${most}`;

describe("a manager in a league", () => {
  it("opening the leagues page sees each of their leagues, their part and team in it, inside the league frame", async () => {
    const app = openApp(
      LEAGUES_PATH,
      managerIn(league, { ...commissioned, leagueId: "league-2" as Id<"leagues">, name: "Mini beta", teams: 1 }),
    );

    const managed = await rowOf(league.name);
    expect(cellsOf(managed)).toEqual([rolesWords(["manager"]), "Team 1", teamsOfMost(3, 4)]);
    expect(cellsOf(await rowOf("Mini beta"))).toEqual([rolesWords(["commissioner", "manager"]), "Team 1", teamsOfMost(1, 4)]);
    expect(screen.getByRole("navigation", { name: mainMenuLabel })).toBeTruthy();
    expect(screen.queryByRole("link", { name: NEW_LEAGUE_TITLE })).toBeNull();
    expect(app.path()).toBe(LEAGUES_PATH);
  });

  it.each([
    ["a manager", manager],
    ["the commissioner", managerIn(commissioned)],
    ["the co-commissioner", managerIn(coCommissioned)],
  ])("%s's row is one line whose only link is the league's name", async (_, session) => {
    openApp(LEAGUES_PATH, session);
    const row = await rowOf(league.name);
    expect(within(row).getAllByRole("link").map((link) => link.textContent)).toEqual([league.name]);
    expect(within(row).queryByRole("button")).toBeNull();
    expect(within(row).getByRole("rowheader").textContent).toBe(league.name);
    expect(row.closest("table")!.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("reads their parts in a league as a phrase, as the picture words it", () => {
    expect(rolesWords(["commissioner", "manager"])).toBe("Commissioner and manager");
    expect(rolesWords(["co-commissioner", "manager"])).toBe("Co-commissioner and manager");
    expect(rolesWords(["manager"])).toBe("Manager");
    expect(rolesWords([])).toBe("");
  });

  it("S01.1: says whoever sets up a league with no commissioner runs it, never that he is the admin", () => {
    expect(rolesWords(["setting-up"])).not.toBe(adminWords);
    expect(rolesWords(["setting-up"])).toBe("Running it until the draft");
    expect(rolesWords(["manager", "setting-up"])).toBe("Manager and running it until the draft");
  });

  it("heads each column of their leagues with its short word, named by its long one", async () => {
    openApp(LEAGUES_PATH, manager);
    await rowOf(league.name);
    expectColumnHeads(screen.getByRole("table"), Object.values(leagueColumns));
  });

  describe("clicking a league's name (S13.10)", () => {
    const inTwo = managerIn(league, miniBeta);
    const nameLink = (name: string) => screen.findByRole("link", { name });

    it("S13.10 switches to that league and opens its League home", async () => {
      const app = openApp(LEAGUES_PATH, inTwo);
      await userEvent.click(await nameLink(miniBeta.name));

      expect(app.leagues.switchLeague).toHaveBeenCalledWith(miniBeta.leagueId);
      await waitFor(() => expect(app.path()).toBe(HOME_PATH));
    });

    it("S13.10 on the league they're in opens its League home without asking the server", async () => {
      const app = openApp(LEAGUES_PATH, inTwo);
      await userEvent.click(await nameLink(league.name));

      await waitFor(() => expect(app.path()).toBe(HOME_PATH));
      expect(app.leagues.switchLeague).not.toHaveBeenCalled();
    });

    it("S13.10 is told why a switch was refused, staying on Your leagues", async () => {
      const app = openApp(LEAGUES_PATH, inTwo);
      app.leagues.switchLeague.mockResolvedValue(refusals.notInLeague);
      await userEvent.click(await nameLink(miniBeta.name));

      expect((await screen.findByRole("alert")).textContent).toBe(refusals.notInLeague);
      expect(app.path()).toBe(LEAGUES_PATH);
    });

    it("S01.2 S13.10 the admin's league he has no part in switches him into it from its name", async () => {
      const app = openApp(LEAGUES_PATH, adminSeeing(withNoPart(league)));
      await userEvent.click(await nameLink(league.name));

      expect(app.leagues.switchLeague).toHaveBeenCalledWith(league.leagueId);
    });
  });

  it("opening the app still lands on My team", async () => {
    const app = openApp("/", manager);
    expect(await screen.findByRole("heading", { level: 1, name: league.teamName! })).toBeTruthy();
    expect(app.path()).toBe(MY_TEAM_PATH);
  });
});
