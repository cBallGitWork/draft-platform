// Scouting's list a page at a time (the approved picture): 17 players, "1 to 17 of 40" and "Next 17".
// The list is read once and paged in the browser, so a page turned asks the server nothing; the
// sort, the filters and find by name all work on everyone, not only the page shown.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextPageWords, pageShownWords, previousPageWords } from "../../../src/shared/controls/words";
import { playerCardLinkWords, columns, compareWithAnotherWords, COMPARE_TITLE, countWords, nameLabel, positionLabel } from "../../../src/scouting/words";
import { POSITION_NAMES } from "../../../src/shared/words";
import { columnHeadIn } from "../../support/src/columnHeads";
import { HELD, namesShown, openOnAll, RICE, rowOf, SAKA, table } from "../../support/src/scoutingScreen.harness";

const PAGE = 17;
const EVERYONE = 40;
/** "P01" to "P40", each a point fewer than the one before, every fourth a winger. */
const nameAt = (place: number) => `P${String(place).padStart(2, "0")}`;
const namesFrom = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, at) => nameAt(first + at));
const PLAYERS = Array.from({ length: EVERYONE }, (_, at) => ({
  ...(at % 4 === 0 ? SAKA : RICE),
  playerId: at + 1,
  name: nameAt(at + 1),
  fullName: `${nameAt(at + 1)} in full`,
  points: EVERYONE - at,
  seasonPoints: EVERYONE - at,
}));
const open = () => openOnAll({ ...HELD, players: PLAYERS });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const shown = (first: number, last: number, of = EVERYONE) => screen.getByText(pageShownWords(first, last, of));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe("turning pages", () => {
  it("shows the first 17 of everyone, then the next 17, the last few, and back, asking the server nothing", async () => {
    const app = await open();
    expect(namesShown()).toEqual(namesFrom(1, PAGE));
    expect(shown(1, PAGE)).toBeTruthy();
    expect(screen.queryByText(countWords(EVERYONE))).toBeNull();
    expect(screen.queryByRole("button", { name: previousPageWords(PAGE) })).toBeNull();
    const asked = new Set(app.scouting.usePlayersList.mock.calls.map((args) => JSON.stringify(args)));

    await press(nextPageWords(PAGE));
    expect(namesShown()).toEqual(namesFrom(18, 34));
    await press(nextPageWords(6));
    expect(namesShown()).toEqual(namesFrom(35, 40));
    expect(shown(35, 40)).toBeTruthy();
    await press(previousPageWords(PAGE));
    expect(namesShown()).toEqual(namesFrom(18, 34));
    expect(new Set(app.scouting.usePlayersList.mock.calls.map((args) => JSON.stringify(args)))).toEqual(asked);
  });

  it("says how many there are under the list when they fit on one page", async () => {
    await openOnAll({ ...HELD, players: PLAYERS.slice(0, PAGE) });
    const count = screen.getByText(countWords(PAGE));
    expect(table().compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the keyboard on the pager when the button pressed goes", async () => {
    await open();
    await press(nextPageWords(PAGE));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: nextPageWords(6) })));
    await press(nextPageWords(6));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: previousPageWords(PAGE) })));
  });

  it("says nothing of pages with everyone on one", async () => {
    await openOnAll();
    expect(screen.queryByRole("button", { name: /^Next/ })).toBeNull();
    expect(screen.queryByText(pageShownWords(1, 3, 3))).toBeNull();
  });
});

describe("paging with the rest of the list", () => {
  it("a sort orders everyone and opens on the first page", async () => {
    await open();
    await press(nextPageWords(PAGE));
    await userEvent.click(within(columnHeadIn(table(), columns.name)).getByRole("button"));
    await userEvent.click(within(columnHeadIn(table(), columns.name)).getByRole("button"));
    const reversed = namesFrom(1, EVERYONE).toReversed().slice(0, PAGE);
    expect([namesFrom(1, PAGE), reversed]).toContainEqual(namesShown());
    expect(shown(1, PAGE)).toBeTruthy();
  });

  it("a filter keeps from everyone and opens on the first page", async () => {
    await open();
    await press(nextPageWords(PAGE));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: positionLabel }), POSITION_NAMES.W);
    expect(namesShown()).toEqual(PLAYERS.filter((_, at) => at % 4 === 0).map(({ name }) => name));
  });

  it("find by name looks through everyone, not just the page", async () => {
    await open();
    await userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "P39");
    expect(namesShown()).toEqual(["P39"]);
  });

  it("a selected player's panel stays while his page isn't shown, and he can be compared with one on another", async () => {
    const app = await open();
    await userEvent.click(rowOf("P01"));
    await press(nextPageWords(PAGE));
    expect(namesShown()).not.toContain("P01");
    expect(screen.getByRole("link", { name: playerCardLinkWords })).toBeTruthy();
    await press(compareWithAnotherWords);
    await press(nextPageWords(6));
    await userEvent.click(rowOf("P40"));
    expect(screen.getByRole("region", { name: COMPARE_TITLE })).toBeTruthy();
    expect(app.scouting.useComparison.mock.lastCall![1]).toEqual([1, 40]);
  });
});
