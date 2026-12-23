// The site's own settings on the admin's dashboard (#1555; spec/15, The admin): the stat-correction
// window (spec/07), each team's scouts (spec/19) and matchday mode's hours (spec/12), saved together.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FIRST_PLATFORM_SETTINGS, settingRefusals } from "../../../convex/admin/platformSettingDefaults";
import { FEED_SCHEDULES, FEEDS, lateAfterMs, lateAfterSetting } from "../../../convex/shared/feedSchedule";
import { MINUTE_MS } from "../../../convex/shared/time";
import { ADMIN_PATH } from "../../../src/admin/paths";
import { saveSiteSettingsWords, showPlayerPhotosLabel, siteSettingLabels, siteSettingsLoadingWords, siteSettingsTitle } from "../../../src/admin/words";
import type { AdminData } from "../../support/src/admin.harness";
import { descriptionOf } from "../../support/src/describedBy";
import { admin, openApp } from "../../support/src/shell.harness";

const openDashboard = (data: AdminData = {}) => openApp(ADMIN_PATH, admin, { admin: data });

async function settingsPanel() {
  const panel = await screen.findByRole("region", { name: siteSettingsTitle });
  const input = (name: keyof typeof siteSettingLabels) => within(panel).getByRole("spinbutton", { name: siteSettingLabels[name] }) as HTMLInputElement;
  return { panel, input };
}

describe("the site's settings", () => {
  it("shows the stat-correction window, each team's scouts and matchday mode's hours", async () => {
    openDashboard({ platformSettings: { ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 45, scoutsPerTeam: 4, matchdayHoursBefore: 5, matchdayHoursAfter: 1 } });
    const { input } = await settingsPanel();
    const shown = (["statCorrectionWindowMinutes", "scoutsPerTeam", "matchdayHoursBefore", "matchdayHoursAfter"] as const).map((name) => input(name).value);
    expect(shown).toEqual(["45", "4", "5", "1"]);
  });

  it("saves them together, with what was typed", async () => {
    const app = openDashboard();
    const { panel, input } = await settingsPanel();
    await userEvent.clear(input("statCorrectionWindowMinutes"));
    await userEvent.type(input("statCorrectionWindowMinutes"), "90");
    await userEvent.clear(input("scoutsPerTeam"));
    await userEvent.type(input("scoutsPerTeam"), "2");
    await userEvent.click(within(panel).getByRole("button", { name: saveSiteSettingsWords }));

    expect(app.admin.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({ ...FIRST_PLATFORM_SETTINGS, statCorrectionWindowMinutes: 90, scoutsPerTeam: 2 });
  });

  it("S15.10: shows each feed's expected gap in minutes, its schedule's until set, and saves one changed", async () => {
    const app = openDashboard({ platformSettings: { ...FIRST_PLATFORM_SETTINGS, [lateAfterSetting("sportmonksLive")]: 15 } });
    const { panel, input } = await settingsPanel();
    expect(FEEDS.map((feed) => input(lateAfterSetting(feed)).value)).toEqual(
      FEEDS.map((feed) => {
        const schedule = FEED_SCHEDULES[feed];
        // One no cron runs has no gap to go by, so shows the fewest a gap can be.
        const minutes = schedule === null ? 1 : lateAfterMs(schedule) / MINUTE_MS;
        return String(feed === "sportmonksLive" ? 15 : minutes);
      }),
    );
    await userEvent.clear(input(lateAfterSetting("football")));
    await userEvent.type(input(lateAfterSetting("football")), "720");
    await userEvent.click(within(panel).getByRole("button", { name: saveSiteSettingsWords }));

    expect(app.admin.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({
      ...FIRST_PLATFORM_SETTINGS,
      [lateAfterSetting("sportmonksLive")]: 15,
      [lateAfterSetting("football")]: 720,
    });
  });

  it("shows why a setting was refused", async () => {
    const app = openDashboard();
    const refused = settingRefusals.scoutsPerTeam(-1);
    app.admin.savePlatformSettings.mockResolvedValueOnce(refused);
    await userEvent.click(await screen.findByRole("button", { name: saveSiteSettingsWords }));
    expect((await screen.findByRole("alert")).textContent).toBe(refused);
  });

  it("S15.14: an expected gap of 0 is refused with a plain line on its field", async () => {
    const app = openDashboard();
    const { panel, input } = await settingsPanel();
    const gap = input(lateAfterSetting("football"));
    const refused = settingRefusals[lateAfterSetting("football")](0);
    app.admin.savePlatformSettings.mockResolvedValueOnce(refused);
    await userEvent.clear(gap);
    await userEvent.type(gap, "0");
    await userEvent.click(within(panel).getByRole("button", { name: saveSiteSettingsWords }));

    expect((await screen.findByRole("alert")).textContent).toBe(refused);
    expect(descriptionOf(gap)).toBe(refused);
    expect(gap.nextElementSibling?.textContent).toBe(refused);
    expect(descriptionOf(input(lateAfterSetting("sportmonksLive")))).toBe("");
  });

  it("S12.46: shows the photos tick box, ticked until turned off, and saves it with the rest", async () => {
    const app = openDashboard();
    const { panel } = await settingsPanel();
    const photos = within(panel).getByRole("checkbox", { name: showPlayerPhotosLabel }) as HTMLInputElement;
    expect(photos.checked).toBe(true);
    await userEvent.click(photos);
    await userEvent.click(within(panel).getByRole("button", { name: saveSiteSettingsWords }));

    expect(app.admin.savePlatformSettings).toHaveBeenCalledExactlyOnceWith({ ...FIRST_PLATFORM_SETTINGS, showPlayerPhotos: false });
  });

  it("says so while they load", async () => {
    openDashboard({ settingsLoading: true });
    const panel = await screen.findByRole("region", { name: siteSettingsTitle });
    expect(within(panel).getByRole("status").textContent).toBe(siteSettingsLoadingWords);
  });
});
