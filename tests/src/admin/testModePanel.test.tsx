// Test mode's panel on the admin's dashboard (spec/20 S20.25, S20.26; #3081): shown only while the
// server says test mode is on, and its first tool sets a gameweek's deadline.

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ADMIN_PATH } from "../../../src/admin/paths";
import { commissionerAsksTitle, deadlineSetWords, moveGameweekLabel, setDeadlineWords, testDeadlineLabel, testModeTitle } from "../../../src/admin/words";
import { admin, openApp } from "../../support/src/shell.harness";

describe("test mode's panel", () => {
  it("S20.25 shows no panel while test mode is off, as on the live site", async () => {
    openApp(ADMIN_PATH, admin, { admin: {} });
    await screen.findByText(commissionerAsksTitle);
    expect(screen.queryByText(testModeTitle)).toBeNull();
  });

  it("S20.26 sets the gameweek's deadline to the time typed, read in the admin's own zone", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true } });
    await screen.findByText(testModeTitle);
    // Move a match's panel has a Gameweek box too: this one is test mode's, its last.
    await userEvent.type(screen.getAllByLabelText(moveGameweekLabel).at(-1)!, "16");
    fireEvent.change(screen.getByLabelText(testDeadlineLabel), { target: { value: "2026-12-12T14:00" } });
    await userEvent.click(screen.getByRole("button", { name: setDeadlineWords }));

    expect(app.admin.setDeadline).toHaveBeenCalledExactlyOnceWith(16, new Date("2026-12-12T14:00").getTime());
    expect(await screen.findByText(deadlineSetWords(16))).toBeTruthy();
  });
});
