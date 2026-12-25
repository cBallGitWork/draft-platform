import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { previewDraft } from "../../../src/draft/preview";
import { previewHome } from "../../../src/home/preview";
import { proLeague } from "../../../src/shared/preview";

// The preview's one made-up league (#1779), on League home's Calendar tab: the draft it shows is
// the draft room preview's, so the draft's day is seen in the preview and the smoke run (#2993).

const { leagueId } = proLeague;

it("S12.24: shows the draft room's live draft once on League home's Calendar, at its start (#2993)", () => {
  window.history.replaceState(null, "", "/?preview=manager");
  const draft = renderHook(() => previewDraft.useDraft(leagueId)).result.current;
  if (draft?.status !== "live") throw new Error("the draft room preview is live");
  const day = new Date(draft.startedAt);
  // The month either side too: a UK month's edge is an hour off UTC's in summer.
  const drafts = [-1, 0, 1].flatMap((by) => {
    const month = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + by, 1));
    return previewHome.useCalendarMonth(leagueId, { year: month.getUTCFullYear(), month: month.getUTCMonth() + 1 })!.filter(({ kind }) => kind === "draft");
  });
  expect(drafts).toEqual([{ kind: "draft", at: draft.startedAt }]);
});
