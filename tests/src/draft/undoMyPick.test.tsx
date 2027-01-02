// The reader's own undo on the draft room (spec/04, The draft room; the approved picture's
// interaction notes; #1458): for the 10 seconds after a pick he made himself, his panel's Draft
// button is Undo with the time left, frozen while the draft is paused; never for another team's
// pick, an auto-pick or the commissioner's, and never once the 10 seconds are up. A second,
// impatient press lands on neither button as one takes the other's place.

import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { ListedPlayer } from "../../../convex/scouting/playersList";
import { NO_FIGURES } from "../../../convex/scouting/playersOrder";
import { MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import { DRAFT_PATH } from "../../../src/frame/menu";
import type { DraftState } from "../../../src/draft/seam";
import { closePanelLabel, draftPlayerWords, PLAYERS_TITLE, selectLabel, undoMyPickWords } from "../../../src/draft/words";
import { JUST_CHANGED_MS } from "../../../src/shared/useJustChanged";
import { ARSENAL } from "../../support/convex/footballRows.harness";
import { draftOrder, emptyBoard, liveDraft, YOUR_TEAM, type DraftData } from "../../support/src/draft.harness";
import { manager, openApp } from "../../support/src/shell.harness";

const SAKA: ListedPlayer = {
  playerId: 1,
  name: "Saka",
  fullName: "Saka",
  club: ARSENAL,
  positions: ["W"],
  ownerTeamName: null,
  onWaivers: null,
  positioned: true,
  seasonPoints: null,
  points: null,
  figures: NO_FIGURES,
  stat: null,
};

/** Team 3 on the clock at pick 3, its clock starting `startsIn` from now, after the last pick,
 *  Team 2's (the reader's), made by `ownPickBy`'s manager himself or by no one. */
function afterPick(startsIn: number, ownPickBy: Id<"teams"> | null = YOUR_TEAM, paused = false): DraftState {
  const now = Date.now();
  const startsAt = now + startsIn;
  return {
    status: "live",
    startedAt: now - MINUTE_MS,
    rounds: 2,
    order: draftOrder,
    picksMade: 2,
    ownPickBy,
    onTheClock: { pick: 3, round: 1, teamId: draftOrder[2].teamId, name: draftOrder[2].name },
    clock: { startsAt, endsAt: startsAt + 90 * SECOND_MS, pausedAt: paused ? now : undefined },
  };
}

const openDraft = async (data: DraftData) => {
  const app = openApp(DRAFT_PATH, manager, { draft: { players: [SAKA], ...data } });
  await userEvent.click(within(await screen.findByRole("region", { name: PLAYERS_TITLE })).getByRole("button", { name: selectLabel(SAKA.name) }));
  return app;
};
/** The board after the reader's pick 2, Guéhi, or one the football data has since lost (`lost`). */
const guehiPicked = (lost = false) => ({
  ...emptyBoard,
  picks: [{ pick: 2, teamId: YOUR_TEAM, auto: false, player: lost ? null : { playerId: 2, name: "Guéhi", clubShortName: "CRY", clubName: "Crystal Palace", position: "W" as const } }],
});
const undoButton = () => screen.queryByRole("button", { name: new RegExp(`^${undoMyPickWords(null)}`) });

describe("the Undo button", () => {
  // The clock stands still, so a slow run shows the time left it was given.
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  // On another man's panel, it names the man it takes back (#4521).
  it("takes the Draft button's place, with the time left, and undoes the reader's own pick", async () => {
    const app = await openDraft({ draft: afterPick(7 * SECOND_MS), board: guehiPicked() });
    const button = screen.getByRole("button", { name: /^Undo Guéhi/ });
    expect(button.textContent).toBe("Undo Guéhi0:07 left");
    expect(screen.queryByRole("button", { name: draftPlayerWords(SAKA.name) })).toBeNull();
    await userEvent.click(button);
    expect(app.draft.changes.undoMyPick).toHaveBeenCalledWith(expect.anything());
  });

  it("stands still while the draft is paused", async () => {
    await openDraft({ draft: afterPick(4 * SECOND_MS, YOUR_TEAM, true), board: guehiPicked() });
    expect(undoButton()!.textContent).toBe("Undo Guéhi0:04 left");
  });

  it("stays a bare Undo when the football data has lost the man", async () => {
    await openDraft({ draft: afterPick(7 * SECOND_MS), board: guehiPicked(true) });
    expect(undoButton()!.textContent).toBe("Undo0:07 left");
  });

  it("isn't there once the 10 seconds are up", async () => {
    await openDraft({ draft: afterPick(-SECOND_MS) });
    expect(undoButton()).toBeNull();
    expect(screen.getByRole("button", { name: closePanelLabel })).toBeTruthy();
  });

  it("isn't there for another team's pick, an auto-pick or the commissioner's", async () => {
    await openDraft({ draft: afterPick(7 * SECOND_MS, draftOrder[0].teamId) });
    expect(undoButton()).toBeNull();
    await openDraft({ draft: afterPick(7 * SECOND_MS, null) });
    expect(undoButton()).toBeNull();
  });

  it("runs on after the last pick, until the draft ends", async () => {
    const ending: DraftState = { status: "ending", startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6, endsAt: Date.now() + 5 * SECOND_MS, pausedAt: undefined, ownPickBy: YOUR_TEAM };
    await openDraft({ draft: ending, board: guehiPicked() });
    expect(undoButton()!.textContent).toBe("Undo Guéhi0:05 left");
  });

  it("shows everyone else neither Undo nor Draft while the draft ends", async () => {
    const ending: DraftState = { status: "ending", startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6, endsAt: Date.now() + 5 * SECOND_MS, pausedAt: undefined, ownPickBy: draftOrder[0].teamId };
    await openDraft({ draft: ending });
    expect(undoButton()).toBeNull();
    expect(screen.queryByRole("button", { name: draftPlayerWords(SAKA.name) })).toBeNull();
  });
});

describe("a second, impatient press", () => {
  afterEach(() => vi.useRealTimers());

  /** Opens the room with every timer standing still, so the two presses are as quick as the test. */
  const openAt = async (draft: DraftState) => {
    const app = await openDraft({ draft });
    vi.useFakeTimers();
    return app;
  };
  /** A press, and its answer. */
  const press = (button: HTMLElement) => act(async () => void fireEvent.click(button));
  const draftButton = () => screen.getByRole("button", { name: draftPlayerWords(SAKA.name) });

  it("on Draft makes the pick and leaves it made; Undo works a moment later", async () => {
    const app = await openAt(liveDraft());
    app.draft.changes.makePick.mockImplementation(async () => {
      app.draft.serverHolds(afterPick(10 * SECOND_MS));
      return null;
    });

    await press(draftButton());
    await press(undoButton()!);
    expect(app.draft.changes.makePick).toHaveBeenCalledOnce();
    expect(app.draft.changes.undoMyPick).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(JUST_CHANGED_MS));
    await press(undoButton()!);
    expect(app.draft.changes.undoMyPick).toHaveBeenCalledOnce();
  });

  it("on Undo takes the pick back and doesn't make it again; Draft works a moment later", async () => {
    const app = await openAt(afterPick(7 * SECOND_MS));
    app.draft.changes.undoMyPick.mockImplementation(async () => {
      app.draft.serverHolds(liveDraft());
      return null;
    });

    await press(undoButton()!);
    await press(draftButton());
    expect(app.draft.changes.undoMyPick).toHaveBeenCalledOnce();
    expect(app.draft.changes.makePick).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(JUST_CHANGED_MS));
    await press(draftButton());
    expect(app.draft.changes.makePick).toHaveBeenCalledOnce();
  });
});
