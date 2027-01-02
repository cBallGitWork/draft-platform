// The panel of the man the reader has just drafted (spec/04, The draft room): it closes once his own
// undo is up, so his next turn never offers the man he already has, and a picking twice running
// closes it too (S04.81).

import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import { DRAFT_PATH } from "../../../src/frame/menu";
import type { DraftState } from "../../../src/draft/seam";
import { closePanelLabel, draftPlayerWords, PLAYERS_TITLE, selectLabel, undoMyPickWords } from "../../../src/draft/words";
import { draftOrder, emptyBoard, YOUR_TEAM } from "../../support/src/draft.harness";
import { SAKA } from "../../support/src/draftScreen.harness";
import { manager, openApp } from "../../support/src/shell.harness";

const UNDO_LEFT_MS = 7 * SECOND_MS;

/** Pick `pick` on the clock, `team`'s, its clock starting `UNDO_LEFT_MS` from now, as the pick
 *  before it, made by `by`'s manager himself, can still be undone. */
function afterOwnPick(pick: number, team: { teamId: Id<"teams">; name: string }, by: Id<"teams"> = YOUR_TEAM): DraftState {
  const now = Date.now();
  const startsAt = now + UNDO_LEFT_MS;
  return {
    status: "live",
    startedAt: now - MINUTE_MS,
    rounds: 2,
    order: draftOrder,
    picksMade: pick - 1,
    ownPickBy: by,
    onTheClock: { pick, round: pick > 3 ? 2 : 1, teamId: team.teamId, name: team.name },
    clock: { startsAt, endsAt: startsAt + 90 * SECOND_MS, pausedAt: undefined },
  };
}

/** The room after the reader, running `yourTeamId`, drafted Saka at `pick`, his panel open. */
async function openAfterPick(draft: DraftState, pick: number, yourTeamId: Id<"teams">) {
  const board = { ...emptyBoard, yourTeamId, picks: [{ pick, teamId: yourTeamId, auto: false, player: { playerId: SAKA.playerId, name: SAKA.name, clubShortName: "ARS", clubName: "Arsenal", position: "W" as const } }] };
  openApp(DRAFT_PATH, manager, { draft: { players: [SAKA], draft, board } });
  await userEvent.click(within(await screen.findByRole("region", { name: PLAYERS_TITLE })).getByRole("button", { name: selectLabel(SAKA.name) }));
}
const panelOpen = () => screen.queryByRole("button", { name: closePanelLabel }) !== null;
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("the panel of the man the reader has just drafted", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("S04.81: stays open with his Undo, then closes once the undo is up", async () => {
    await openAfterPick(afterOwnPick(3, draftOrder[2]), 2, YOUR_TEAM);
    expect(screen.getByRole("button", { name: new RegExp(`^${undoMyPickWords(SAKA.name)}`) })).toBeTruthy();

    await wait(UNDO_LEFT_MS + SECOND_MS);
    expect(panelOpen()).toBe(false);
  });

  // Team 3 picks third and fourth in the snake: once its undo is up, its own clock starts on a panel
  // that would otherwise offer the man it has just drafted.
  it("S04.81: closes when he picks twice running, never offering Draft on the man he has", async () => {
    const team3 = draftOrder[2];
    await openAfterPick(afterOwnPick(4, team3, team3.teamId), 3, team3.teamId);

    await wait(UNDO_LEFT_MS + SECOND_MS);
    expect(panelOpen()).toBe(false);
    expect(screen.queryByRole("button", { name: draftPlayerWords(SAKA.name) })).toBeNull();
  });
});
