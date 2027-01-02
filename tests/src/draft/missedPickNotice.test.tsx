// After a missed pick, a notice under the draft room's title bar, where the auto-pick notice sits:
// time's up, whom auto-pick took for him and his missed picks so far. It goes when his next turn
// starts or he closes it, and when the same miss put him on auto-pick only that notice shows (S04.79).

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DraftBoard } from "../../../src/draft/seam";
import { closePanelLabel, missedPickWords, onAutoPickWords, PLAYERS_TITLE } from "../../../src/draft/words";
import { emptyBoard, liveDraft, YOUR_TEAM } from "../../support/src/draft.harness";
import { openPickingRoom } from "../../support/src/draftScreen.harness";

/** The reader's pick 2, Haaland, made by auto-pick as his clock ran out. */
const MISSED: DraftBoard["picks"] = [{ pick: 2, teamId: YOUR_TEAM, auto: true, missed: true, player: { playerId: 9, name: "Haaland", clubShortName: "MCI", clubName: "Man City", position: "ST" } }];
const ONE_OF_TWO: NonNullable<DraftBoard["yourAutoPick"]> = { on: false, timeouts: 1, limit: 2 };

/** The room `picksMade` picks in, the reader's pick 2 missed, with this auto-pick. */
const openAfterMiss = (picksMade: number, yourAutoPick: DraftBoard["yourAutoPick"] = ONE_OF_TWO) =>
  openPickingRoom({ draft: liveDraft({ picksMade }), board: { ...emptyBoard, picks: MISSED, yourAutoPick } });
const { lead, rest } = missedPickWords("Haaland", 1, 2);
const notice = () => screen.queryByText(lead);

describe("the missed-pick notice", () => {
  it("S04.79: says time's up, whom auto-pick took and Missed picks 1 of 2", async () => {
    openAfterMiss(2);
    expect((await screen.findByText(lead)).parentElement?.textContent).toBe(`${lead} ${rest}`);
    expect(rest).toContain("Haaland");
    expect(rest).toContain("Missed picks 1 of 2"); // one-home-ok: pins the words the auto-pick panel uses
  });

  it("S04.79: goes when he closes it", async () => {
    openAfterMiss(2);
    await userEvent.click(await screen.findByRole("button", { name: closePanelLabel }));
    expect(notice()).toBeNull();
  });

  // Three teams snake: the reader's next pick is 5.
  it("S04.79: goes once his next turn starts", async () => {
    openAfterMiss(4);
    await screen.findByRole("region", { name: PLAYERS_TITLE });
    expect(notice()).toBeNull();
  });

  it("S04.79: stands aside for the auto-pick notice when the same miss put him on auto-pick", async () => {
    openAfterMiss(2, { on: true, timeouts: 2, limit: 2, fullClock: true });
    expect(await screen.findByText(onAutoPickWords({ kind: "missed", missed: 2, thisOne: false }).lead)).toBeTruthy();
    expect(notice()).toBeNull();
  });
});
