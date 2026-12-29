// Each competition's booking limits on the dashboard's Settings tab (spec/05 S05.60): the admin
// edits, adds and takes off limits, each competition saving its own.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { firstBookingLimits } from "../../../convex/admin/bookingLimitDefaults";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ADMIN_SETTINGS_PATH } from "../../../src/admin/paths";
import { addBookingLimitWords, bookingLimitLabel, bookingLimitsOvertakenWords, bookingLimitsTitle, noBookingLimitsWords, removeBookingLimitLabel, saveWords } from "../../../src/admin/settingsTab/words";
import { PREMIER_LEAGUE_TITLE } from "../../../src/competition/words";
import { BookingLimits } from "../../../src/admin/settingsTab/BookingLimits";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";
import { fakeAdmin } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

const PREMIER = { competition: PREMIER_LEAGUE, name: PREMIER_LEAGUE_TITLE, limits: [...firstBookingLimits(PREMIER_LEAGUE)] };
const SCOTTISH_LIMITS = { competition: SCOTTISH, name: "Scottish Premiership", limits: [] };

async function competitionTable(name: string) {
  const panel = await screen.findByRole("region", { name: bookingLimitsTitle });
  const form = within(panel).getByRole("heading", { name }).closest("form") as HTMLFormElement;
  const box = (row: number, column: "bookings" | "banMatches" | "byClubMatch") => within(form).getByRole("spinbutton", { name: bookingLimitLabel(name, row, column) }) as HTMLInputElement;
  return { form: within(form), box };
}

describe("booking limits", () => {
  it("S05.60: shows the Premier League's 5, 10 and 15, the last with no match, and none for another competition", async () => {
    openApp(ADMIN_SETTINGS_PATH, admin, { admin: { bookingLimits: [PREMIER, SCOTTISH_LIMITS] } });
    const { box } = await competitionTable(PREMIER_LEAGUE_TITLE);
    expect([0, 1, 2].map((row) => [box(row, "bookings").value, box(row, "banMatches").value, box(row, "byClubMatch").value])).toEqual([
      ["5", "1", "19"],
      ["10", "2", "32"],
      ["15", "3", ""],
    ]);
    expect((await competitionTable("Scottish Premiership")).form.queryByText(noBookingLimitsWords)).not.toBeNull();
  });

  it("S05.60: Save is greyed until a limit changes, and again once it's put back; a competition with none has no Save", async () => {
    openApp(ADMIN_SETTINGS_PATH, admin, { admin: { bookingLimits: [PREMIER, SCOTTISH_LIMITS] } });
    const { form, box } = await competitionTable(PREMIER_LEAGUE_TITLE);
    const save = form.getByRole("button", { name: saveWords }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await userEvent.type(box(2, "byClubMatch"), "38");
    expect(save.disabled).toBe(false);
    await userEvent.clear(box(2, "byClubMatch"));
    expect(save.disabled).toBe(true);
    const scottish = (await competitionTable("Scottish Premiership")).form;
    expect(scottish.getAllByRole("button").map((button) => button.textContent)).toEqual([addBookingLimitWords]);
  });

  it("S05.60: saves a competition's limits as edited, one taken off and one added", async () => {
    const app = openApp(ADMIN_SETTINGS_PATH, admin, { admin: { bookingLimits: [PREMIER, SCOTTISH_LIMITS] } });
    const { form, box } = await competitionTable(PREMIER_LEAGUE_TITLE);
    await userEvent.click(form.getByRole("button", { name: removeBookingLimitLabel(PREMIER_LEAGUE_TITLE, 2, "15") }));
    await userEvent.clear(box(0, "bookings"));
    await userEvent.type(box(0, "bookings"), "4");
    await userEvent.click(form.getByRole("button", { name: addBookingLimitWords }));
    await userEvent.type(box(2, "bookings"), "12");
    await userEvent.type(box(2, "banMatches"), "3");
    await userEvent.click(form.getByRole("button", { name: saveWords }));

    expect(app.admin.saveBookingLimits).toHaveBeenCalledExactlyOnceWith(PREMIER_LEAGUE, [
      { bookings: 4, banMatches: 1, byClubMatch: 19 },
      { bookings: 10, banMatches: 2, byClubMatch: 32 },
      { bookings: 12, banMatches: 3 },
    ]);
  });

  it("#4356: untouched limits follow a change made elsewhere, and edits made over the older set aren't saved", async () => {
    const seam = fakeAdmin({ bookingLimits: [PREMIER, SCOTTISH_LIMITS] });
    const panel = render(<BookingLimits seam={seam} />);
    /** Elsewhere, the Premier League's first limit becomes `bookings`, and the live limits arrive. */
    const moved = (bookings: number) => {
      seam.useBookingLimits.mockReturnValue([{ ...PREMIER, limits: [{ ...PREMIER.limits[0], bookings }, ...PREMIER.limits.slice(1)] }, SCOTTISH_LIMITS]);
      panel.rerender(<BookingLimits seam={seam} />);
    };
    const { form, box } = await competitionTable(PREMIER_LEAGUE_TITLE);
    moved(6);
    expect(box(0, "bookings").value).toBe("6");
    await userEvent.type(box(2, "byClubMatch"), "38");
    moved(7);
    await userEvent.click(form.getByRole("button", { name: saveWords }));

    expect((await form.findByRole("alert")).textContent).toBe(bookingLimitsOvertakenWords);
    expect(seam.saveBookingLimits).not.toHaveBeenCalled();
  });
});
