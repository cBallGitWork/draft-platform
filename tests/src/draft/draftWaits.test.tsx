// While the last pick can still be undone, the next clock waits (spec/04, The draft room): the
// next manager's Draft button and the commissioner's Pick for are off and count down to when they
// can be pressed, then turn on by themselves, never offering a pick the server refuses (S04.60).

import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { SECOND_MS } from "../../../convex/shared/time";
import { DRAFT_PATH } from "../../../src/frame/menu";
import type { DraftState } from "../../../src/draft/seam";
import { COMMISSIONER_TITLE, draftPlayerWords, notLegalWords, pickLeftWords, PLAYERS_TITLE, pickForWords, selectLabel, undoMyPickWords, undoStillOpenWords, waitWords, yourUndoOpenWords } from "../../../src/draft/words";
import { JUST_CHANGED_MS } from "../../../src/shared/useJustChanged";
import { draftOrder, emptyBoard, liveDraft, type DraftData } from "../../support/src/draft.harness";
import { draftButton } from "../../support/src/draftScreen.harness";
import { RICE } from "../../support/src/scoutingScreen.harness";
import { commissioner, manager, openApp } from "../../support/src/shell.harness";

const UNDO_LEFT_MS = 7 * SECOND_MS;

/** Pick `picksMade + 1` on the clock, its clock starting `UNDO_LEFT_MS` from now, as the last pick, made
 *  by `ownPickBy`'s manager himself, can still be undone; or paused now, with that much to wait. */
function waiting({ picksMade = 1, ownPickBy = draftOrder[0].teamId, paused = false }: { picksMade?: number; ownPickBy?: Id<"teams">; paused?: boolean } = {}): DraftState {
  const live = liveDraft({ picksMade, paused });
  const startsAt = Date.now() + UNDO_LEFT_MS;
  return { ...live, ownPickBy, clock: { startsAt, endsAt: startsAt + 90 * SECOND_MS, pausedAt: live.clock.pausedAt } };
}

const lastPick = (pick: number, teamId: Id<"teams">) => [{ pick, teamId, auto: false, player: { playerId: 9, name: "Guéhi", clubShortName: "CRY", clubName: "Crystal Palace", position: "W" as const } }];

const openDraft = async (session: typeof manager, data: DraftData) => {
  const app = openApp(DRAFT_PATH, session, { draft: { players: [RICE], ...data } });
  fireEvent.click(within(await screen.findByRole("region", { name: PLAYERS_TITLE })).getByRole("button", { name: selectLabel(RICE.name) }));
  return app;
};
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("the next manager's Draft button while the last pick can still be undone", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("S04.60: is off and counts down before the clock starts, then turns on by itself", async () => {
    const app = await openDraft(manager, { draft: waiting() });
    expect(draftButton(RICE.name).hasAttribute("disabled")).toBe(true);
    expect(draftButton(RICE.name).textContent).toContain(waitWords(draftPlayerWords(RICE.name), UNDO_LEFT_MS));

    await wait(UNDO_LEFT_MS);
    expect(draftButton(RICE.name).hasAttribute("disabled")).toBe(false);
    expect(within(draftButton(RICE.name)).getByText(draftPlayerWords(RICE.name))).toBeTruthy();
    fireEvent.click(draftButton(RICE.name));
    expect(app.draft.changes.makePick).toHaveBeenCalledOnce();
  });

  // Team 3 picks third and fourth in the snake: its Undo comes first, then its Draft.
  it("S04.60: after the reader's own pick with his next straight after, shows Undo, then Draft once the clock starts", async () => {
    const team3 = draftOrder[2].teamId;
    await openDraft(manager, { draft: waiting({ picksMade: 3, ownPickBy: team3 }), board: { ...emptyBoard, yourTeamId: team3, picks: lastPick(3, team3) } });
    expect(screen.getByRole("button", { name: /^Undo Guéhi/ }).textContent).toBe(`${undoMyPickWords("Guéhi")}0:07 left`);
    expect(draftButton(RICE.name).hasAttribute("disabled")).toBe(true);

    // Undo goes on the clock's next tick, and Draft holds off a moment as it takes its place.
    await wait(UNDO_LEFT_MS + SECOND_MS);
    expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    await wait(JUST_CHANGED_MS);
    expect(draftButton(RICE.name).hasAttribute("disabled")).toBe(false);
  });

  it("S04.87: with two picks in a row, his second player's Draft waits with its countdown beside the Undo, and only the Undo works", async () => {
    const team3 = draftOrder[2].teamId;
    const app = await openDraft(manager, { draft: waiting({ picksMade: 3, ownPickBy: team3 }), board: { ...emptyBoard, yourTeamId: team3, picks: lastPick(3, team3) } });
    expect(draftButton(RICE.name).textContent).toBe(`${waitWords(draftPlayerWords(RICE.name), UNDO_LEFT_MS)}${yourUndoOpenWords}`);
    fireEvent.click(draftButton(RICE.name));
    expect(app.draft.changes.makePick).not.toHaveBeenCalled();
    const undo = screen.getByRole("button", { name: /^Undo Guéhi/ });
    // Each button is described by its own line.
    expect(document.getElementById(undo.getAttribute("aria-describedby")!)?.closest("button")).toBe(undo);
    expect(document.getElementById(draftButton(RICE.name).getAttribute("aria-describedby")!)?.closest("button")).toBe(draftButton(RICE.name));
    fireEvent.click(undo);
    expect(app.draft.changes.undoMyPick).toHaveBeenCalledOnce();
  });

  it("S04.87: says why he can't draft the second player, beside the Undo, where his squad can't take him", async () => {
    const team3 = draftOrder[2].teamId;
    await openDraft(manager, { draft: waiting({ picksMade: 3, ownPickBy: team3 }), board: { ...emptyBoard, yourTeamId: team3, picks: lastPick(3, team3) }, greyed: [{ playerId: RICE.playerId, reason: "clubFull" }] });
    expect(draftButton(RICE.name).textContent).toContain(notLegalWords.clubFull);
    expect(screen.getByRole("button", { name: /^Undo Guéhi/ })).toBeTruthy();
  });

  it("S04.80: the line under it says the last manager can still undo his pick, then gives the clock", async () => {
    await openDraft(manager, { draft: waiting() });
    expect(draftButton(RICE.name).textContent).toContain(undoStillOpenWords(draftOrder[0].name));

    await wait(UNDO_LEFT_MS);
    expect(draftButton(RICE.name).textContent).not.toContain(undoStillOpenWords(draftOrder[0].name));
    expect(draftButton(RICE.name).textContent).toContain(pickLeftWords("1.02"));
  });

  it("S04.60: stands still, off, while the draft is paused", async () => {
    await openDraft(manager, { draft: waiting({ paused: true }) });
    await wait(5 * SECOND_MS);
    expect(draftButton(RICE.name).hasAttribute("disabled")).toBe(true);
    expect(draftButton(RICE.name).textContent).toContain(waitWords(draftPlayerWords(RICE.name), UNDO_LEFT_MS));
  });
});

describe("the commissioner's Pick for while the last pick can still be undone", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  const pickFor = () => within(screen.getByRole("region", { name: COMMISSIONER_TITLE })).getByRole("button", { name: /^Pick for Team 2/ });

  it("S04.60: is off and counts down before the clock starts, then turns on by itself", async () => {
    const app = await openDraft(commissioner, { draft: waiting(), board: { ...emptyBoard, picks: lastPick(1, draftOrder[0].teamId) } });
    expect(pickFor().hasAttribute("disabled")).toBe(true);
    expect(pickFor().textContent).toBe(waitWords(pickForWords("Team 2"), UNDO_LEFT_MS));

    await wait(UNDO_LEFT_MS);
    expect(pickFor().textContent).toBe(pickForWords("Team 2"));
    fireEvent.click(pickFor());
    expect(app.draft.changes.pickFor).toHaveBeenCalledOnce();
  });

  it("S04.60: stands still, off, while the draft is paused", async () => {
    await openDraft(commissioner, { draft: waiting({ paused: true }), board: { ...emptyBoard, picks: lastPick(1, draftOrder[0].teamId) } });
    await wait(5 * SECOND_MS);
    expect(pickFor().hasAttribute("disabled")).toBe(true);
    expect(pickFor().textContent).toBe(waitWords(pickForWords("Team 2"), UNDO_LEFT_MS));
  });
});
