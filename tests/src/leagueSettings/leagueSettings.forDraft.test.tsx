// League settings' save bar says what counts for the league's draft at once, not from the next
// gameweek (#4450): the draft's own settings until it is over (S04.30, S04.43), and before it starts
// the squad rules too (S04.1), while other settings keep their gameweek (S03.11).

import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { missedPicksLabel, savedWords, squadMaximumLabel } from "../../../src/leagueSettings/words";
import { fill, openedOn, openTab, save } from "../../support/src/leagueSettingsScreen.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";

/** The bar's line saying when the edits apply, read whole. */
const appliesLine = (words: string) => screen.queryByText((_, element) => element?.tagName === "SPAN" && element.textContent === words);

describe("a draft still to come", () => {
  const toCome = { draftParts: ["draft", "squad"] };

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
