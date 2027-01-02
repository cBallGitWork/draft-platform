// What the draft room's title bar tells a manager about himself (spec/04; the approved draft room
// pictures, #4669): while he is on auto-pick, a notice under it says why, whether his next pick is
// still his, and the last one made for him, with Take control back, in place of the Auto-pick panel
// (S04.29, S04.45); and while the draft is live, which areas his squad is still short in (S04.48),
// which the selected player's Your squad line says he'd fill.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DraftBoard } from "../../../src/draft/seam";
import {
  AUTO_PICK_TITLE,
  BOARD_TITLE,
  countsAsWords,
  onAutoPickWords,
  stillNeedHead,
  stillNeedWords,
  takeControlBackWords,
  emptySquadWords,
  notAMidfielderWords,
  yourSquadHead,
  type OnAutoPick,
} from "../../../src/draft/words";
import { autoWords } from "../../../src/shared/words";
import { codeRead } from "../../support/src/clubCode";
import { draftOrder, emptyBoard, liveDraft, YOUR_TEAM } from "../../support/src/draft.harness";
import { draftAt, FIGURES, openPickingRoom, PALMER, SAKA, selectPlayer } from "../../support/src/draftScreen.harness";
import { league } from "../../support/src/shell.harness";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";

type AutoPick = NonNullable<DraftBoard["yourAutoPick"]>;
const MISSED_TWO: AutoPick = { on: true, timeouts: 2, limit: 2, fullClock: true };

/** The room with the reader on this auto-pick, on the clock or not, the board holding `picks`. */
const openOn = (yourAutoPick: AutoPick, { yours = true, picks = emptyBoard.picks }: { yours?: boolean; picks?: DraftBoard["picks"] } = {}) =>
  openPickingRoom({ draft: draftAt(yours), board: { ...emptyBoard, picks, yourAutoPick } });
/** The notice's words, its first sentence and the rest, as it shows them. */
const noticeSays = async (on: OnAutoPick) => {
  const { lead, rest } = onAutoPickWords(on);
  expect((await screen.findByText(lead)).parentElement?.textContent).toBe(`${lead} ${rest}`);
};
const autoPickPanel = () => screen.queryByRole("region", { name: AUTO_PICK_TITLE });

describe("the auto-pick notice (S04.29)", () => {
  it("S04.29 after missed picks, on the clock: this one is still his, and the panel has gone", async () => {
    openOn(MISSED_TWO);
    await noticeSays({ kind: "missed", missed: 2, thisOne: true });
    expect(screen.getByText(/^You're on auto-pick after 2 missed picks\.$/)).toBeTruthy(); // one-home-ok: pins the words the picture draws
    expect(autoPickPanel()).toBeNull();
  });

  it("S04.29 after one missed pick says it in the singular", async () => {
    openOn({ on: true, timeouts: 1, limit: 1, fullClock: true });
    await noticeSays({ kind: "missed", missed: 1, thisOne: true });
    expect(screen.getByText(/after 1 missed pick\.$/)).toBeTruthy(); // one-home-ok: pins the singular the words build
  });

  it("S04.29 off the clock: his next pick is still his", async () => {
    openOn(MISSED_TWO, { yours: false });
    await noticeSays({ kind: "missed", missed: 2, thisOne: false });
  });

  it("S04.45 put on it by the commissioner, his missed picks under the limit, his full clock still to come", async () => {
    openOn({ on: true, timeouts: 0, limit: 2, fullClock: true });
    await noticeSays({ kind: "commissioner", thisOne: true });
  });

  it("S04.29 his picks made at once: names the last one it made, which the board marks auto", async () => {
    const picks = [
      { pick: 1, teamId: draftOrder[0].teamId, auto: false, player: { playerId: 10, name: "Saka", clubShortName: "ARS", clubName: "Arsenal", position: "W" as const } },
      { pick: 2, teamId: YOUR_TEAM, auto: true, player: { playerId: 11, name: "Salah", clubShortName: "LIV", clubName: "Liverpool", position: "W" as const } },
    ];
    openPickingRoom({ draft: liveDraft({ picksMade: 2 }), board: { ...emptyBoard, picks, yourAutoPick: { on: true, timeouts: 3, limit: 2 } } });
    await noticeSays({ kind: "atOnce", lastAutoSlot: "1.02" });
    const board = await screen.findByRole("region", { name: BOARD_TITLE });
    expect(within(within(board).getAllByRole("row")[1]).getAllByRole("cell")[1].textContent).toBe(`WSalahLIV, 1.02, ${autoWords}`);
  });

  it("S04.29 his picks made at once before it has made one", async () => {
    openOn({ on: true, timeouts: 1, limit: 2 });
    await noticeSays({ kind: "atOnce", lastAutoSlot: null });
  });

  it("S04.29 its button takes him off it, and the panel comes back in the notice's place", async () => {
    const app = openOn(MISSED_TWO);
    const { lead } = onAutoPickWords({ kind: "missed", missed: 2, thisOne: true });
    await screen.findByText(lead);
    await userEvent.click(screen.getByRole("button", { name: takeControlBackWords }));
    expect(app.draft.listChanges.takeControlBack).toHaveBeenCalledWith(league.leagueId);

    app.draft.boardHolds({ ...emptyBoard, yourAutoPick: { on: false, timeouts: 0, limit: 2 } });
    expect(await screen.findByRole("region", { name: AUTO_PICK_TITLE })).toBeTruthy();
    expect(screen.queryByText(lead)).toBeNull();
  });

  it("S04.29 isn't there off auto-pick, the panel is", async () => {
    openOn({ on: false, timeouts: 1, limit: 2 });
    expect(await screen.findByRole("region", { name: AUTO_PICK_TITLE })).toBeTruthy();
    expect(screen.queryByRole("button", { name: takeControlBackWords })).toBeNull();
  });
});

describe("what he still needs (S04.48)", () => {
  const needing = (stillNeed: DraftBoard["stillNeed"]) => openPickingRoom({ draft: draftAt(true), board: { ...emptyBoard, maxPerClub: 2, stillNeed }, figures: FIGURES });
  const fact = (dt: string) => screen.getByText(dt).nextElementSibling?.textContent;

  it("S04.48 the title bar's last fact names each area he's short in, one of a kind in the singular", async () => {
    needing([
      { area: "goalkeeper", count: 2 },
      { area: "defence", count: 3 },
      { area: "midfield", count: 1 },
      { area: "attack", count: 2 },
    ]);
    expect(await screen.findByText(stillNeedHead)).toBeTruthy();
    expect(fact(stillNeedHead)).toBe("2 goalkeepers, 3 defenders, 1 midfielder, 2 forwards"); // one-home-ok: pins the words the picture draws
  });

  it("S04.48 isn't there once every minimum is met", async () => {
    needing([]);
    await selectPlayer(SAKA.name);
    expect(screen.queryByText(stillNeedHead)).toBeNull();
  });

  it("S04.48 Your squad says what the selected player counts as in one area he'd fill", async () => {
    needing([
      { area: "goalkeeper", count: 1 },
      { area: "attack", count: 2 },
    ]);
    await selectPlayer(PALMER.name);
    const panel = screen.getByRole("region", { name: `${PALMER.name}${codeRead(CHELSEA)}` });
    expect(within(panel).getByText(yourSquadHead).nextElementSibling?.textContent).toMatch(/, counts as a forward$/); // one-home-ok: pins the words the picture draws
  });

  it("S04.48 Your squad names both areas for one who'd fill either", async () => {
    needing([
      { area: "midfield", count: 1 },
      { area: "attackingMidfield", count: 1 },
    ]);
    await screen.findByText(stillNeedHead);
    expect(fact(stillNeedHead)).toBe(stillNeedWords([{ area: "midfield", count: 1 }, { area: "attackingMidfield", count: 1 }]));
    await selectPlayer(SAKA.name);
    const panel = screen.getByRole("region", { name: `${SAKA.name}${codeRead(ARSENAL)}` });
    expect(within(panel).getByText(yourSquadHead).nextElementSibling?.textContent).toBe(`${emptySquadWords}${countsAsWords(["midfield", "attackingMidfield"])}`);
  });

  it("S04.48 Your squad adds nothing for one who'd fill none of them", async () => {
    needing([{ area: "goalkeeper", count: 1 }]);
    await selectPlayer(SAKA.name);
    const panel = screen.getByRole("region", { name: `${SAKA.name}${codeRead(ARSENAL)}` });
    expect(within(panel).getByText(yourSquadHead).nextElementSibling?.textContent).not.toContain("counts as");
  });

  const forEleven = (board: Partial<DraftBoard>) => openPickingRoom({ draft: draftAt(true), board: { ...emptyBoard, ...board }, figures: FIGURES });

  it("S04.76 once every minimum is met, it names the positions he lacks for eleven", async () => {
    forEleven({ stillNeedForEleven: [{ position: "CB", count: 2 }, { position: "CM", count: 1 }] });
    await screen.findByText(stillNeedHead);
    expect(fact(stillNeedHead)).toBe("2 centre-backs, a central midfielder"); // one-home-ok: pins the spec's words
  });

  it("S04.48 while an area is short it names the areas alone, never the positions of an eleven", async () => {
    forEleven({
      stillNeed: [{ area: "goalkeeper", count: 2 }, { area: "defence", count: 3 }],
      stillNeedForEleven: [{ position: "GK", count: 1 }, { position: "CB", count: 2 }, { position: "CM", count: 1 }],
    });
    await screen.findByText(stillNeedHead);
    expect(screen.getAllByText(stillNeedHead)).toHaveLength(1);
    expect(fact(stillNeedHead)).toBe("2 goalkeepers, 3 defenders"); // one-home-ok: pins the spec's words
  });

  it("S04.83 an attacking midfielder's panel says he isn't a midfielder while one is needed, and not after", async () => {
    const app = forEleven({ stillNeedForEleven: [{ position: "CM", count: 1 }] });
    await selectPlayer(PALMER.name);
    const panel = screen.getByRole("region", { name: `${PALMER.name}${codeRead(CHELSEA)}` });
    const squadLine = () => within(panel).getByText(yourSquadHead).nextElementSibling?.textContent;
    expect(squadLine()).toBe(`${emptySquadWords}${notAMidfielderWords}`);
    expect(notAMidfielderWords).toBe(", doesn't count as a midfielder"); // one-home-ok: pins the spec's words
    app.draft.boardHolds({ ...emptyBoard, stillNeedForEleven: [{ position: "ST", count: 1 }] });
    await waitFor(() => expect(squadLine()).toBe(emptySquadWords));
  });

  it("S04.83 a midfielder's panel never says it", async () => {
    forEleven({ stillNeed: [{ area: "midfield", count: 1 }] });
    await selectPlayer(SAKA.name);
    const panel = screen.getByRole("region", { name: `${SAKA.name}${codeRead(ARSENAL)}` });
    expect(within(panel).getByText(yourSquadHead).nextElementSibling?.textContent).not.toContain(notAMidfielderWords);
  });
});
