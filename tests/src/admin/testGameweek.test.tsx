// Test mode's Play a gameweek panel (spec/20 S20.45 to S20.48; #3075, #3084): it plays the next
// gameweek or ends the one under way, and says how far that has got and what can't be undone.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { startRefusals } from "../../../convex/e2e/startGameweek";
import { ADMIN_PATH } from "../../../src/admin/paths";
import type { TestGameweek } from "../../../src/admin/testGameweek/seam";
import { fullTimeHint, fullTimeWords, playFirstHint, playHint, playWords, testGameweekTitle } from "../../../src/admin/testGameweek/words";
import { commissionerAsksTitle } from "../../../src/admin/words";
import { admin, openApp } from "../../support/src/shell.harness";

const PLAYING: TestGameweek = { gameweek: 19, how: "recording", state: "playing", recordedSeason: 2025, problem: null, leaguesLeft: [], matchesEnded: 6, matches: 10 };
const openWith = (testGameweek?: TestGameweek) => openApp(ADMIN_PATH, admin, { admin: { testMode: true, testGameweek } });
const press = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));

describe("test mode's gameweek panel", () => {
  it("S20.25 isn't there while test mode is off, as on the live site", async () => {
    openApp(ADMIN_PATH, admin, { admin: { testGameweek: PLAYING } });
    await screen.findByText(commissionerAsksTitle);
    expect(screen.queryByText(testGameweekTitle)).toBeNull();
  });

  it("S20.45 plays the next gameweek, and warns it can't be undone and not to press Next deadline first", async () => {
    const app = openWith();
    await press(playWords);
    expect(app.admin.testGameweek.play).toHaveBeenCalledOnce();
    expect(app.admin.testGameweek.fullTime).not.toHaveBeenCalled();
    expect(playHint).toContain("It can't be undone.");
    for (const hint of [playHint, playFirstHint, fullTimeHint]) expect(screen.getByText(hint)).toBeTruthy();
  });

  it("S20.48 ends the gameweek under way", async () => {
    const app = openWith();
    await press(fullTimeWords);
    expect(app.admin.testGameweek.fullTime).toHaveBeenCalledOnce();
    expect(app.admin.testGameweek.play).not.toHaveBeenCalled();
  });

  it("S20.48 says why when it is refused", async () => {
    const app = openWith();
    app.admin.testGameweek.fullTime.mockResolvedValue(startRefusals.resultsMissing(17));
    await press(fullTimeWords);
    expect(await screen.findByText("Gameweek 17's results aren't loaded yet. Load them first.")).toBeTruthy();
  });

  it.each<[string, Partial<TestGameweek>, string]>([
    ["S20.45 being played", {}, "Gameweek 19 is being played. 6 of 10 matches finished."],
    ["S20.47 played", { state: "done", matchesEnded: 10 }, "Gameweek 19 is finished. It was played from a recording of 2025/26, and real results won't change it."], // one-home-ok: what the admin reads is the check
    ["S20.48 being ended", { how: "fullTime", recordedSeason: null }, "Gameweek 19 is being ended. 6 of 10 matches finished."],
    ["S20.47 ended", { how: "fullTime", state: "done", recordedSeason: null }, "Gameweek 19 is over. Real results won't change it."], // one-home-ok: what the admin reads is the check
  ])("%s says so", async (_name, parts, words) => {
    openWith({ ...PLAYING, ...parts });
    expect(await screen.findByText(words)).toBeTruthy();
  });

  it.each([
    ["recording", "Gameweek 19 stopped part-way. Press Play the next gameweek to carry on, or Full time to end it as it stands."], // one-home-ok: what the admin reads is the check
    ["fullTime", "Gameweek 19 stopped part-way. Press Full time to carry on."],
  ] as const)("S20.45 says why a %s stopped, and what to press", async (how, words) => {
    openWith({ ...PLAYING, how, state: "stopped", problem: "Match 142 has no kick-off" });
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.getByText("Match 142 has no kick-off")).toBeTruthy();
  });

  it("S20.45 names the leagues whose bids or scores didn't settle", async () => {
    openWith({ ...PLAYING, state: "done", leaguesLeft: ["Pro League", "Mini beta"] });
    expect(await screen.findByText("Bids or scores didn't settle in: Pro League, Mini beta.")).toBeTruthy(); // one-home-ok: what the admin reads is the check
  });
});
