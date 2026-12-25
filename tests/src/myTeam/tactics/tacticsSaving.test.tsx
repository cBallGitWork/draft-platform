// My team's Tactics tab, saving (#14; #851): each move saves itself, with no button, the line
// saying when it landed (#987); its refusal in its words, the move kept; Undo back through every move
// since the tab was opened, across saves; an edit kept sound when the squad changes under it; a
// refusal that clears once the lineup it was about is changed; and an answer that lands after a
// later move, which says nothing.

import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { forgetServerTime, serverNow, syncServerTime } from "../../../../src/shared/serverClock";
import { lineupRefusals } from "../../../../convex/lineup/lineupWords";
import { reloadedWords, saveFailedWords, savedWords, startingWords } from "../../../../src/myTeam/tactics/words";
import { league } from "../../../support/src/shell.harness";
import { OPEN_PICKED, TACTICS_GAMEWEEK, openTactics } from "../../../support/src/tactics.harness";
import {
  ARRIZABALAGA,
  RAYA,
  REFUSAL,
  SALIBA,
  SALIBAS_CELL,
  SAVED,
  SAVED_LINE,
  SQUAD,
  STARTERS,
  WHITE,
  at,
  blockOf,
  member,
  nothingToUndo,
  onPitchNamed,
  openTacticsTab,
  benchOrder,
  openedPitch,
  pickFormation,
  pickUp,
  swap,
  undo,
} from "../../../support/src/tacticsScreen.harness";


/** White, on the bench, swapped in for Saliba, once the tab is up. */
const whiteForSaliba = () => swap(WHITE, SALIBA);

/** White swapped in for Saliba, the server answering `answer`; the app and its alert. */
async function refusedWith(answer: string) {
  const app = openTacticsTab({ tactics: SAVED, saveAnswer: answer });
  await whiteForSaliba();
  return { app, alert: await screen.findByRole("alert") };
}

describe("saving", () => {
  it("saves nothing until something moves, then saves each move as it stands, with no button", async () => {
    const app = await openedPitch();
    expect(app.myTeam.lineupChanges.save).not.toHaveBeenCalled();
    // Save preset… saves a plan (#992), never the lineup.
    expect(screen.queryByRole("button", { name: /^Save(?! preset…)/ })).toBeNull();
    const statusesBefore = screen.getAllByRole("status");

    await swap(ARRIZABALAGA, RAYA);

    expect(app.myTeam.lineupChanges.save).toHaveBeenCalledWith(league.leagueId, {
      starters: [at(ARRIZABALAGA, { area: "goalkeeper", lane: "centre" }), ...STARTERS.slice(1)],
      bench: [RAYA.playerCode, WHITE.playerCode],
      instructions: OPEN_PICKED,
    });
    const saved = await screen.findByText(SAVED_LINE);
    // The live region was in the page, empty, before the save, so the words are announced.
    expect(saved.getAttribute("role")).toBe("status");
    expect(statusesBefore).toContain(saved);
  });

  it("says when the save landed: \"Line-up saved 2.02pm\" (spec/05, Moving players)", async () => {
    await openedPitch({ tactics: SAVED });
    const before = Date.now();
    await whiteForSaliba();
    const line = (await screen.findByText(SAVED_LINE)).textContent;
    expect([savedWords(before), savedWords(Date.now())]).toContain(line);
  });

  it("TC-053 (S05.50: the server's clock, not the laptop's): with the laptop two hours slow, the line says the server's time", async () => {
    await openedPitch({ tactics: SAVED });
    await act(() => syncServerTime(async () => Date.now() + 2 * HOUR_MS));
    try {
      await whiteForSaliba();
      const line = (await screen.findByText(SAVED_LINE)).textContent;
      expect([savedWords(serverNow() - MINUTE_MS), savedWords(serverNow())]).toContain(line);
      expect(line).not.toBe(savedWords(Date.now()));
    } finally {
      forgetServerTime();
    }
  });

  it("TC-065 (spec/05 Moving players): a move saved after the deadline, for the next gameweek, says which", async () => {
    await openedPitch({ tactics: SAVED, saveAnswer: TACTICS_GAMEWEEK + 1 });
    await whiteForSaliba();
    expect(await screen.findByText(savedWords(Date.now(), TACTICS_GAMEWEEK + 1))).toBeTruthy();
    expect(savedWords(Date.now(), TACTICS_GAMEWEEK + 1)).toContain(`for GW${TACTICS_GAMEWEEK + 1}`);
  });

  it("shows the server's refusal in its words, keeping the move", async () => {
    expect((await refusedWith(REFUSAL)).alert.textContent).toBe(REFUSAL);
    expect(blockOf(WHITE, SALIBAS_CELL)).toBeTruthy();
  });

  it("says a save that failed for another reason plainly", async () => {
    expect((await refusedWith(saveFailedWords)).alert.textContent).toBe(saveFailedWords);
  });

  describe("a refusal, once the lineup it was about is changed (#622)", () => {
    it("clears when a player moves and the move saves", async () => {
      const { app } = await refusedWith(REFUSAL);
      app.myTeam.lineupChanges.save.mockResolvedValueOnce(TACTICS_GAMEWEEK);
      await swap(SALIBA, WHITE);
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("stays while a player is only picked up, nothing yet changed", async () => {
      await refusedWith(REFUSAL);
      await pickUp(RAYA);
      expect(screen.getByRole("alert").textContent).toBe(REFUSAL);
    });

    it("clears when a preset is picked and saves", async () => {
      const { app } = await refusedWith(REFUSAL);
      app.myTeam.lineupChanges.save.mockResolvedValueOnce(TACTICS_GAMEWEEK);
      await pickFormation("4-4-2");
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  describe("an answer that lands after a later move (#642)", () => {
    /** White swapped in for Saliba, the server holding back its `answer`; Saliba then swapped
     *  back in if the later move has its own `laterAnswer`, and the first answer let go. */
    async function answerLands(answer: number | string, laterAnswer: number | string | null) {
      const app = openTacticsTab({ tactics: SAVED, saveAnswer: answer, saveHeld: true });
      await whiteForSaliba();
      if (laterAnswer !== null) {
        // The later move's own save answers at once, so only the first is still waiting.
        app.myTeam.lineupChanges.save.mockResolvedValueOnce(laterAnswer);
        await swap(SALIBA, WHITE);
      }
      // The first answer lands two hours on, so a line it left would say another time.
      const now = Date.now();
      const later = vi.spyOn(Date, "now").mockReturnValue(now + 2 * HOUR_MS);
      await act(async () => app.myTeam.letSaveGo());
      later.mockRestore();
    }

    it("says nothing of a refusal of the lineup sent before", async () => {
      await answerLands(REFUSAL, TACTICS_GAMEWEEK);
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("says nothing of the lineup sent before being saved: the line keeps the later save's time", async () => {
      const before = Date.now();
      await answerLands(TACTICS_GAMEWEEK, TACTICS_GAMEWEEK);
      expect([savedWords(before), savedWords(Date.now())]).toContain(screen.getByText(SAVED_LINE).textContent);
    });

    it("still says a refusal that lands with nothing moved since", async () => {
      await answerLands(REFUSAL, null);
      expect(screen.getByRole("alert").textContent).toBe(REFUSAL);
    });

    it("still says a save that lands with nothing moved since", async () => {
      await answerLands(TACTICS_GAMEWEEK, null);
      expect(screen.getByText(SAVED_LINE)).toBeTruthy();
    });
  });
});

// TC-056 (S05.64): Bob swaps, then loses the network before the save answers. Convex holds the
// save until he is back, so the fake server holds its answer; one that fails instead reaches the
// page as saveFailedWords (liveTactics.test.tsx turns an offline error into them).
describe("TC-056 (S05.64): a save cut off by the network", () => {
  it("never says saved while it waits, and says when it landed once it does", async () => {
    const app = openTacticsTab({ tactics: SAVED, saveHeld: true });
    await whiteForSaliba();
    expect(screen.queryByText(SAVED_LINE)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();

    await act(async () => app.myTeam.letSaveGo());
    expect(await screen.findByText(SAVED_LINE)).toBeTruthy();
  });

  it("that fails says so, and never says saved", async () => {
    const { alert } = await refusedWith(saveFailedWords);
    expect(alert.textContent).toBe(saveFailedWords);
    expect(screen.queryByText(SAVED_LINE)).toBeNull();
  });
});

describe("Undo (spec/05, Moving players)", () => {
  it("has nothing to undo when the tab opens", async () => {
    await openedPitch();
    expect(nothingToUndo()).toBe(true);
  });

  it("keeps the focus once the last move is undone by keyboard, and a press more does nothing", async () => {
    const app = await openedPitch();
    await whiteForSaliba();
    undo().focus();
    await userEvent.keyboard("{Enter}");
    expect(nothingToUndo()).toBe(true);
    expect(document.activeElement).toBe(undo());
    const saves = app.myTeam.lineupChanges.save.mock.calls.length;
    await userEvent.keyboard("{Enter}");
    expect(app.myTeam.lineupChanges.save).toHaveBeenCalledTimes(saves);
  });

  it("walks back three moves, one at a time, across their saves, saving each lineup it goes back to", async () => {
    const app = await openedPitch();
    await whiteForSaliba();
    await screen.findByText(SAVED_LINE);
    await swap(ARRIZABALAGA, RAYA);
    await swap(SALIBA, WHITE);
    const { calls } = app.myTeam.lineupChanges.save.mock;
    expect(calls).toHaveLength(3);
    const [[, afterOne], [, afterTwo]] = calls;

    await userEvent.click(undo());
    expect(blockOf(WHITE, SALIBAS_CELL)).toBeTruthy();
    expect(app.myTeam.lineupChanges.save).toHaveBeenLastCalledWith(league.leagueId, afterTwo);
    await userEvent.click(undo());
    expect(blockOf(RAYA, { area: "goalkeeper", lane: "centre" })).toBeTruthy();
    expect(app.myTeam.lineupChanges.save).toHaveBeenLastCalledWith(league.leagueId, afterOne);
    await userEvent.click(undo());
    expect(onPitchNamed(WHITE.name)).toBeNull();
    expect(app.myTeam.lineupChanges.save).toHaveBeenLastCalledWith(league.leagueId, { starters: STARTERS, bench: [ARRIZABALAGA.playerCode, WHITE.playerCode], instructions: OPEN_PICKED });
    expect(nothingToUndo()).toBe(true);
  });
});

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

describe("the squad changing under an edit", () => {
  it("drops a starter who left and puts one who joined at the end of the bench", async () => {
    const app = await openedPitch();
    await whiteForSaliba();

    const SAKA = member(7, "Saka", ["W"]);
    app.myTeam.serverHolds(openTactics({ ...SAVED, squad: [...SQUAD.filter((each) => each !== WHITE), SAKA] }));

    expect(await screen.findByText(startingWords(STARTERS.length - 1))).toBeTruthy();
    expect(onPitchNamed(WHITE.name)).toBeNull();
    expect(benchOrder()).toEqual([ARRIZABALAGA.name, SALIBA.name, SAKA.name]);
  });

  it("saves an Undo back past the change as the pitch shows it, never naming a player who left (#1562)", async () => {
    const app = await openedPitch();
    await whiteForSaliba();
    await swap(ARRIZABALAGA, RAYA);

    const SAKA = member(7, "Saka", ["W"]);
    app.myTeam.serverHolds(openTactics({ ...SAVED, squad: [...SQUAD.filter((each) => each !== WHITE), SAKA] }));
    await userEvent.click(undo());

    const sent = app.myTeam.lineupChanges.save.mock.lastCall?.[1];
    const named = [...(sent?.starters.map((starter) => starter.playerCode) ?? []), ...(sent?.bench ?? [])];
    expect(named).not.toContain(WHITE.playerCode);
    expect(sent?.bench.at(-1)).toBe(SAKA.playerCode);
    expect(onPitchNamed(WHITE.name)).toBeNull();
  });
});
