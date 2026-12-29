// The site's own settings on the dashboard's Settings tab (#1555, #2271; spec/15, The admin): the stat-correction
// window (spec/07), each team's scouts (spec/19) and matchday mode's hours (spec/12), saved together.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FIRST_PLATFORM_SETTINGS, settingRefusals } from "../../../convex/admin/platformSettingDefaults";
import { FEED_SCHEDULES, FEEDS, lateAfterMs, lateAfterSetting, type Feed } from "../../../convex/football/feed/feedSchedule";
import { MINUTE_MS } from "../../../convex/shared/time";
import { ADMIN_SETTINGS_PATH } from "../../../src/admin/paths";
import { SettingsTab } from "../../../src/admin/settingsTab/SettingsTab";
import {
  feedRunsWords,
  flagAfterLabel,
  lateAfterLabel,
  lateFeedsTitle,
  lengthWords,
  removeAfterLabel,
  saveWords,
  settingsSavedWords,
  showPlayerPhotosLabel,
  siteSettingLabels,
  siteSettingsTitle,
  thresholdsTitle,
} from "../../../src/admin/settingsTab/words";
import { loadingWords } from "../../../src/admin/words";
import { EMPTY_QUEUE, fakeAdmin, type AdminData } from "../../support/src/admin.harness";
import { descriptionOf } from "../../support/src/describedBy";
import { admin, openApp } from "../../support/src/shell.harness";

const openDashboard = (data: AdminData = {}) => openApp(ADMIN_SETTINGS_PATH, admin, { admin: data });

/** The tab on its own, and `becomes`, which has it read its live data again after `change`. */
function openSettingsTab(data: AdminData) {
  const seam = fakeAdmin(data);
  const tab = render(<SettingsTab seam={seam} />);
  const becomes = (change: () => void) => {
    change();
    tab.rerender(<SettingsTab seam={seam} />);
  };
  return { seam, becomes };
}

async function settingsPanel() {
  const panel = await screen.findByRole("region", { name: siteSettingsTitle });
  const input = (name: keyof typeof siteSettingLabels) => within(panel).getByRole("spinbutton", { name: siteSettingLabels[name] }) as HTMLInputElement;
  return { panel, input };
}

/** Late feeds' panel, and a feed's box in it. */
async function lateFeedsPanel() {
  const panel = await screen.findByRole("region", { name: lateFeedsTitle });
  const input = (feed: Feed) => within(panel).getByRole("spinbutton", { name: lateAfterLabel(feed) }) as HTMLInputElement;
  return { panel, input };
}

describe("the site's settings", () => {
  it("shows the stat-correction window, each team's scouts and matchday mode's hours", async () => {
    openDashboard({ platformSettings: { ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 45, scoutsPerTeam: 4, matchdayHoursBefore: 5, matchdayHoursAfter: 1 } });
    const { input } = await settingsPanel();
    const shown = (["statCorrectionWindowMinutes", "scoutsPerTeam", "matchdayHoursBefore", "matchdayHoursAfter"] as const).map((name) => input(name).value);
    expect(shown).toEqual(["0.75", "4", "5", "1"]);
  });

  it("saves them together, with what was typed", async () => {
    const app = openDashboard();
    const { panel, input } = await settingsPanel();
    await userEvent.clear(input("statCorrectionWindowMinutes"));
    await userEvent.type(input("statCorrectionWindowMinutes"), "1.5");
    await userEvent.clear(input("scoutsPerTeam"));
    await userEvent.type(input("scoutsPerTeam"), "2");
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));

    expect(app.admin.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({ ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 90, scoutsPerTeam: 2 });
  });

  it("S15.10: shows each feed's expected gap in minutes, its schedule's until set, and saves one changed", async () => {
    const app = openDashboard({ platformSettings: { ...FIRST_PLATFORM_SETTINGS, [lateAfterSetting("sportmonksLive")]: 15 } });
    const { panel, input } = await lateFeedsPanel();
    expect(FEEDS.map((feed) => input(feed).value)).toEqual(
      FEEDS.map((feed) => String(feed === "sportmonksLive" ? 15 : lateAfterMs(FEED_SCHEDULES[feed]) / MINUTE_MS)),
    );
    await userEvent.clear(input("sportmonks"));
    await userEvent.type(input("sportmonks"), "720");
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));

    expect(app.admin.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({
      ...FIRST_PLATFORM_SETTINGS,
      [lateAfterSetting("sportmonksLive")]: 15,
      [lateAfterSetting("sportmonks")]: 720,
    });
  });

  it("says how often each feed runs", async () => {
    openDashboard();
    const { panel } = await lateFeedsPanel();
    const runs = within(panel).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[1].textContent);
    expect(runs).toEqual(FEEDS.map((feed) => feedRunsWords[feed]));
    expect([feedRunsWords.matchStats, feedRunsWords.sportmonks, feedRunsWords.sportmonksPositions]).toEqual(["Every 10 minutes", "Every 6 hours", "Daily, 6am"]);
  });

  it("shows why a setting was refused", async () => {
    const app = openDashboard();
    const refused = settingRefusals.scoutsPerTeam(-1);
    app.admin.savePlatformSettings.mockResolvedValueOnce(refused);
    const { panel } = await settingsPanel();
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));
    expect((await within(panel).findByRole("alert")).textContent).toBe(refused);
  });

  it("S15.14: an expected gap of 0 is refused with a plain line on its field", async () => {
    const app = openDashboard();
    const { panel, input } = await lateFeedsPanel();
    const gap = input("sportmonks");
    const refused = settingRefusals[lateAfterSetting("sportmonks")](0);
    app.admin.savePlatformSettings.mockResolvedValueOnce(refused);
    await userEvent.clear(gap);
    await userEvent.type(gap, "0");
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));

    expect((await screen.findByRole("alert")).textContent).toBe(refused);
    expect(descriptionOf(gap)).toBe(refused);
    expect(gap.nextElementSibling?.textContent).toBe(refused);
    expect(descriptionOf(input("sportmonksLive"))).toBe("");
  });

  it("says beside Save that a save was made", async () => {
    openDashboard();
    const { panel } = await settingsPanel();
    expect(within(panel).queryByText(settingsSavedWords)).toBeNull();
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));
    expect(await within(panel).findByText(settingsSavedWords)).toBeTruthy();
  });

  it("says a feed's minutes in hours and minutes, and nothing for no whole number", () => {
    expect([1, 60, 390, 1440].map((minutes) => lengthWords(String(minutes)))).toEqual(["1 minute", "1 hour", "6 hours 30 minutes", "24 hours"]);
    expect(["", "0", "1.5", "-3"].map(lengthWords)).toEqual(["", "", "", ""]);
  });

  it("S12.46: shows the photos tick box, ticked until turned off, and saves it with the rest", async () => {
    const app = openDashboard();
    const { panel } = await settingsPanel();
    const photos = within(panel).getByRole("checkbox", { name: showPlayerPhotosLabel }) as HTMLInputElement;
    expect(photos.checked).toBe(true);
    await userEvent.click(photos);
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));

    expect(app.admin.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({ ...FIRST_PLATFORM_SETTINGS, showPlayerPhotos: false });
  });

  it("#4356: a box left alone follows a setting changed underneath it, and is saved as it now is", async () => {
    const { seam, becomes } = openSettingsTab({ platformSettings: { ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 60 } });
    const { panel, input } = await settingsPanel();
    const changed = { ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 360, showPlayerPhotos: false };
    becomes(() => seam.usePlatformSettings.mockReturnValue(changed));
    expect(input("statCorrectionWindowMinutes").value).toBe("6");
    await userEvent.clear(input("scoutsPerTeam"));
    await userEvent.type(input("scoutsPerTeam"), "2");
    await userEvent.click(within(panel).getByRole("button", { name: saveWords }));

    expect(seam.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({ ...changed, scoutsPerTeam: 2 });
  });

  it("#4356: a threshold left alone follows one changed underneath it, and is saved as it now is", async () => {
    const { seam, becomes } = openSettingsTab({ queue: { ...EMPTY_QUEUE, thresholds: { flagAfter: 3, removeAfter: 6 } } });
    const panel = within(await screen.findByRole("region", { name: thresholdsTitle }));
    becomes(() => seam.useQueue.mockReturnValue({ ...EMPTY_QUEUE, thresholds: { flagAfter: 4, removeAfter: 6 } }));
    const removeAfter = panel.getByRole("spinbutton", { name: removeAfterLabel });
    expect((panel.getByRole("spinbutton", { name: flagAfterLabel }) as HTMLInputElement).value).toBe("4");
    await userEvent.clear(removeAfter);
    await userEvent.type(removeAfter, "8");
    await userEvent.click(panel.getByRole("button", { name: saveWords }));

    expect(seam.setChangeThresholds).toHaveBeenCalledExactlyOnceWith({ flagAfter: 4, removeAfter: 8 });
  });

  it("says so while they load", async () => {
    openDashboard({ settingsLoading: true });
    expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
    expect(screen.queryByRole("region", { name: siteSettingsTitle })).toBeNull();
  });
});
