// The draft room's notice while "you're up next" emails are off for the day (spec/11 S11.3; #4734):
// under the title bar, below the auto-pick notice when both show, telling when they start again in
// the reader's own time, and gone by itself once that time has passed.

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { BOARD_TITLE, emailsOffWords, onAutoPickWords } from "../../../src/draft/words";
import { emptyBoard, liveDraft } from "../../support/src/draft.harness";
import { openPickingRoom } from "../../support/src/draftScreen.harness";

/** The room, live, with the emails off until `emailsBackAt`. */
const openWith = (emailsBackAt: number, board = emptyBoard) => openPickingRoom({ draft: { ...liveDraft(), emailsBackAt }, board });

describe("the emails-off notice (S11.3)", () => {
  it("S11.3 shows under the title bar until the emails start again, told in the reader's time", async () => {
    const backAt = Date.now() + HOUR_MS;
    openWith(backAt);
    const { lead, rest } = emailsOffWords(backAt);
    const notice = (await screen.findByText(lead)).parentElement!;
    expect(notice.textContent).toBe(`${lead} ${rest}`);
    expect(notice.getAttribute("role")).toBe("status");
  });

  it("S11.3 has gone once that time has passed", async () => {
    const backAt = Date.now() - MINUTE_MS;
    openWith(backAt);
    await screen.findByRole("region", { name: BOARD_TITLE });
    expect(screen.queryByText(emailsOffWords(backAt).lead)).toBeNull();
  });

  it("S11.3 sits below the auto-pick notice when both show", async () => {
    const backAt = Date.now() + HOUR_MS;
    openWith(backAt, { ...emptyBoard, yourAutoPick: { on: true, timeouts: 1, limit: 2 } });
    const emailsOff = (await screen.findByText(emailsOffWords(backAt).lead)).parentElement!;
    const autoPick = screen.getByText(onAutoPickWords({ kind: "atOnce", lastAutoSlot: null }).lead).closest("[role=status]")!;
    expect(autoPick.compareDocumentPosition(emailsOff) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
