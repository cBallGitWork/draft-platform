// The commissioner panel's "Put <team> on auto-pick" (spec/04, The commissioner, S04.45): while the
// draft runs, paused or not, it puts any team on auto-pick, on the clock or not (#4702), when that
// team has a manager, isn't on auto-pick already and isn't the commissioner's own.

import { cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { COMMISSIONER_TITLE, pickForWords, putOnAutoPickWords } from "../../../src/draft/words";
import { DRAFT_PATH } from "../../../src/frame/menu";
import { commissionerView, draftOrder, emptyBoard, liveDraft, type DraftData } from "../../support/src/draft.harness";
import { coCommissioned, commissioner, league, manager, managerIn, openApp, panel } from "../../support/src/shell.harness";

const openAs = (session: typeof manager, draft: DraftData = {}) => openApp(DRAFT_PATH, session, { draft });
const commissionerPanel = () => panel(COMMISSIONER_TITLE);
const button = async (name: string) => within(await commissionerPanel()).getByRole("button", { name });
const putOnTeam = async (name: string) => within(await commissionerPanel()).queryByRole("button", { name: putOnAutoPickWords(name) });

describe("S04.45: Put a team on auto-pick", () => {
  // Team 1, with a manager, is on the clock; the commissioner's own team is Team 2 (the board's).
  it("S04.45: puts the team on the clock on auto-pick, paused or not", async () => {
    const app = openAs(commissioner, { draft: liveDraft({ picksMade: 0 }) });
    await userEvent.click(await button(putOnAutoPickWords("Team 1")));
    expect(app.draft.changes.putOnAutoPick).toHaveBeenCalledWith(league.leagueId, draftOrder[0].teamId);
    cleanup();
    openAs(commissioner, { draft: liveDraft({ picksMade: 0, paused: true }) });
    expect(await button(putOnAutoPickWords("Team 1"))).toBeTruthy();
  });

  it("S04.45: puts a team that isn't on the clock on auto-pick", async () => {
    // Team 3, with no manager, is on the clock; Team 1 is not.
    const app = openAs(commissioner, { draft: liveDraft({ picksMade: 2 }) });
    await userEvent.click(await button(putOnAutoPickWords("Team 1")));
    expect(app.draft.changes.putOnAutoPick).toHaveBeenCalledWith(league.leagueId, draftOrder[0].teamId);
  });

  it("S04.45: the co-commissioner has it too", async () => {
    openAs(managerIn(coCommissioned), { draft: liveDraft({ picksMade: 0 }), board: { ...emptyBoard, yourTeamId: null } });
    expect(await button(putOnAutoPickWords("Team 1"))).toBeTruthy();
  });

  it("S04.45: isn't offered for a team already on auto-pick, one with no manager, or his own", async () => {
    openAs(commissioner, { draft: liveDraft({ picksMade: 0 }), commissioner: { ...commissionerView, onAutoPick: [draftOrder[0].teamId] } });
    expect(await button(pickForWords("Team 1"))).toBeTruthy();
    expect(await putOnTeam("Team 1")).toBeNull();
    cleanup();
    // Team 3 has no manager (the harness's commissioner view).
    openAs(commissioner, { draft: liveDraft({ picksMade: 2 }) });
    expect(await button(pickForWords("Team 3"))).toBeTruthy();
    expect(await putOnTeam("Team 3")).toBeNull();
    cleanup();
    // Team 2 is his own, with its own switch in the Auto-pick panel.
    openAs(commissioner, { draft: liveDraft() });
    expect(await button(pickForWords("Team 2"))).toBeTruthy();
    expect(await putOnTeam("Team 2")).toBeNull();
  });

  it("S04.45: isn't offered before the start", async () => {
    openAs(commissioner);
    expect(within(await commissionerPanel()).queryByRole("button", { name: /on auto-pick$/ })).toBeNull();
  });
});
