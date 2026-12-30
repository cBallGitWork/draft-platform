// League settings' save bar says what counts for the league's draft at once, not from the next
// gameweek (#4450): the draft's own settings until it is over (S04.30, S04.43), and before it starts
// its start date and the squad rules too (S04.1), while other settings keep their gameweek (S03.11).

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { formatWords, missedPicksLabel, pickClockLabel, savedWords, squadMaximumLabel } from "../../../src/leagueSettings/words";
import { fill, openedOn, openTab, radio, save, typeDate } from "../../support/src/leagueSettingsScreen.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";
import { FIRST_GAMEWEEK } from "../../../convex/gameweeks/usedGameweeks";

/** The bar's line saying when the edits apply, read whole. */
const appliesLine = (words: string) => screen.queryByText((_, element) => element?.tagName === "SPAN" && element.textContent === words);

describe("a draft still to come", () => {
  const toCome = { draftParts: ["draft", "squad"] };
  /** A start date, as the date box holds it. */
  const SATURDAY = "2037-08-15T19:00";

  it("a new start date alone applies to this draft, with no gameweek named", async () => {
    await openedOn("draft", toCome);
    typeDate(SATURDAY);

    expect(appliesLine("Changes apply to this draft")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  });

  it("a new start date with a new pick time applies to this draft", async () => {
    await openedOn("draft", toCome);
    typeDate(SATURDAY);
    await fill(pickClockLabel, "3");

    expect(appliesLine("Changes apply to this draft")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  });

  it("a new start date applies to this draft and a new format from the gameweek, said apart, and the save says so", async () => {
    await openedOn("draft", toCome);
    typeDate(SATURDAY);
    await openTab("fixtures");
    await userEvent.click(radio(formatWords.totalPoints));
    await openTab("draft");

    expect(appliesLine(`Draft settings apply to this draft, the rest from Gameweek ${CHANGES_FROM}`)).toBeTruthy();
    await save();
    const saved = `Saved. The draft settings apply to this draft, the rest from Gameweek ${CHANGES_FROM}, and the league gets a letter about it.`; // one-home-ok: pins the exact words a manager reads
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(saved));
  });

  it("S04.30: missed picks changed alone apply to this draft, and the save says so", async () => {
    await openedOn("draft", toCome);
    await fill(missedPicksLabel, "1");

    expect(appliesLine("Changes apply to this draft")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    await save();
    const saved = "Saved. The new settings apply to this draft, and the league gets a letter about it."; // one-home-ok: pins the exact words a manager reads
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(saved));
  });

  it("S04.1: a squad change with a draft setting applies to this draft too", async () => {
    await openedOn("draft", toCome);
    await fill(missedPicksLabel, "1");
    await openTab("squad");
    await fill(squadMaximumLabel, "20");

    expect(appliesLine("Changes apply to this draft")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  });

  describe("with signings still on the first rules (#4646)", () => {
    const signingsWait = { ...toCome, firstRulesFrom: FIRST_GAMEWEEK };

    it("S04.1: a squad change alone applies to this draft and to signings from the gameweek, and the save says so", async () => {
      await openedOn("squad", signingsWait);
      await fill(squadMaximumLabel, "20");

      expect(appliesLine(`Changes apply to this draft, signings from Gameweek ${CHANGES_FROM}`)).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
      await save();
      const saved = `Saved. The new settings apply to this draft, signings from Gameweek ${CHANGES_FROM}, and the league gets a letter about it.`; // one-home-ok: pins the exact words a manager reads
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe(saved));
    });

    it("S04.30: missed picks changed alone still apply to this draft alone", async () => {
      await openedOn("draft", signingsWait);
      await fill(missedPicksLabel, "1");

      expect(appliesLine("Changes apply to this draft")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    });
  });
});

describe("a draft paused", () => {
  const underWay = { draftParts: ["draft"] };

  it("S04.43: a draft setting applies to this draft and a squad change from the gameweek, said apart", async () => {
    await openedOn("draft", underWay);
    await fill(missedPicksLabel, "1");
    await openTab("squad");
    await fill(squadMaximumLabel, "20");

    expect(appliesLine(`Draft settings apply to this draft, the rest from Gameweek ${CHANGES_FROM}`)).toBeTruthy();
    await save();
    const saved = `Saved. The draft settings apply to this draft, the rest from Gameweek ${CHANGES_FROM}, and the league gets a letter about it.`; // one-home-ok: pins the exact words a manager reads
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(saved));
  });
});

it("S03.11: once the draft is over, a draft setting applies from the gameweek", async () => {
  await openedOn("draft", { draftParts: [] });
  await fill(missedPicksLabel, "1");

  expect(appliesLine(`Changes apply from Gameweek ${CHANGES_FROM}`)).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  await save();
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe(savedWords(CHANGES_FROM)));
});
