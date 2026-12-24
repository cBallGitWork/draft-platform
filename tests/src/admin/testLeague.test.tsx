// Test mode's Test league panel on the admin's dashboard (spec/20 S20.27, S20.28; #3087, #3088):
// it seeds a league of bots, and gives a link that opens a tab signed in as the bot picked.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { TEST_LEAGUE_BOTS } from "../../../convex/e2e/testLeagueLimits";
import { countInWords } from "../../../convex/shared/numberWords";
import { notATestManager } from "../../../convex/signIn/testManagerWords";
import { ADMIN_TEST_PATH } from "../../../src/admin/paths";
import type { BotLeagues } from "../../../src/admin/testLeague/seam";
import {
  leagueSeededWords,
  openAsHint,
  openAsWords,
  seedLeagueWords,
  signInAsLabel,
  signInAsTitle,
} from "../../../src/admin/testLeague/words";
import { loadingWords } from "../../../src/admin/words";
import { leaguesTitle, moreBotsWords, moreTestLeaguesWords, nextWaiverRunWords, noTestLeaguesWords, resetLeagueWords, testModeOffWords } from "../../../src/admin/testTab/words";
import { testSignInAddress } from "../../../src/signIn/paths";
import { SEEDED_LEAGUE, TEST_TOKEN } from "../../support/src/admin.harness";
import { admin, openApp, panel } from "../../support/src/shell.harness";

const bot = (managerName: string, teamName: string) => ({ teamId: `team-of-${managerName}` as Id<"teams">, teamName, managerName });
const LEAGUES: BotLeagues["leagues"] = [
  { leagueId: "one" as Id<"leagues">, leagueName: "Test league 22 Dec, 9am", bots: [bot("alex", "Team 2"), bot("sam", "Team 3")] },
  { leagueId: "two" as Id<"leagues">, leagueName: "Test league 23 Dec, 5.05pm", bots: [bot("jamie", "Team 2"), bot("lee", "Team 3")] },
];

/** A league of real managers, with no bots in it. */
const REAL = { leagueId: "three" as Id<"leagues">, name: "Pro League" };
const open = (leagues: BotLeagues["leagues"] = [], more = false) => {
  const testLeagues = { leagues: [...leagues.map(({ leagueId, leagueName }) => ({ leagueId, name: leagueName })), ...(leagues.length > 0 ? [REAL] : [])], more };
  return openApp(ADMIN_TEST_PATH, admin, { admin: { testMode: true, testLeagues, botLeagues: { leagues, more } } }).admin.testLeague;
};
/** What the list of leagues shows, and the picked league's panel. */
const shownIn = async () => within(await panel(leaguesTitle));
const shownFor = async (league: string) => within(await panel(league));
const [FIRST, SECOND] = LEAGUES.map(({ leagueName }) => leagueName) as [string, string];
const pickLeague = async (league: string) => userEvent.click((await shownIn()).getByRole("button", { name: league }));

describe("test mode's Test league panel", () => {
  it("S20.27 isn't there while test mode is off, as on the live site", async () => {
    openApp(ADMIN_TEST_PATH, admin, { admin: { botLeagues: { leagues: LEAGUES, more: false } } });
    await screen.findByText(testModeOffWords);
    expect(screen.queryByRole("button", { name: seedLeagueWords })).toBeNull();
  });

  it("S20.27 says how many bots a seed makes", async () => {
    open();
    expect((await shownIn()).getByText(new RegExp(`plus ${countInWords(TEST_LEAGUE_BOTS)} bots`))).toBeTruthy();
  });

  it("S20.27 seeds a league and says it is ready", async () => {
    const seam = open();
    await userEvent.click((await shownIn()).getByRole("button", { name: seedLeagueWords }));

    expect(seam.seed).toHaveBeenCalledOnce();
    expect(await screen.findByText(leagueSeededWords(SEEDED_LEAGUE))).toBeTruthy();
  });

  it("S20.27 says why a seed was refused", async () => {
    const seam = open();
    seam.seed.mockResolvedValue("Only the admin can do that.");
    await userEvent.click((await shownIn()).getByRole("button", { name: seedLeagueWords }));

    expect(await screen.findByText("Only the admin can do that.")).toBeTruthy();
    expect(screen.queryByText(leagueSeededWords(SEEDED_LEAGUE))).toBeNull();
  });

  it("S20.28 with no test league, says to seed one and offers no sign-in", async () => {
    open();
    expect((await shownIn()).getByText(noTestLeaguesWords)).toBeTruthy();
    expect(screen.queryByText(signInAsTitle)).toBeNull();
  });

  it("S20.28 says when there are more leagues than it looked through, and only then", async () => {
    open(LEAGUES, true);
    expect((await shownIn()).getByText(moreTestLeaguesWords)).toBeTruthy();
    cleanup();
    open(LEAGUES);
    expect((await shownIn()).queryByText(moreTestLeaguesWords)).toBeNull();
  });

  it("S20.28 gives a link that opens the bot picked in a tab of its own", async () => {
    const seam = open(LEAGUES);
    await pickLeague(SECOND);
    const shown = await shownFor(SECOND);
    await userEvent.click(shown.getByRole("button", { name: signInAsLabel("lee") }));

    expect(seam.signInAs).toHaveBeenCalledExactlyOnceWith("team-of-lee");
    const link = await shown.findByRole("link", { name: openAsWords("lee") });
    expect(link.getAttribute("href")).toBe(testSignInAddress(TEST_TOKEN));
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
    expect(within(link.closest("tr")!).getByRole("button", { name: signInAsLabel("lee") })).toBeTruthy();
    expect(shown.getByText(openAsHint)).toBeTruthy();
  });

  it("S20.28 shows a bot's link only while he is the one picked", async () => {
    open(LEAGUES);
    await userEvent.click((await shownFor(FIRST)).getByRole("button", { name: signInAsLabel("alex") }));
    await screen.findByRole("link", { name: openAsWords("alex") });

    await userEvent.click(screen.getByRole("button", { name: signInAsLabel("sam") }));
    await screen.findByRole("link", { name: openAsWords("sam") });
    expect(screen.queryByRole("link", { name: openAsWords("alex") })).toBeNull();
    await pickLeague(SECOND);
    await pickLeague(FIRST);
    expect(screen.queryByRole("link", { name: openAsWords("sam") })).toBeNull();
  });

  it("S20.28 says why a sign-in was refused, and gives no link", async () => {
    const seam = open(LEAGUES);
    seam.signInAs.mockResolvedValue(notATestManager);
    await userEvent.click((await shownFor(FIRST)).getByRole("button", { name: signInAsLabel("alex") }));

    expect(await screen.findByText(notATestManager)).toBeTruthy();
    expect(screen.queryByRole("link", { name: openAsWords("alex") })).toBeNull();
  });

  it("S20.28 counts each league's bots, and offers one with none its bids and its reset alone", async () => {
    open(LEAGUES);
    const rows = (await shownIn()).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("cell").textContent)).toEqual(["2", "2", ""]);

    await pickLeague(REAL.name);
    const shown = await shownFor(REAL.name);
    for (const name of [nextWaiverRunWords, resetLeagueWords]) expect(shown.getByRole("button", { name })).toBeTruthy();
    expect(screen.queryByText(signInAsTitle)).toBeNull();
  });

  it("S20.28 shows the bots cell loading until the bots land, never as no bots", async () => {
    const testLeagues = { leagues: LEAGUES.map(({ leagueId, leagueName }) => ({ leagueId, name: leagueName })), more: false };
    openApp(ADMIN_TEST_PATH, admin, { admin: { testMode: true, testLeagues, botsLoading: true } });
    const rows = (await shownIn()).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("cell").textContent)).toEqual([loadingWords, loadingWords]);
  });

  it("S20.28 says when the bots were read for only some leagues, and only then", async () => {
    open(LEAGUES, true);
    expect((await shownIn()).getByText(moreBotsWords)).toBeTruthy();
    cleanup();
    open(LEAGUES);
    expect((await shownIn()).queryByText(moreBotsWords)).toBeNull();
  });

  it("S20.27 opens the league just made", async () => {
    const seam = open(LEAGUES);
    seam.seed.mockResolvedValue({ leagueId: LEAGUES[1]!.leagueId, name: SECOND });
    await userEvent.click((await shownIn()).getByRole("button", { name: seedLeagueWords }));
    expect(await panel(SECOND)).toBeTruthy();
  });
});
