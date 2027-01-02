// The draft room's Draft button (#1099; spec/04, The draft room; the approved draft room picture):
// the selected player's panel's button, which makes the pick only while the reader is on the
// clock, never for a player his team can't take or another team has since drafted, nor while paused.

import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { addToQueueWords, draftPlayerWords, notLegalWords, pausedPickWords, selectLabel, takenWords } from "../../../src/draft/words";
import { draftOrder, emptyBoard, liveDraft, waitingDraft } from "../../support/src/draft.harness";
import { draftAt, draftButton, openPickingRoom, RICE, SAKA, selectPlayer } from "../../support/src/draftScreen.harness";

describe("the Draft button", () => {
  it("makes the pick while the reader is on the clock", async () => {
    const app = openPickingRoom({ draft: draftAt(true) });
    await selectPlayer(SAKA.name);
    const button = draftButton(SAKA.name);
    expect(button).toHaveProperty("disabled", false);

    await userEvent.click(button);
    // With the pick on the clock, so a pick arriving after its turn is refused (S04.20).
    expect(app.draft.changes.makePick).toHaveBeenCalledWith(expect.anything(), draftAt(true).onTheClock.pick, SAKA.playerId);
  });

  it("can't be pressed for a greyed-out player", async () => {
    openPickingRoom({ draft: draftAt(true), greyed: [{ playerId: RICE.playerId, reason: "clubFull" }] });
    await selectPlayer(RICE.name);
    expect(draftButton(RICE.name)).toHaveProperty("disabled", true);
    expect(screen.getAllByText(notLegalWords.clubFull).length).toBeGreaterThan(0);
  });

  it("S04.86: names what he must still draft on the button and the row of a player who'd leave him short", async () => {
    openPickingRoom({ draft: draftAt(true), board: { ...emptyBoard, stillNeed: [{ area: "goalkeeper", count: 1 }, { area: "attack", count: 2 }] }, greyed: [{ playerId: RICE.playerId, reason: "areasShort" }] });
    await selectPlayer(RICE.name);
    const words = "You still need 1 goalkeeper, 2 forwards"; // one-home-ok: pins the words the spec gives
    expect(draftButton(RICE.name)).toHaveProperty("disabled", true);
    expect(draftButton(RICE.name).textContent).toContain(words);
    expect(screen.getByRole("button", { name: selectLabel(RICE.name) }).closest("tr")?.textContent).toContain(words);
  });

  it("holds the pick and the time left under his name, as its description", async () => {
    openPickingRoom({ draft: draftAt(true) });
    await selectPlayer(SAKA.name);
    const button = draftButton(SAKA.name);
    expect(button.textContent).toMatch(/Pick 1\.02, 0:4\d left$/);
    expect(document.getElementById(button.getAttribute("aria-describedby")!)?.closest("button")).toBe(button);
  });

  it("isn't there off the clock, running or paused, before the start or once the draft is over, the lists' buttons still there until then", async () => {
    const over = { status: "over", startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6 } as const;
    for (const draft of [draftAt(false), draftAt(false, true), waitingDraft, over]) {
      openPickingRoom({ draft });
      await selectPlayer(SAKA.name);
      expect(screen.queryByRole("button", { name: draftPlayerWords(SAKA.name) })).toBeNull();
      expect(screen.queryByRole("button", { name: addToQueueWords }) !== null).toBe(draft !== over);
      cleanup();
    }
  });

  it("off the clock, says which team has since drafted the selected player", async () => {
    const board = { ...emptyBoard, picks: [{ pick: 1, teamId: draftOrder[0].teamId, auto: false, player: { playerId: SAKA.playerId, name: SAKA.name, clubShortName: "ARS", clubName: "Arsenal", position: "W" as const } }] };
    openPickingRoom({ draft: liveDraft({ picksMade: 2 }), board });
    await selectPlayer(SAKA.name);
    expect(screen.getByText(takenWords(draftOrder[0].name))).toBeTruthy();
  });

  it("can't be pressed while the draft is paused", async () => {
    openPickingRoom({ draft: draftAt(true, true) });
    await selectPlayer(SAKA.name);
    expect(draftButton(SAKA.name)).toHaveProperty("disabled", true);
    expect(screen.getByText(pausedPickWords)).toBeTruthy();
  });

  it("S04.81: is gone on his clock for a selected player another team has since drafted, the panel saying whose he is (#1560)", async () => {
    // The list still holds the row Saka was selected from; the board has Team 1 taking him since.
    const board = { ...emptyBoard, picks: [{ pick: 1, teamId: draftOrder[0].teamId, auto: false, player: { playerId: SAKA.playerId, name: SAKA.name, clubShortName: "ARS", clubName: "Arsenal", position: "W" as const } }] };
    openPickingRoom({ draft: draftAt(true), board });
    await selectPlayer(SAKA.name);
    expect(screen.queryByRole("button", { name: draftPlayerWords(SAKA.name) })).toBeNull();
    expect(screen.getByText(takenWords(draftOrder[0].name))).toBeTruthy();
  });

  it("says why the server refused the pick", async () => {
    openPickingRoom({ draft: draftAt(true), pickAnswer: "Saka is already on Team 1." });
    await selectPlayer(SAKA.name);
    await userEvent.click(draftButton(SAKA.name));
    expect((await screen.findByRole("alert")).textContent).toBe("Saka is already on Team 1.");
  });
});
