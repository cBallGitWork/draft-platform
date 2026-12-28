// My team's Tactics tab, saving while the lineup changes elsewhere (spec/05 `S05.55`, #2350): another
// Tactics tab's save reloads this one and says so; a change the site made (a signing, a trade, a
// draft pick) reloads it too, told by the In/Out line alone and never blamed on a tab (#4170).

import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { lineupRefusals } from "../../../../convex/lineup/lineupWords";
import { reloadedWords } from "../../../../src/myTeam/tactics/words";
import { openTactics } from "../../../support/src/tactics.harness";
import { ARRIZABALAGA, RAYA, SALIBA, SAVED, WHITE, nothingToUndo, onPitchNamed, openedPitch, swap } from "../../../support/src/tacticsScreen.harness";

/** White, on the bench, swapped in for Saliba, once the tab is up. */
const whiteForSaliba = () => swap(WHITE, SALIBA);

describe("Tactics open in two tabs (spec/05 `S05.55`)", () => {
  /** The lineup saved, last left by another tab's save. */
  const OTHER_TABS = openTactics({ ...SAVED, lineupEdit: "other:1" });
  const whiteOnPitch = () => onPitchNamed(WHITE.name);

  it("S05.55: another tab's save reloads the lineup, with no move of this tab's left to undo over it", async () => {
    const app = await openedPitch({ tactics: OTHER_TABS });
    await whiteForSaliba();
    expect(whiteOnPitch()).toBeTruthy();

    act(() => app.myTeam.serverHolds(openTactics({ ...SAVED, lineupEdit: "other:2" })));

    expect((await screen.findByRole("alert")).textContent).toBe(reloadedWords);
    expect(whiteOnPitch()).toBeNull();
    expect(nothingToUndo()).toBe(true);
  });

  it("S05.55, S05.88: a change the site made, with no tab's mark, reloads the lineup and never says another tab (#4170)", async () => {
    const app = await openedPitch({ tactics: OTHER_TABS });
    await whiteForSaliba();
    expect(whiteOnPitch()).toBeTruthy();

    act(() => app.myTeam.serverHolds(openTactics({ ...SAVED, lineupEdit: ":signing" })));

    await waitFor(() => expect(whiteOnPitch()).toBeNull());
    expect(screen.queryByText(reloadedWords)).toBeNull();
    expect(nothingToUndo()).toBe(true);
  });

  it("S05.55, S05.88: a move the server refuses for the site's change reloads, in its words with no tab in them (#4170)", async () => {
    await openedPitch({ tactics: OTHER_TABS, saveAnswer: lineupRefusals.changedBySite });
    await whiteForSaliba();

    expect((await screen.findByRole("alert")).textContent).toBe(lineupRefusals.changedBySite);
    expect(whiteOnPitch()).toBeNull();
  });

  it("S05.55: a move the server refuses for another tab's save reloads, saying so in the server's words", async () => {
    await openedPitch({ tactics: OTHER_TABS, saveAnswer: lineupRefusals.changedElsewhere });
    await whiteForSaliba();

    expect((await screen.findByRole("alert")).textContent).toBe(lineupRefusals.changedElsewhere);
    expect(whiteOnPitch()).toBeNull();
    expect(nothingToUndo()).toBe(true);
  });

  it("S05.55: each save says the tab it came from and the mark last loaded; the tab's own save reloads nothing", async () => {
    const app = await openedPitch({ tactics: OTHER_TABS });
    await whiteForSaliba();
    const [{ tab, seen }] = app.myTeam.savesBasedOn;
    expect(seen).toBe("other:1");

    act(() => app.myTeam.serverHolds(openTactics({ ...SAVED, lineupEdit: `${tab}:2` })));
    await swap(ARRIZABALAGA, RAYA);

    expect(app.myTeam.savesBasedOn[1]).toEqual({ tab, seen: `${tab}:2` });
    expect(whiteOnPitch()).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
