// Moving a match on the dashboard's Matches tab (#1417, #2271; spec/07 S07.9), and his log of moves (spec/15).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { matchMoveRefusals, matchMoveWarnings } from "../../../convex/gameweeks/matchMoves";
import { MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import {
  fixturesTitle,
  moreMovesWords,
  movedFromWords,
  moveLogTitle,
  moveLocksNo,
  moveLocksQuestion,
  moveLocksYes,
  moveLogWords,
  moveToLabel,
  moveWords,
  noGameweekMatchesWords,
  noMovesWords,
  pickMatchLabel,
  undoMoveWords,
} from "../../../src/admin/matchesTab/words";
import { ADMIN_MATCHES_PATH } from "../../../src/admin/paths";
import type { GameweekMatch } from "../../../src/admin/seam";
import { nextGameweekLabel, previousGameweekLabel } from "../../../src/shared/controls/words";
import { gameweekShort } from "../../../src/shared/when/words";
import { OPENING_GAMEWEEK, SEASON_GAMEWEEKS, type AdminData } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

const openMatches = (data: AdminData = {}) => openApp(ADMIN_MATCHES_PATH, admin, { admin: data });

const ARSENAL_SPURS: GameweekMatch = { fixtureCode: 141, match: "Arsenal v Spurs", kickoff: Date.parse("2026-12-05T15:00:00Z"), score: null, move: null };
const CHELSEA_FULHAM: GameweekMatch = { fixtureCode: 142, match: "Chelsea v Fulham", kickoff: null, score: null, move: { unmoved: 13 } };

/** Each match's row, without the column heads. */
const fixtureRows = async () => within(await screen.findByRole("table", { name: fixturesTitle })).getAllByRole("row").slice(1);
/** The picked match's panel. */
const panelOf = async (match: GameweekMatch) => within(await screen.findByRole("region", { name: match.match }));

async function moveTo(match: GameweekMatch, gameweek: number) {
  const panel = await panelOf(match);
  await userEvent.selectOptions(panel.getByRole("combobox", { name: moveToLabel }), gameweekShort(gameweek));
  await userEvent.click(panel.getByRole("button", { name: moveWords }));
  return panel;
}

describe("moving a match", () => {
  it("opens on the current gameweek's matches, marking the one he moved in", async () => {
    const app = openMatches({ gameweekMatches: [ARSENAL_SPURS, CHELSEA_FULHAM] });
    const [first, second] = await fixtureRows();
    expect(app.admin.useGameweekMatches).toHaveBeenLastCalledWith(OPENING_GAMEWEEK);
    expect(first.textContent).toContain(ARSENAL_SPURS.match);
    expect(first.textContent).not.toContain(movedFromWords(13));
    expect(second.textContent).toContain(movedFromWords(13));
  });

  it("S07.9: opens on the gameweek whose default deadline has passed, 10 minutes before its first match kicks off", async () => {
    const app = openMatches({
      firstKickoffs: [
        { gameweek: 18, firstKickoff: Date.now() - WEEK_MS },
        { gameweek: 19, firstKickoff: Date.now() + 10 * MINUTE_MS },
      ],
    });
    await screen.findByText(noGameweekMatchesWords);
    expect(app.admin.useGameweekMatches).toHaveBeenLastCalledWith(19);
  });

  it("shows another gameweek from its tab or the arrows, to either end of the season, and says so when one has no matches", async () => {
    const app = openMatches();
    expect(await screen.findByText(noGameweekMatchesWords)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: gameweekShort(OPENING_GAMEWEEK + 1) }));
    expect(app.admin.useGameweekMatches).toHaveBeenLastCalledWith(OPENING_GAMEWEEK + 1);
    const press = async (name: string) => {
      const arrow = screen.getByRole("button", { name }) as HTMLButtonElement;
      for (let presses = 0; presses < SEASON_GAMEWEEKS && !arrow.disabled; presses++) await userEvent.click(arrow);
    };
    await press(previousGameweekLabel);
    expect(app.admin.useGameweekMatches).toHaveBeenLastCalledWith(1);
    await press(nextGameweekLabel);
    expect(app.admin.useGameweekMatches).toHaveBeenLastCalledWith(SEASON_GAMEWEEKS);
  });

  it("moves the match picked to the gameweek chosen, and shows the server's deadline warnings", async () => {
    const app = openMatches({ gameweekMatches: [CHELSEA_FULHAM, ARSENAL_SPURS] });
    const warning = matchMoveWarnings.past(15, ["Pro League"]);
    app.admin.moveMatch.mockResolvedValueOnce({ warnings: [warning] });
    await userEvent.click(await screen.findByRole("button", { name: pickMatchLabel(ARSENAL_SPURS.match) }));
    await moveTo(ARSENAL_SPURS, 16);

    expect(app.admin.moveMatch).toHaveBeenCalledExactlyOnceWith(ARSENAL_SPURS.fixtureCode, 16);
    expect((await screen.findByText(warning)).getAttribute("role")).toBe("status");
  });

  it("clears his move of a match he moved, and offers no clear for one he hasn't", async () => {
    const app = openMatches({ gameweekMatches: [ARSENAL_SPURS, CHELSEA_FULHAM] });
    expect((await panelOf(ARSENAL_SPURS)).queryByRole("button", { name: undoMoveWords })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: pickMatchLabel(CHELSEA_FULHAM.match) }));
    await userEvent.click((await panelOf(CHELSEA_FULHAM)).getByRole("button", { name: undoMoveWords }));
    expect(app.admin.moveMatch).toHaveBeenCalledExactlyOnceWith(CHELSEA_FULHAM.fixtureCode, null);
  });

  it("S07.9 asks first before a move that would lock a gameweek at once, and moves nothing when he leaves it", async () => {
    const app = openMatches({ gameweekMatches: [ARSENAL_SPURS] });
    app.admin.moveLocks.mockResolvedValue({ leagues: ["Pro League"] });
    const panel = await moveTo(ARSENAL_SPURS, 15);

    expect(app.admin.moveLocks).toHaveBeenLastCalledWith(ARSENAL_SPURS.fixtureCode, 15);
    expect(await panel.findByText(moveLocksQuestion(15, ["Pro League"]))).toBeTruthy();
    await userEvent.click(panel.getByRole("button", { name: moveLocksNo }));
    expect(app.admin.moveMatch).not.toHaveBeenCalled();

    await userEvent.click(panel.getByRole("button", { name: moveWords }));
    await userEvent.click(await panel.findByRole("button", { name: moveLocksYes }));
    expect(app.admin.moveMatch).toHaveBeenCalledExactlyOnceWith(ARSENAL_SPURS.fixtureCode, 15);
  });

  it("S07.9 asks first before undoing a move that would lock the gameweek it goes back to", async () => {
    const app = openMatches({ gameweekMatches: [CHELSEA_FULHAM] });
    app.admin.moveLocks.mockResolvedValue({ leagues: ["Pro League"] });
    const panel = await panelOf(CHELSEA_FULHAM);
    await userEvent.click(panel.getByRole("button", { name: undoMoveWords }));

    expect(await panel.findByText(moveLocksQuestion(13, ["Pro League"]))).toBeTruthy();
    await userEvent.click(panel.getByRole("button", { name: moveLocksYes }));
    expect(app.admin.moveMatch).toHaveBeenCalledExactlyOnceWith(CHELSEA_FULHAM.fixtureCode, null);
  });

  it("shows why a move was refused", async () => {
    const app = openMatches({ gameweekMatches: [ARSENAL_SPURS] });
    app.admin.moveMatch.mockResolvedValueOnce(matchMoveRefusals.dropped);
    const panel = await moveTo(ARSENAL_SPURS, 15);
    expect((await panel.findByRole("alert")).textContent).toBe(matchMoveRefusals.dropped);
  });
});

describe("his log of moves", () => {
  it("lists each move and clear, newest first, each match named", async () => {
    const at = Date.parse("2026-11-12T10:00:00Z");
    openMatches({
      moveLog: {
        rows: [
          { fixtureCode: 142, match: "Chelsea v Fulham", from: 15, to: null, at },
          { fixtureCode: 142, match: "Chelsea v Fulham", from: 14, to: 15, at: at - 1 },
        ],
        more: true,
      },
    });
    const panel = await screen.findByRole("region", { name: moveLogTitle });
    const moves = within(within(panel).getByRole("table", { name: moveLogTitle })).getAllByRole("row").slice(1);
    expect(moves.map((row) => row.textContent)).toEqual([
      expect.stringContaining(moveLogWords({ from: 15, to: null })),
      expect.stringContaining(moveLogWords({ from: 14, to: 15 })),
    ]);
    expect(within(panel).getByText(moreMovesWords(2))).toBeTruthy();
  });

  it("says when no match has been moved", async () => {
    openMatches({ moveLog: { rows: [], more: false } });
    const panel = await screen.findByRole("region", { name: moveLogTitle });
    expect(within(panel).getByText(noMovesWords)).toBeTruthy();
  });
});
