// Test mode's Test league panel on the admin's dashboard (spec/20 S20.27, S20.28; #3087, #3088):
// it seeds a league of bots, and gives a link that opens a tab signed in as the bot picked.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { TEST_LEAGUE_BOTS, TEST_LEAGUE_TEAMS } from "../../../convex/e2e/testLeagueLimits";
import { countInWords } from "../../../convex/shared/numberWords";
import { notATestManager } from "../../../convex/signIn/testManagerWords";
import { ADMIN_TEST_PATH } from "../../../src/admin/paths";
import type { BotLeagues } from "../../../src/admin/testLeague/seam";
import {
  botLabel,
  leagueSeededWords,
  noBotsWords,
  openAsHint,
  openAsWords,
  seedLeagueWords,
  signInAsWords,
  testLeagueTitle,
} from "../../../src/admin/testLeague/words";
import { testModeOffWords, moreTestLeaguesWords, testLeagueLabel } from "../../../src/admin/testTab/words";
import { testSignInAddress } from "../../../src/signIn/paths";
import { SEEDED_LEAGUE, TEST_TOKEN } from "../../support/src/admin.harness";
import { admin, openApp, panel } from "../../support/src/shell.harness";

const bot = (managerName: string, teamName: string) => ({ teamId: `team-of-${managerName}` as Id<"teams">, teamName, managerName });
const LEAGUES: BotLeagues["leagues"] = [
  { leagueId: "one" as Id<"leagues">, leagueName: "Test league 22 Dec, 9am", bots: [bot("alex", "Team 2"), bot("sam", "Team 3")] },
  { leagueId: "two" as Id<"leagues">, leagueName: "Test league 23 Dec, 5.05pm", bots: [bot("jamie", "Team 2"), bot("lee", "Team 3")] },
];

const open = (leagues: BotLeagues["leagues"] = [], more = false) => openApp(ADMIN_TEST_PATH, admin, { admin: { testMode: true, botLeagues: { leagues, more } } }).admin.testLeague;
/** What the Test league panel shows. */
const shownIn = async () => within(await panel(testLeagueTitle));

describe("test mode's Test league panel", () => {
  it("S20.27 isn't there while test mode is off, as on the live site", async () => {
    openApp(ADMIN_TEST_PATH, admin, { admin: { botLeagues: { leagues: LEAGUES, more: false } } });
    await screen.findByText(testModeOffWords);
    expect(screen.queryByText(testLeagueTitle)).toBeNull();
  });

  it("S20.27 says how many teams and bots a seed makes", async () => {
    open();
    expect((await shownIn()).getByText(new RegExp(`${TEST_LEAGUE_TEAMS}-team league: ${countInWords(TEST_LEAGUE_BOTS)} bots and you`))).toBeTruthy();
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
    expect((await shownIn()).getByText(noBotsWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: signInAsWords })).toBeNull();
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
    const shown = await shownIn();
    await userEvent.selectOptions(shown.getByLabelText(testLeagueLabel), LEAGUES[1]!.leagueName);
    await userEvent.selectOptions(shown.getByLabelText(botLabel), "lee (Team 3)");
    await userEvent.click(shown.getByRole("button", { name: signInAsWords }));

    expect(seam.signInAs).toHaveBeenCalledExactlyOnceWith("team-of-lee");
    const link = await shown.findByRole("link", { name: openAsWords("lee") });
    expect(link.getAttribute("href")).toBe(testSignInAddress(TEST_TOKEN));
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
    expect(shown.getByText(openAsHint)).toBeTruthy();
  });

  it("S20.28 shows a bot's link only while he is the one picked", async () => {
    open(LEAGUES);
    const shown = await shownIn();
    await userEvent.click(shown.getByRole("button", { name: signInAsWords }));
    await shown.findByRole("link", { name: openAsWords("alex") });

    await userEvent.selectOptions(shown.getByLabelText(botLabel), "sam (Team 3)");
    expect(shown.queryByRole("link")).toBeNull();
    await userEvent.selectOptions(shown.getByLabelText(testLeagueLabel), LEAGUES[1]!.leagueName);
    expect(shown.queryByRole("link")).toBeNull();
  });

  it("S20.28 says why a sign-in was refused, and gives no link", async () => {
    const seam = open(LEAGUES);
    seam.signInAs.mockResolvedValue(notATestManager);
    await userEvent.click((await shownIn()).getByRole("button", { name: signInAsWords }));

    expect(await screen.findByText(notATestManager)).toBeTruthy();
    expect(screen.queryByRole("link", { name: openAsWords("alex") })).toBeNull();
  });
});
