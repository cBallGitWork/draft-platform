// The draft report after the last pick (spec/04 S04.84; #5028): whoever is in the draft room as the
// last pick's 10 seconds run out is taken to it, on the Table page's Draft tab; an old link to a
// finished draft's room stays there, with a link to the report.

import { act, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import type { DraftState } from "../../../src/draft/seam";
import { readDraftReportLink } from "../../../src/draft/words";
import { DRAFT_PATH, TABLE_PATH } from "../../../src/frame/menu";
import { draftOrder, emptyBoard } from "../../support/src/draft.harness";
import { manager, openApp } from "../../support/src/shell.harness";

const started = { startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6 };
const ending: DraftState = { status: "ending", ...started, endsAt: Date.now() + PICK_GAP_MS, pausedAt: undefined, ownPickBy: null };
const over: DraftState = { status: "over", ...started };
const openRoom = (draft: DraftState) => openApp(DRAFT_PATH, manager, { draft: { draft, board: emptyBoard } });

it("S04.84 the last pick's 10 seconds run out with the room open: the report shows", async () => {
  const app = openRoom(ending);
  await screen.findByRole("heading", { level: 1 });
  expect(app.path()).toBe(DRAFT_PATH);
  act(() => app.draft.serverHolds(over));
  await waitFor(() => expect(app.path()).toBe(TABLE_PATH));
  expect(app.search()).toBe("?tab=draft");
});

it("S04.84 opening a finished room later doesn't move him, and links to the report", async () => {
  const app = openRoom(over);
  const link = await screen.findByRole("link", { name: readDraftReportLink });
  expect(link.getAttribute("href")).toBe(`${TABLE_PATH}?tab=draft`);
  expect(app.path()).toBe(DRAFT_PATH);
});
