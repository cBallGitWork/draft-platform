// The draft room's commissioner panel (#1101; spec/04, Starting it and The commissioner): only whoever
// runs the league sees it. Before the start he starts the draft, says "I'll pick for" a team with no
// manager, and sets the pick time; while it runs he pauses or resumes it, undoes the last pick, picks
// the selected player for the team on the clock (#1475), and sets the pick time only while paused
// (Craig, 5 Nov 2026, on #1101).

import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import type { DraftState } from "../../../src/draft/seam";
import {
  badPickTimeWords,
  changeStartWords,
  COMMISSIONER_TITLE,
  draftPlayerWords,
  lostTeamWords,
  notLegalWords,
  pauseWords,
  pickForNobodyWords,
  pickForTeamWords,
  pickForWhyNotWords,
  pickForWords,
  pickTimeLabel,
  resumeWords,
  selectLabel,
  startNowWords,
  stopPickingForWords,
  undoLastWords,
  unmanagedWords,
  whilePausedWords,
  youPickForWords,
} from "../../../src/draft/words";
import { COMMISSIONER_SETTINGS_PATH, DRAFT_PATH } from "../../../src/frame/menu";
import { SETTINGS_DRAFT_HASH } from "../../../src/leagueSettings/paths";
import { readingInAll } from "../../support/src/clubCode";
import { commissionerView, draftOrder, emptyBoard, liveDraft, type DraftData } from "../../support/src/draft.harness";
import { RICE } from "../../support/src/scoutingScreen.harness";
import { coCommissioned, commissioner, league, manager, managerIn, openApp, panel } from "../../support/src/shell.harness";

const openAs = (session: typeof manager, draft: DraftData = {}) => openApp(DRAFT_PATH, session, { draft });
const commissionerPanel = () => panel(COMMISSIONER_TITLE);
const button = async (name: string) => within(await commissionerPanel()).getByRole("button", { name });
const pickTimeBox = async () => within(await commissionerPanel()).getByLabelText(pickTimeLabel) as HTMLInputElement;

/** Team 1's Saka made pick 1 (`liveDraft`'s default); Team 2 is on the clock. */
const oneTaken = { ...emptyBoard, picks: [{ pick: 1, teamId: draftOrder[0].teamId, auto: false, player: { playerId: 1, name: "Saka", clubShortName: "ARS", clubName: "Arsenal", position: "W" as const } }] };

describe("who sees it", () => {
  it("is shown to the commissioner", async () => {
    openAs(commissioner);
    expect(await commissionerPanel()).toBeTruthy();
  });

  it("is shown to the co-commissioner", async () => {
    openAs(managerIn(coCommissioned));
    expect(await commissionerPanel()).toBeTruthy();
  });

  it("is never shown to a manager, nor read for him", async () => {
    const app = openAs(manager);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByRole("region", { name: COMMISSIONER_TITLE })).toBeNull();
    expect(app.draft.useCommissioner).not.toHaveBeenCalled();
  });

  it("is gone once the draft is over", async () => {
    const over: DraftState = { status: "over", startedAt: Date.now(), rounds: 1, order: draftOrder, picksMade: 3 };
    openAs(commissioner, { draft: over });
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByRole("region", { name: COMMISSIONER_TITLE })).toBeNull();
  });
});

describe("before the start", () => {
  it("starts the draft now", async () => {
    const app = openAs(commissioner);
    await userEvent.click(await button(startNowWords));
    expect(app.draft.changes.start).toHaveBeenCalledWith(league.leagueId);
  });

  it("Change the start opens Commissioner > Settings' draft panel, the start date's home (#1476)", async () => {
    openAs(commissioner);
    const link = within(await commissionerPanel()).getByRole("link", { name: changeStartWords });
    expect(link.getAttribute("href")).toBe(`${COMMISSIONER_SETTINGS_PATH}#${SETTINGS_DRAFT_HASH}`);
  });

  it("offers no Change the start once the draft runs", async () => {
    openAs(commissioner, { draft: liveDraft() });
    expect(within(await commissionerPanel()).queryByRole("link", { name: changeStartWords })).toBeNull();
  });

  it("offers I'll pick for each team with no manager, saying it is on auto-pick until then", async () => {
    const app = openAs(commissioner);
    expect(within(await commissionerPanel()).getByText(unmanagedWords("Team 3"))).toBeTruthy();
    await userEvent.click(await button(pickForTeamWords("Team 3")));
    expect(app.draft.changes.markForCommissioner).toHaveBeenCalledWith(league.leagueId, draftOrder[2].teamId, true);
  });

  it("offers Stop picking for a team he has taken on", async () => {
    const app = openAs(commissioner, { commissioner: { ...commissionerView, unmanaged: [{ ...commissionerView.unmanaged[0], marked: true }] } });
    expect(within(await commissionerPanel()).getByText(youPickForWords("Team 3"))).toBeTruthy();
    await userEvent.click(await button(stopPickingForWords("Team 3")));
    expect(app.draft.changes.markForCommissioner).toHaveBeenCalledWith(league.leagueId, draftOrder[2].teamId, false);
  });

  it("changes the pick time, typed in seconds, minutes or hours", async () => {
    const app = openAs(commissioner);
    const box = await pickTimeBox();
    expect(box.value).toBe("90s");
    await userEvent.clear(box);
    await userEvent.type(box, "2m{Enter}");
    expect(app.draft.changes.setPickTime).toHaveBeenCalledWith(league.leagueId, 120);
  });

  it("says how to type a pick time it can't read, and saves nothing", async () => {
    const app = openAs(commissioner);
    const box = await pickTimeBox();
    await userEvent.clear(box);
    await userEvent.type(box, "soon{Enter}");
    expect(within(await commissionerPanel()).getByRole("alert").textContent).toBe(badPickTimeWords);
    expect(app.draft.changes.setPickTime).not.toHaveBeenCalled();
  });
});

describe("while it runs", () => {
  it("pauses the draft, and undoes the last pick, saying what it was", async () => {
    const app = openAs(commissioner, { draft: liveDraft(), board: oneTaken });
    expect(within(await commissionerPanel()).getByText(readingInAll("Last pick: Team 1 took Saka ARS, 1.01"))).toBeTruthy();
    await userEvent.click(await button(pauseWords));
    expect(app.draft.changes.pause).toHaveBeenCalledWith(league.leagueId);
    await userEvent.click(await button(undoLastWords));
    expect(app.draft.changes.undo).toHaveBeenCalledWith(league.leagueId, oneTaken.picks[0].pick);
  });

  it("says when the last pick was made in a slow draft only", async () => {
    const lastPickAt = Date.UTC(2026, 10, 15, 9, 14);
    openAs(commissioner, { draft: liveDraft(), board: { ...oneTaken, pickSeconds: 8 * 60 * 60, lastPickAt } });
    expect(within(await commissionerPanel()).getByText(readingInAll("Last pick: Team 1 took Saka ARS, 1.01, at 9.14am"))).toBeTruthy();
    cleanup();
    openAs(commissioner, { draft: liveDraft(), board: { ...oneTaken, lastPickAt } });
    expect(within(await commissionerPanel()).getByText(readingInAll("Last pick: Team 1 took Saka ARS, 1.01"))).toBeTruthy();
  });

  // The 10 seconds after the last pick, before the draft ends (#1458): no team is on the clock.
  it("still pauses and undoes the last pick while the draft is ending, with no one to pick for", async () => {
    const ending: DraftState = { status: "ending", startedAt: Date.now() - MINUTE_MS, rounds: 1, order: draftOrder, picksMade: 1, endsAt: Date.now() + 5 * SECOND_MS, pausedAt: undefined, ownPickBy: null };
    const app = openAs(commissioner, { draft: ending, board: oneTaken });
    await userEvent.click(await button(undoLastWords));
    expect(app.draft.changes.undo).toHaveBeenCalledWith(league.leagueId, oneTaken.picks[0].pick);
    expect(within(await commissionerPanel()).getByRole("button", { name: pauseWords })).toBeTruthy();
    expect(within(await commissionerPanel()).queryByRole("button", { name: /^Pick for/ })).toBeNull();
    expect(within(await commissionerPanel()).queryByText(pickForNobodyWords)).toBeNull();
  });

  // #1572 item 5: a team the draft order no longer holds is named missing, never left blank.
  it("says the last pick's team is missing when the draft order no longer holds it", async () => {
    const lostTeam = { ...oneTaken, picks: [{ ...oneTaken.picks[0], teamId: "gone" as (typeof draftOrder)[number]["teamId"] }] };
    openAs(commissioner, { draft: liveDraft(), board: lostTeam });
    expect(within(await commissionerPanel()).getByText(readingInAll(`Last pick: ${lostTeamWords} took Saka ARS, 1.01`))).toBeTruthy();
  });

  it("offers no undo before any pick is made", async () => {
    openAs(commissioner, { draft: { ...liveDraft(), picksMade: 0 } });
    expect((await button(undoLastWords)).hasAttribute("disabled")).toBe(true);
  });

  it("greys the pick time while it runs unpaused", async () => {
    openAs(commissioner, { draft: liveDraft(), board: oneTaken });
    expect((await pickTimeBox()).disabled).toBe(true);
    expect(within(await commissionerPanel()).getByText(whilePausedWords)).toBeTruthy();
  });

  it("while paused, resumes it and changes the pick time", async () => {
    const app = openAs(commissioner, { draft: liveDraft({ paused: true }), board: oneTaken });
    const box = await pickTimeBox();
    expect(box.disabled).toBe(false);
    await userEvent.clear(box);
    await userEvent.type(box, "60{Enter}");
    expect(app.draft.changes.setPickTime).toHaveBeenCalledWith(league.leagueId, 60);
    await userEvent.click(await button(resumeWords));
    expect(app.draft.changes.resume).toHaveBeenCalledWith(league.leagueId);
  });

  describe("Pick for the team on the clock (#1475)", () => {
    const pickFor = () => button(pickForWords("Team 2"));
    const select = async (name: string) => userEvent.click(await screen.findByRole("button", { name: selectLabel(name) }));

    it("is greyed until a player is selected", async () => {
      openAs(commissioner, { draft: liveDraft(), board: oneTaken, players: [RICE] });
      expect((await pickFor()).hasAttribute("disabled")).toBe(true);
    });

    it("says to choose a player first while none is selected, and not once one is (#4526)", async () => {
      openAs(commissioner, { draft: liveDraft(), board: oneTaken, players: [RICE] });
      expect(within(await commissionerPanel()).getByText(pickForNobodyWords)).toBeTruthy();
      await select("Rice");
      expect(within(await commissionerPanel()).queryByText(pickForNobodyWords)).toBeNull();
    });

    it("picks the selected player for the team on the clock, and lets him go", async () => {
      const app = openAs(commissioner, { draft: liveDraft(), board: oneTaken, players: [RICE] });
      await select("Rice");
      await userEvent.click(await pickFor());
      expect(app.draft.changes.pickFor).toHaveBeenCalledWith(league.leagueId, draftOrder[1].teamId, liveDraft().onTheClock.pick, RICE.playerId);
      expect(app.draft.changes.makePick).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: draftPlayerWords("Rice") })).toBeNull();
    });

    it("works while paused too", async () => {
      const app = openAs(commissioner, { draft: liveDraft({ paused: true }), board: oneTaken, players: [RICE] });
      await select("Rice");
      await userEvent.click(await pickFor());
      expect(app.draft.changes.pickFor).toHaveBeenCalledWith(league.leagueId, draftOrder[1].teamId, liveDraft().onTheClock.pick, RICE.playerId);
    });

    it("S04.44: is greyed by the team on the clock's squad rules, not his own, saying why in a sentence (#4941)", async () => {
      const app = openAs(commissioner, { draft: liveDraft(), board: oneTaken, players: [RICE], greyed: [], greyedOnTheClock: [{ playerId: RICE.playerId, reason: "clubFull" }] });
      await select("Rice");
      expect((await pickFor()).hasAttribute("disabled")).toBe(true);
      expect(within(await commissionerPanel()).getByText(pickForWhyNotWords("Rice", "Team 2", "clubFull", []))).toBeTruthy();
      expect(app.draft.useGreyedOnTheClock).toHaveBeenCalledWith(league.leagueId);
    });

    it("S04.44: is greyed for a selected player another team has since drafted, saying which in a sentence (#1560, #4941)", async () => {
      const riceTaken = { ...emptyBoard, picks: [{ pick: 1, teamId: draftOrder[0].teamId, auto: false, player: { playerId: RICE.playerId, name: "Rice", clubShortName: "ARS", clubName: "Arsenal", position: "W" as const } }] };
      openAs(commissioner, { draft: liveDraft(), board: riceTaken, players: [RICE] });
      await select("Rice");
      expect((await pickFor()).hasAttribute("disabled")).toBe(true);
      expect(within(await commissionerPanel()).getByText("Rice is already on Team 1")).toBeTruthy();
    });

    it("S04.44: says each squad rule the pick would break as a sentence naming the player and the team (#4941)", () => {
      const reasons = Object.keys(notLegalWords) as (keyof typeof notLegalWords)[];
      expect(reasons.map((why) => pickForWhyNotWords("Rice", "Team 2", why, [{ area: "goalkeeper", count: 1 }]))).toEqual([
        "Team 2 has a full squad", // one-home-ok: the test pins each sentence as a manager reads it
        "Team 2 can't take another player from Rice's club", // one-home-ok: the test pins each sentence as a manager reads it
        "Team 2 still needs 1 goalkeeper", // one-home-ok: the test pins each sentence as a manager reads it
        "Team 2 couldn't complete its squad after Rice", // one-home-ok: the test pins each sentence as a manager reads it
        "Rice would leave another team short", // one-home-ok: the test pins each sentence as a manager reads it
      ]);
    });

    it("S04.86: names what the team on the clock must still draft, not what his own does", async () => {
      openAs(commissioner, {
        draft: liveDraft(),
        board: { ...oneTaken, stillNeed: [{ area: "attack", count: 1 }] },
        players: [RICE],
        greyed: [],
        greyedOnTheClock: [{ playerId: RICE.playerId, reason: "areasShort" }],
        commissioner: { ...commissionerView, onTheClockNeeds: { stillNeed: [{ area: "goalkeeper", count: 2 }], stillNeedForEleven: [] } },
      });
      await select("Rice");
      expect(within(await commissionerPanel()).getByText("Team 2 still needs 2 goalkeepers")).toBeTruthy(); // one-home-ok: pins the words the spec gives
    });

    it("says why the pick is refused", async () => {
      openAs(commissioner, { draft: liveDraft(), board: oneTaken, players: [RICE], refusal: "The draft is over." });
      await select("Rice");
      await userEvent.click(await pickFor());
      expect((await within(await commissionerPanel()).findByRole("alert")).textContent).toBe("The draft is over.");
    });

    it("isn't offered before the start", async () => {
      openAs(commissioner);
      expect(within(await commissionerPanel()).queryByRole("button", { name: pickForWords("Team 2") })).toBeNull();
    });
  });

  // #1531: the room's reads took the minute, so as it turned Convex answered undefined for the new
  // args, the page blanked to Loading and the selected player and a half-typed pick time were lost.
  // None takes it now, the commissioner panel's included (#1697).
  it("keeps the selected player and a half-typed pick time as the minute turns", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const app = openAs(commissioner, { draft: liveDraft({ paused: true }), board: oneTaken, players: [RICE] });
    await userEvent.click(await screen.findByRole("button", { name: selectLabel("Rice") }));
    const box = await pickTimeBox();
    await userEvent.clear(box);
    await userEvent.type(box, "3m");

    act(() => vi.advanceTimersByTime(MINUTE_MS));

    expect(app.draft.useDraft).toHaveBeenLastCalledWith(league.leagueId);
    expect(app.draft.useCommissioner).toHaveBeenLastCalledWith(league.leagueId);
    expect((await button(pickForWords("Team 2"))).hasAttribute("disabled")).toBe(false);
    expect((await pickTimeBox()).value).toBe("3m");
  });

  it("says why a change is refused", async () => {
    openAs(commissioner, { draft: liveDraft(), board: oneTaken, refusal: "The draft is already paused." });
    await userEvent.click(await button(pauseWords));
    expect((await within(await commissionerPanel()).findByRole("alert")).textContent).toBe("The draft is already paused.");
  });
});
