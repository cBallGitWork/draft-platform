// Test mode's Play a gameweek panel (spec/20 S20.46 to S20.48, S20.50; #3075, #3084): it plays the next
// gameweek or ends the one under way, and says how far that has got and what can't be undone.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { startRefusals } from "../../../convex/e2e/startGameweek";
import { ADMIN_TEST_PATH } from "../../../src/admin/paths";
import type { TestGameweek } from "../../../src/admin/testGameweek/seam";
import { fullTimeAsked, fullTimeHint, fullTimeWords, playAsked, playFirstHint, playHint, playWords, testGameweekTitle } from "../../../src/admin/testGameweek/words";
import { TestGameweekPanel } from "../../../src/admin/testGameweek/TestGameweekPanel";
import { cancelWords } from "../../../src/shared/controls/words";
import { testModeOffWords } from "../../../src/admin/testTab/words";
import { fakeAdmin } from "../../support/src/admin.harness";
import { pressAndSayYes, pressToAsk } from "../../support/src/confirm";
import { admin, openApp, panel } from "../../support/src/shell.harness";

const PLAYING: TestGameweek = { gameweek: 19, how: "recording", state: "playing", recordedSeason: 2025, problem: null, leaguesLeft: [], matchesEnded: 6, matches: 10 };
/** A stopped run's reason as Convex hands it on: the error's kind first, and where it was thrown after. */
const AS_THE_SERVER_SAYS_IT = "Uncaught Error: Leeds v Newcastle couldn't be finished, as some of its stats aren't whole\n    at handler (../convex/e2e/matchSteps.ts:50:11)";
const openWith = (testGameweek?: TestGameweek) => openApp(ADMIN_TEST_PATH, admin, { admin: { testMode: true, testGameweek } });
const play = () => pressAndSayYes(playWords, playAsked);
const endIt = () => pressAndSayYes(fullTimeWords, fullTimeAsked);

describe("test mode's gameweek panel", () => {
  it("S20.25 isn't there while test mode is off, as on the live site", async () => {
    openApp(ADMIN_TEST_PATH, admin, { admin: { testGameweek: PLAYING } });
    await screen.findByText(testModeOffWords);
    expect(screen.queryByText(testGameweekTitle)).toBeNull();
  });

  it("S20.50 plays the next gameweek, and warns it can't be undone and not to press Next deadline first", async () => {
    const app = openWith();
    await play();
    expect(app.admin.testGameweek.play).toHaveBeenCalledOnce();
    expect(app.admin.testGameweek.fullTime).not.toHaveBeenCalled();
    expect(playAsked.question).toContain("can't be undone"); // one-home-ok: what the admin reads is the check
    for (const hint of [playHint, playFirstHint, fullTimeHint]) expect(screen.getByText(hint)).toBeTruthy();
  });

  it("S20.48 ends the gameweek under way", async () => {
    const app = openWith();
    await endIt();
    expect(app.admin.testGameweek.fullTime).toHaveBeenCalledOnce();
    expect(app.admin.testGameweek.play).not.toHaveBeenCalled();
  });

  it("S20.48 S20.50 asks before either, and Cancel does neither", async () => {
    const app = openWith();
    for (const [label, asked] of [[playWords, playAsked], [fullTimeWords, fullTimeAsked]] as const) {
      await pressToAsk(label, asked);
      await userEvent.click(screen.getByRole("button", { name: cancelWords }));
    }
    expect(app.admin.testGameweek.play).not.toHaveBeenCalled();
    expect(app.admin.testGameweek.fullTime).not.toHaveBeenCalled();
  });

  it("S20.48 says why when it is refused", async () => {
    const app = openWith();
    app.admin.testGameweek.fullTime.mockResolvedValue(startRefusals.resultsMissing(17));
    await endIt();
    // In the panel, as the page's own strip is far above it.
    expect(await within(await panel(testGameweekTitle)).findByText("Gameweek 17's results aren't loaded yet. Load them first.")).toBeTruthy();
  });

  it("S20.50 drops a refusal once the gameweek has moved on", async () => {
    const { testGameweek: seam } = fakeAdmin({ testGameweek: PLAYING });
    seam.play.mockResolvedValue(startRefusals.alreadyPlaying(19));
    const view = render(<TestGameweekPanel seam={seam} />);
    await play();
    expect(await screen.findByText(startRefusals.alreadyPlaying(19))).toBeTruthy();

    seam.useLatest.mockReturnValue({ ...PLAYING, state: "done", matchesEnded: 10 });
    view.rerender(<TestGameweekPanel seam={seam} />);
    expect(screen.queryByText(startRefusals.alreadyPlaying(19))).toBeNull();
  });

  it.each<[string, Partial<TestGameweek>, string]>([
    ["S20.50 being played", {}, "Gameweek 19 is being played. 6 of 10 matches finished."],
    ["S20.47 played", { state: "done", matchesEnded: 10 }, "Gameweek 19 is finished. It was played from a recording of 2025/26, and real results won't change it."], // one-home-ok: what the admin reads is the check
    ["S20.50 what to do if it dies", {}, "Stuck for a few minutes? Press Play the next gameweek again."], // one-home-ok: what the admin reads is the check
    ["S20.48 what to do if it dies", { how: "fullTime", recordedSeason: null }, "Stuck for a few minutes? Press Full time again."], // one-home-ok: what the admin reads is the check
    ["S20.48 being ended", { how: "fullTime", recordedSeason: null }, "Gameweek 19 is being ended. 6 of 10 matches finished."],
    ["S20.47 ended", { how: "fullTime", state: "done", recordedSeason: null }, "Gameweek 19 is over. Real results won't change it."], // one-home-ok: what the admin reads is the check
  ])("%s says so", async (_name, parts, words) => {
    openWith({ ...PLAYING, ...parts });
    expect(await screen.findByText(words)).toBeTruthy();
  });

  it.each([
    ["recording", "Gameweek 19 stopped part-way. Leeds v Newcastle couldn't be finished, as some of its stats aren't whole. Press Play the next gameweek to carry on, or Full time to end it as it stands."], // one-home-ok: what the admin reads is the check
    ["fullTime", "Gameweek 19 stopped part-way. Leeds v Newcastle couldn't be finished, as some of its stats aren't whole. Press Full time to carry on."],
  ] as const)("S20.50 says why a %s stopped, and what to press", async (how, words) => {
    openWith({ ...PLAYING, how, state: "stopped", problem: AS_THE_SERVER_SAYS_IT });
    expect((await screen.findByText(words)).getAttribute("role")).toBe("status");
  });

  it("S20.50 says a run stopped with no reason given", async () => {
    openWith({ ...PLAYING, how: "fullTime", state: "stopped", problem: "" });
    expect(await screen.findByText("Gameweek 19 stopped part-way. Press Full time to carry on.")).toBeTruthy();
  });

  it("S20.50 names the leagues where a step failed", async () => {
    openWith({ ...PLAYING, state: "done", leaguesLeft: ["Pro League", "Mini beta"] });
    expect(await screen.findByText("Failed in Pro League, Mini beta. Check the Convex logs.")).toBeTruthy(); // one-home-ok: what the admin reads is the check
  });
});
