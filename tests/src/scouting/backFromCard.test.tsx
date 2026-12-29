// A player's card is its own page with Back (S12.66): Back from it finds Scouting's list as the
// manager left it, its filters, stat, sort, period, name and page (#4462), while a visit from the
// menu opens it as new.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextPageWords, pageShownWords } from "../../../src/shared/controls/words";
import { availabilityWords, columns, nameLabel, noStatWords, periodLabel, periodWords, statLabel } from "../../../src/scouting/words";
import { menuWords } from "../../../src/shared/words";
import { columnHeadIn } from "../../support/src/columnHeads";
import { HELD, lastAsk, namesShown, openOnAll, RICE, table } from "../../support/src/scoutingScreen.harness";

const EVERYONE = 40;
const nameAt = (place: number) => `P${String(place).padStart(2, "0")}`;
const PLAYERS = Array.from({ length: EVERYONE }, (_, at) => ({ ...RICE, code: at + 1, name: nameAt(at + 1), fullName: `${nameAt(at + 1)} in full`, points: EVERYONE - at }));
const combobox = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const nameBox = () => screen.getByLabelText<HTMLInputElement>(nameLabel);

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Back from a player's card", () => {
  it("S12.66: brings Scouting back with its filters, stat, sort, period, name and page, and the menu opens it as new (#4462)", async () => {
    const app = await openOnAll({ ...HELD, players: PLAYERS });
    await userEvent.selectOptions(combobox(statLabel), "Tackles");
    await userEvent.click(within(columnHeadIn(table(), columns.name)).getByRole("button"));
    await userEvent.selectOptions(combobox(periodLabel), periodWords.last6);
    await userEvent.type(nameBox(), "P");
    await userEvent.click(screen.getByRole("button", { name: nextPageWords(17) }));
    expect(namesShown()[0]).toBe(nameAt(18));
    const asked = lastAsk(app).slice(1, 5);

    await userEvent.click(screen.getByRole("link", { name: nameAt(18) }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    app.back();

    expect((await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.all })).checked).toBe(true);
    expect(combobox(statLabel).value).not.toBe("");
    expect(combobox(periodLabel).value).toBe("last6");
    expect(nameBox().value).toBe("P");
    expect(lastAsk(app).slice(1, 5)).toEqual(asked);
    expect(await screen.findByText(pageShownWords(18, 34, EVERYONE))).toBeTruthy();
    expect(namesShown()[0]).toBe(nameAt(18));

    await userEvent.click(screen.getByRole("link", { name: menuWords.table }));
    await waitFor(() => expect(screen.queryByLabelText(nameLabel)).toBeNull());
    await userEvent.click(screen.getByRole("link", { name: menuWords.scouting }));
    expect((await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.freeAgents })).checked).toBe(true);
    expect(within(combobox(statLabel)).getByRole<HTMLOptionElement>("option", { name: noStatWords }).selected).toBe(true);
    expect(nameBox().value).toBe("");
  });
});
