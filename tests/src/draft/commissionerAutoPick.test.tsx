// The commissioner panel's team box and "Put on auto-pick" (spec/04, The commissioner, S04.45;
// docs/design/approved/draft-room/, #4786): while the draft runs, paused or not, it puts any team on
// auto-pick, on the clock or not (#4702), when that team has a manager, isn't on auto-pick already
// and isn't the commissioner's own; under it, the teams he has on it.

import { cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { chooseTeamWords, COMMISSIONER_TITLE, onAutoPickTeamsWords, pickForWords, putOnAutoPickWords } from "../../../src/draft/words";
import { DRAFT_PATH } from "../../../src/frame/menu";
import { commissionerView, draftOrder, emptyBoard, liveDraft, type DraftData } from "../../support/src/draft.harness";
import { coCommissioned, commissioner, league, manager, managerIn, openApp, panel } from "../../support/src/shell.harness";

const openAs = (session: typeof manager, draft: DraftData = {}) => openApp(DRAFT_PATH, session, { draft });
const commissionerPanel = () => panel(COMMISSIONER_TITLE);
const inPanel = async () => within(await commissionerPanel());
const putOn = async () => (await inPanel()).getByRole("button", { name: putOnAutoPickWords });
const teamBox = async () => (await inPanel()).queryByRole<HTMLSelectElement>("combobox", { name: chooseTeamWords });
const offered = async () => [...((await teamBox())?.options ?? [])].slice(1).map((option) => option.text);
const chooseTeam = async (team: string) => userEvent.selectOptions((await teamBox())!, team);

describe("S04.45: Put a team on auto-pick", () => {
  // Team 1, with a manager, is on the clock; the commissioner's own team is Team 2 (the board's).
  it("S04.45: puts the team chosen on auto-pick, paused or not, the button greyed until one is chosen", async () => {
    const app = openAs(commissioner, { draft: liveDraft({ picksMade: 0 }) });
    expect((await putOn()).hasAttribute("disabled")).toBe(true);
    await chooseTeam("Team 1");
    await userEvent.click(await putOn());
    expect(app.draft.changes.putOnAutoPick).toHaveBeenCalledWith(league.leagueId, draftOrder[0].teamId);
    // The box goes back to Choose a team after a press.
    expect((await teamBox())!.value).toBe("");
    expect((await putOn()).hasAttribute("disabled")).toBe(true);
    cleanup();
    openAs(commissioner, { draft: liveDraft({ picksMade: 0, paused: true }) });
    expect(await offered()).toEqual(["Team 1"]);
  });

  it("S04.45: puts a team that isn't on the clock on auto-pick", async () => {
    // Team 3, with no manager, is on the clock; Team 1 is not.
    const app = openAs(commissioner, { draft: liveDraft({ picksMade: 2 }) });
    await chooseTeam("Team 1");
    await userEvent.click(await putOn());
    expect(app.draft.changes.putOnAutoPick).toHaveBeenCalledWith(league.leagueId, draftOrder[0].teamId);
  });

  it("S04.45: a ten-team league's panel has one box offering every team it can, in the draft's order, and one button", async () => {
    const order = Array.from({ length: 10 }, (_, index) => ({ teamId: `team-${index + 1}` as Id<"teams">, name: `Team ${index + 1}`, managerName: null }));
    openAs(commissioner, { draft: { ...liveDraft({ picksMade: 0 }), order } });
    // Team 2 is his own and Team 3 has no manager.
    expect(await offered()).toEqual(["Team 1", "Team 4", "Team 5", "Team 6", "Team 7", "Team 8", "Team 9", "Team 10"]);
    expect((await inPanel()).getAllByRole("button", { name: /auto-pick/ })).toHaveLength(1);
  });

  it("S04.45: the teams he has on auto-pick show under the box", async () => {
    // Team 2, his own, and Team 3, with no manager, aren't named.
    const onAutoPick = draftOrder.map(({ teamId }) => teamId);
    openAs(commissioner, { draft: liveDraft({ picksMade: 0 }), commissioner: { ...commissionerView, onAutoPick } });
    expect((await inPanel()).getByText(onAutoPickTeamsWords(["Team 1"]))).toBeTruthy();
    cleanup();
    openAs(commissioner, { draft: liveDraft({ picksMade: 0 }) });
    expect((await inPanel()).queryByText(/^On auto-pick/)).toBeNull();
  });

  it("S04.45: the co-commissioner has it too", async () => {
    openAs(managerIn(coCommissioned), { draft: liveDraft({ picksMade: 0 }), board: { ...emptyBoard, yourTeamId: null } });
    expect(await offered()).toEqual(["Team 1", "Team 2"]);
  });

  it("S04.45: doesn't offer a team already on auto-pick, one with no manager, or his own, and goes with none to offer", async () => {
    openAs(commissioner, { draft: liveDraft({ picksMade: 0 }), commissioner: { ...commissionerView, onAutoPick: [draftOrder[0].teamId] } });
    expect((await inPanel()).getByRole("button", { name: pickForWords("Team 1") })).toBeTruthy();
    expect(await teamBox()).toBeNull();
    expect((await inPanel()).queryByRole("button", { name: putOnAutoPickWords })).toBeNull();
  });

  it("S04.45: isn't offered before the start", async () => {
    openAs(commissioner);
    expect((await inPanel()).queryByRole("button", { name: putOnAutoPickWords })).toBeNull();
  });
});
