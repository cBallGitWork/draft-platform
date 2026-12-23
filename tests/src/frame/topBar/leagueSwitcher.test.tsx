// The top bar's league switcher (#76, spec/13, Several leagues): a manager in several leagues
// switches between them from a list in the top bar, and the app opens in the one used last.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../../convex/_generated/dataModel";
import { refusals } from "../../../../convex/shared/leagueAccess";
import { READ_FAILED_LOG } from "../../../../src/frame/ReadFailed";
import { invitesPath } from "../../../../src/joining/paths";
import type { InvitesPageData } from "../../../../src/joining/seam";
import { emailWord } from "../../../../src/joining/words";
import { settingsPath } from "../../../../src/leagueSettings/paths";
import { LEAGUES_PATH } from "../../../../src/leagues/paths";
import { LEAGUES_TITLE } from "../../../../src/leagues/words";
import { matchupLink } from "../../../../src/matchup/paths";
import { otherTeamPath } from "../../../../src/myTeam/paths";
import { playerCardPath } from "../../../../src/playerCard/paths";
import { OVERRIDE_TITLE, overrideLabels } from "../../../../src/playerCard/words";
import { clubPath } from "../../../../src/premierLeague/paths";
import { scoringPath } from "../../../../src/scoring/paths";
import { SCORING_TITLE } from "../../../../src/scoring/words";
import { ESCAPE_KEY } from "../../../../src/shared/browserEvents";
import { freeAgentWords } from "../../../../src/shared/words";
import { SIGN_IN_PATH } from "../../../../src/signIn/paths";
import { signInWords } from "../../../../src/signIn/words";
import { squadWithWarnings } from "../../../support/src/squads.harness";
import { squadsPath } from "../../../../src/squads/paths";
import { silenceConsoleError } from "../../../support/console.setup";
import { HELD, SAKA } from "../../../support/src/playerCardScreen.harness";
import {
  adminSeeing,
  beingDeleted,
  commissioned,
  commissioner,
  league,
  manager,
  managerIn,
  miniBeta,
  openApp,
  visitor,
  withNoPart,
  yourLeaguesHeading,
} from "../../../support/src/shell.harness";
import { HOME_PATH, MATCHUP_PATH, MY_TEAM_PATH } from "../../../../src/frame/menu";
import { allLeaguesWords, currentLeagueLabel, ERROR_PAGE_TITLE, signOutWords } from "../../../../src/frame/words";

const inTwo = managerIn(league, miniBeta);
const inMiniBeta = { ...inTwo, currentLeagueId: miniBeta.leagueId };
/** `league`'s row in the list: its name, then the manager's team. */
const LEAGUE_CHOICE = `${league.name}${league.teamName}`;

/** The invites page with nothing sent or asked yet, whichever league it is asked for. */
const nothingAsked: InvitesPageData = {
  leagueId: league.leagueId,
  leagueName: league.name,
  teams: [],
  maxTeams: league.maxTeams,
  hasRoom: true,
  linkToken: null,
  invites: [],
  invitesCut: false,
  requests: [],
  requestsCut: false,
};

const SWITCHER_NAME = new RegExp(`^${currentLeagueLabel} `);
const switcher = () => screen.findByRole("button", { name: SWITCHER_NAME });
const switcherOrName = async () => within(await screen.findByRole("banner")).findByText(league.name);
const choices = () => within(screen.getByRole("list", { name: LEAGUES_TITLE })).getAllByRole("button");
const miniBetaChoice = () => screen.getByRole("button", { name: /^Mini beta/ });
type Closer = [way: string, close: () => Promise<unknown>];
const closersBesideTheSwitcher: Closer[] = [
  [ESCAPE_KEY, () => userEvent.keyboard(`{${ESCAPE_KEY}}`)],
  ["a tap on the page", () => userEvent.click(screen.getByRole("heading", { level: 1 }))],
];

describe("a manager in two leagues", () => {
  it("opening the app is in the league they used last, named in the top bar", async () => {
    const app = openApp("/", inMiniBeta);
    expect((await switcher()).textContent).toBe(`${currentLeagueLabel} ${miniBeta.name}`);
    expect(app.path()).toBe(MY_TEAM_PATH);
  });

  it("opens the list, seeing each league with their team or part, the one they're in marked", async () => {
    openApp(MY_TEAM_PATH, inTwo);
    await userEvent.click(await switcher());

    expect(choices().map((choice) => choice.textContent)).toEqual([LEAGUE_CHOICE, "Mini betaCommissioner"]);
    expect(within(screen.getByRole("list", { name: LEAGUES_TITLE })).getByRole("button", { current: true }).textContent).toBe(
      LEAGUE_CHOICE,
    );
    expect((await switcher()).getAttribute("aria-expanded")).toBe("true");
  });

  it("switches to the other league, staying on the page, and the top bar names it once the app is in it", async () => {
    const app = openApp("/team/squad", inTwo);
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());

    expect(app.leagues.switchLeague).toHaveBeenCalledWith(miniBeta.leagueId);
    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
    app.becomes(inMiniBeta);
    expect((await switcher()).textContent).toBe(`${currentLeagueLabel} ${miniBeta.name}`);
    expect(app.path()).toBe("/team/squad");
  });

  it("picking the league they're already in closes the list without asking the server", async () => {
    const app = openApp(MY_TEAM_PATH, inTwo);
    await userEvent.click(await switcher());
    await userEvent.click(screen.getByRole("button", { current: true }));

    expect(app.leagues.switchLeague).not.toHaveBeenCalled();
    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
  });

  it.each([
    ["the other league", miniBetaChoice],
    ["the league they're in", () => screen.getByRole("button", { current: true })],
  ])("picking %s from the keyboard hands focus back to the switcher", async (_, choice) => {
    openApp(MY_TEAM_PATH, inTwo);
    await userEvent.click(await switcher());
    choice().focus();
    await userEvent.keyboard("{Enter}");

    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
    expect(document.activeElement).toBe(await switcher());
  });

  it("is told why a switch was refused, with the list still open", async () => {
    const app = openApp(MY_TEAM_PATH, inTwo);
    app.leagues.switchLeague.mockResolvedValue(refusals.notInLeague);
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());

    expect((await screen.findByRole("alert")).textContent).toBe(refusals.notInLeague);
    expect(choices()).toHaveLength(2);
  });

  it.each<Closer>([
    ["the switcher", async () => userEvent.click(await switcher())],
    ...closersBesideTheSwitcher,
  ])("reopening the list after a refused switch, closed with %s, shows no old refusal", async (_, close) => {
    const app = openApp(MY_TEAM_PATH, inTwo);
    app.leagues.switchLeague.mockResolvedValue(refusals.notInLeague);
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());
    await screen.findByRole("alert");

    await close();
    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
    await userEvent.click(await switcher());

    expect(choices()).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("can't switch twice while the first is on its way", async () => {
    const app = openApp(MY_TEAM_PATH, inTwo);
    app.leagues.switchLeague.mockReturnValue(new Promise(() => {}));
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());

    expect(choices().every((choice) => (choice as HTMLButtonElement).disabled)).toBe(true);
  });

  it.each(closersBesideTheSwitcher)("closes the list with %s, switching nothing", async (_, close) => {
    const app = openApp(MY_TEAM_PATH, inTwo);
    await userEvent.click(await switcher());
    await close();

    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
    expect(app.leagues.switchLeague).not.toHaveBeenCalled();
  });

  it("reaches all their leagues from the list", async () => {
    const app = openApp(MY_TEAM_PATH, inTwo);
    await userEvent.click(await switcher());
    await userEvent.click(screen.getByRole("link", { name: allLeaguesWords }));

    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
  });

  it("closes the list on all their leagues when already on that page", async () => {
    const app = openApp(LEAGUES_PATH, inTwo);
    await userEvent.click(await switcher());
    await userEvent.click(screen.getByRole("link", { name: allLeaguesWords }));

    expect((await switcher()).getAttribute("aria-expanded")).toBe("false");
    expect(app.path()).toBe(LEAGUES_PATH);
  });
});

describe("switching on a page whose address names a league (S16.1)", () => {
  async function switchToMiniBeta(path: string, session = inTwo) {
    const app = openApp(path, session);
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());
    app.becomes({ ...session, currentLeagueId: miniBeta.leagueId });
    return app;
  }

  it.each([
    ["Rules", settingsPath],
    [SCORING_TITLE, scoringPath],
    ["a player's card", (leagueId: string) => playerCardPath(leagueId, 5)],
    ["a player's card on one match", (leagueId: string) => `${playerCardPath(leagueId, 5)}?match=7`],
    ["a club's page", (leagueId: string) => `${clubPath(3)}?league=${leagueId}`],
  ])("opens %s in the league picked", async (_, pathIn) => {
    const app = await switchToMiniBeta(pathIn(league.leagueId));
    await waitFor(() => expect(app.path() + app.search()).toBe(pathIn(miniBeta.leagueId)));
  });

  it("leaves another team's page for the picked league's Home, as the team isn't in it", async () => {
    const app = await switchToMiniBeta(otherTeamPath(league.leagueId, "team-2"));
    await waitFor(() => expect(app.path()).toBe(HOME_PATH));
  });

  /** A team's second game in gameweek 3, as Home's score and the fixtures link to it. */
  const teamsMatchup = () => {
    const { to, search } = matchupLink("team-2" as Id<"teams">, 3, 2);
    return `${to}?${new URLSearchParams(Object.entries(search).map(([key, value]) => [key, String(value)]))}`;
  };

  // The server refuses a team from another league, so its id can't stay in the address.
  it("opens their own matchup in the league picked, from a team's matchup, in the same gameweek", async () => {
    const app = await switchToMiniBeta(teamsMatchup());
    await waitFor(() => expect(app.path() + app.search()).toBe(`${MATCHUP_PATH}?gameweek=3`));
  });

  it("keeps a team's matchup open when they pick the league they're already in", async () => {
    const app = openApp(teamsMatchup(), inTwo);
    await userEvent.click(await switcher());
    await userEvent.click(screen.getByRole("button", { current: true }));

    expect(screen.queryByRole("list", { name: LEAGUES_TITLE })).toBeNull();
    expect(app.path() + app.search()).toBe(teamsMatchup());
  });

  it("picking the league they're already in, on another league's Rules, opens its own", async () => {
    const app = openApp(settingsPath(miniBeta.leagueId), inTwo);
    await userEvent.click(await switcher());
    await userEvent.click(screen.getByRole("button", { current: true }));

    await waitFor(() => expect(app.path()).toBe(settingsPath(league.leagueId)));
    expect(app.leagues.switchLeague).not.toHaveBeenCalled();
  });

  it("stays put when the switch is refused", async () => {
    const app = openApp(settingsPath(league.leagueId), inTwo);
    app.leagues.switchLeague.mockResolvedValue(refusals.notInLeague);
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());

    await screen.findByRole("alert");
    expect(app.path()).toBe(settingsPath(league.leagueId));
  });

  it("lands on Your leagues from a runner's page when they don't run the league picked", async () => {
    const runsOnlyLeague = managerIn(commissioned, { ...miniBeta, roles: ["manager"], teamName: "Team 9" });
    const app = await switchToMiniBeta(squadsPath(league.leagueId), runsOnlyLeague);
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });

  // Both leagues' data is to hand here, so only the page starting afresh clears what was typed.
  it.each([
    ["Squads", squadsPath, () => screen.findByRole("searchbox", { name: freeAgentWords })],
    ["Invites", invitesPath, () => screen.findByRole("textbox", { name: emailWord })],
    [
      "a player's card",
      (leagueId: string) => playerCardPath(leagueId, SAKA.code),
      async () => {
        // Shut until pressed, so a card kept from the old league has no button to press.
        await userEvent.click(await screen.findByRole("button", { name: OVERRIDE_TITLE }));
        return screen.findByRole("textbox", { name: overrideLabels.reason });
      },
    ],
  ])("starts %s afresh, so nothing typed for the old league is sent in the new one", async (_, pathIn, box) => {
    const app = openApp(pathIn(league.leagueId), managerIn(commissioned, miniBeta), { playerCard: HELD, joining: { invitesPage: nothingAsked }, squads: { squads: [squadWithWarnings("team-1", "Team 1")] } });
    await userEvent.type(await box(), "typed@example.com");
    await userEvent.click(await switcher());
    await userEvent.click(miniBetaChoice());
    await waitFor(() => expect(app.path()).toBe(pathIn(miniBeta.leagueId)));

    expect(((await box()) as HTMLInputElement).value).toBe("");
  });
});

describe("the top bar's league, for someone in one", () => {
  it("is the league's plain name, with nothing to switch, when they run no team in it", async () => {
    openApp(MY_TEAM_PATH, commissioner);
    const main = await screen.findByRole("banner");
    expect(within(main).getByText(league.name)).toBeTruthy();
    expect(screen.queryByRole("button", { name: SWITCHER_NAME })).toBeNull();
  });

  it("opens to the one league for a manager, so they can leave it (spec/13, Leaving)", async () => {
    openApp(MY_TEAM_PATH, manager);
    await userEvent.click(await switcher());
    expect(choices().map((choice) => choice.textContent)).toEqual([LEAGUE_CHOICE]);
  });

  it("leaves out a league they're deleting, which is frozen", async () => {
    openApp(MY_TEAM_PATH, managerIn(league, beingDeleted(miniBeta)));
    await userEvent.click(await switcher());
    expect(choices().map((choice) => choice.textContent)).toEqual([LEAGUE_CHOICE]);
  });

  it("S01.2 lists the admin's leagues he only oversees beside his own, so he reaches their draft rooms", async () => {
    openApp(MY_TEAM_PATH, { ...adminSeeing(league, withNoPart(miniBeta)), inLeague: true, currentLeagueId: league.leagueId });
    await userEvent.click(await switcher());
    expect(choices().map((choice) => choice.textContent)).toEqual([LEAGUE_CHOICE, miniBeta.name]);
  });
});

describe("the leagues to switch between (#207)", () => {
  it("are the server's list, leaving out a league it leaves out", async () => {
    openApp(MY_TEAM_PATH, { ...inTwo, switchableLeagueIds: [league.leagueId] });
    await userEvent.click(await switcher());
    expect(choices().map((choice) => choice.textContent)).toEqual([LEAGUE_CHOICE]);
  });

  // The switcher's old rule (a part, and not being deleted) dropped each of these.
  it.each([
    { kept: "one they have no part in", other: withNoPart(miniBeta), otherChoice: "Mini beta" },
    { kept: "one being deleted", other: beingDeleted(miniBeta), otherChoice: "Mini betaCommissioner" },
  ])("are the server's list, which the switcher doesn't judge again: it keeps $kept", async ({ other, otherChoice }) => {
    openApp(MY_TEAM_PATH, { ...managerIn(league, other), switchableLeagueIds: [league.leagueId, other.leagueId] });
    await userEvent.click(await switcher());
    expect(choices().map((choice) => choice.textContent)).toEqual([LEAGUE_CHOICE, otherChoice]);
  });

  // signIn/account:signedInAs never sends this: the app is always in one of the leagues it lists.
  it.each([MY_TEAM_PATH, LEAGUES_PATH])(
    "leaving out the one the app is in is a loud error at %s, where Sign out still leads out",
    async (path) => {
      const logged = silenceConsoleError();
      const app = openApp(path, { ...inTwo, switchableLeagueIds: [miniBeta.leagueId] });

      expect(await screen.findByRole("heading", { level: 1, name: ERROR_PAGE_TITLE })).toBeTruthy();
      expect(logged).toHaveBeenCalledWith(READ_FAILED_LOG, new Error(`The league the app is in, ${league.leagueId}, isn't one of manager@example.com's`));
      await userEvent.click(screen.getByRole("button", { name: signOutWords }));
      expect(app.auth.signOut).toHaveBeenCalledOnce();

      app.becomes(visitor);
      expect(await screen.findByRole("textbox", { name: signInWords.emailLabel })).toBeTruthy();
      expect(app.path()).toBe(SIGN_IN_PATH);
    },
  );
});

describe("a league deleted under someone on its pages", () => {
  it("takes them to their leagues, not a broken page", async () => {
    const app = openApp(MY_TEAM_PATH, manager);
    await switcherOrName();
    app.becomes({ ...manager, inLeague: false, leagues: [], switchableLeagueIds: [], currentLeagueId: null });

    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });
});
