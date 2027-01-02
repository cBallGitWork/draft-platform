// The dashboard's Clubs tab (#838, #2271; spec/15, The admin): every club's shirt, one with no colours
// first, and the admin sets any club's two colours and pattern.

import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { clubColourRefusals } from "../../../convex/football/clubs/clubKits";
import {
  clubsTitle,
  patternWords,
  pickClubLabel,
  pickColourWords,
  primaryLabel,
  saveWords,
  secondaryLabel,
  uncolouredWords,
  whiteUntilSetWords,
} from "../../../src/admin/clubsTab/words";
import { ADMIN_CLUBS_PATH } from "../../../src/admin/paths";
import type { PositionsQueue } from "../../../src/admin/seam";
import { EMPTY_QUEUE } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

const ARSENAL = { clubId: 3, name: "Arsenal", colours: { primary: "#E50107", secondary: "#FFFFFF", pattern: "plain" as const } };
/** Promoted, with no colours held yet. */
const WREXHAM = { clubId: 999, name: "Wrexham", colours: null };

const openClubs = (clubs: PositionsQueue["clubs"]) => openApp(ADMIN_CLUBS_PATH, admin, { admin: { queue: { ...EMPTY_QUEUE, clubs } } });
/** Each club's row, without the column heads. */
const clubRows = async () => within(await screen.findByRole("table", { name: clubsTitle })).getAllByRole("row").slice(1);
const colour = (label: string) => screen.getByLabelText(label, { selector: "input" }) as HTMLInputElement;

describe("club colours", () => {
  it("lists a club with no colours first, saying so", async () => {
    openClubs([ARSENAL, WREXHAM]);
    const [first, second] = await clubRows();
    expect(first.textContent).toBe(`${WREXHAM.name}${whiteUntilSetWords}${whiteUntilSetWords}${uncolouredWords}`);
    expect(second.textContent).toBe(`${ARSENAL.name}${ARSENAL.colours.primary}${ARSENAL.colours.secondary}${patternWords.plain}`);
  });

  it("starts on a club with no colours, and saves the colours and pattern chosen for it", async () => {
    const app = openClubs([ARSENAL, WREXHAM]);
    await screen.findByRole("region", { name: WREXHAM.name });
    const save = screen.getByRole("button", { name: saveWords }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.input(colour(primaryLabel), { target: { value: "#d71920" } });
    fireEvent.input(colour(secondaryLabel), { target: { value: "#000000" } });
    await userEvent.click(screen.getByRole("radio", { name: patternWords.stripes }));
    await userEvent.click(save);
    expect(app.admin.setClubColours).toHaveBeenCalledExactlyOnceWith(WREXHAM.clubId, { primary: "#d71920", secondary: "#000000", pattern: "stripes" });
  });

  it("starts from a chosen club's colours as held", async () => {
    const app = openClubs([ARSENAL, WREXHAM]);
    await userEvent.click(await screen.findByRole("button", { name: pickClubLabel(ARSENAL.name) }));
    expect(colour(primaryLabel).value).toBe("#e50107");
    await userEvent.click(screen.getByRole("button", { name: saveWords }));
    expect(app.admin.setClubColours).toHaveBeenCalledExactlyOnceWith(ARSENAL.clubId, ARSENAL.colours);
  });

  it("takes a colour typed as its code, saving only a whole one, and says beside Save why one was refused", async () => {
    const app = openClubs([ARSENAL]);
    app.admin.setClubColours.mockResolvedValueOnce(clubColourRefusals.notAColour);
    const panel = within(await screen.findByRole("region", { name: ARSENAL.name }));
    const [code] = panel.getAllByPlaceholderText(pickColourWords);
    const save = panel.getByRole("button", { name: saveWords }) as HTMLButtonElement;
    await userEvent.clear(code);
    await userEvent.type(code, "#1234");
    expect(save.disabled).toBe(true);
    await userEvent.type(code, "56");
    await userEvent.click(save);
    expect(app.admin.setClubColours).toHaveBeenCalledExactlyOnceWith(ARSENAL.clubId, { ...ARSENAL.colours, primary: "#123456" });
    expect((await panel.findByRole("alert")).textContent).toBe(clubColourRefusals.notAColour);
  });
});
