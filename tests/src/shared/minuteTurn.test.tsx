// The screens that ask the server at their minute, across the minute's turn: each minute asks
// again, and the last answer stays up while the next loads, so the screen neither blanks nor loses
// what is half typed. The live seams' reads, Convex faked. Scouting's is in
// tests/src/scouting/minuteTurn.test.tsx.

import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { MINUTE_MS } from "../../../convex/shared/time";
import { useLiveAdmin } from "../../../src/admin/liveAdmin";
import { ADMIN_FEEDS_PATH } from "../../../src/admin/paths";
import { feedsTitle } from "../../../src/admin/feedsTab/words";
import { useLiveJoining } from "../../../src/joining/liveJoining";
import { endedInviteWords } from "../../../src/joining/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { useLivePatches } from "../../../src/patches/livePatches";
import { bannerWords, tagWords } from "../../../src/patches/words";
import { livePlayerCard } from "../../../src/playerCard/livePlayerCard";
import { playerCardPath } from "../../../src/playerCard/paths";
import { PlayerCardPage } from "../../../src/playerCard/PlayerCardPage";
import { loadingWords, noSuchPlayerWords, OVERRIDE_TITLE, overrideLabels } from "../../../src/playerCard/words";
import { answeredAtFirstMinute } from "../../support/src/convexReact.harness";
import { AT_ONE, AT_W } from "../../support/src/playerCardScreen.harness";
import { admin, commissioned, league, manager, managerIn, newcomer, openApp } from "../../support/src/shell.harness";

const convex = vi.hoisted(() => ({ card: vi.fn(), banner: vi.fn(), feeds: vi.fn(), owed: vi.fn(), ended: vi.fn() }));
vi.mock("convex/react", async () => ({
  ...(await import("../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "playerCard/playerCard:card": convex.card,
      "scoring/patchNotes:banner": convex.banner,
      "admin/feeds:feeds": convex.feeds,
      "admin/feeds:owed": convex.owed,
      "joining/endedInvite:mine": convex.ended,
    },
  }),
  // The seams' changes, which no test here makes.
  useMutation: () => vi.fn(),
  useAction: () => vi.fn(),
}));

// A fixed start, so a slow run never crosses a real minute of its own (#2160).
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.parse("2026-11-14T12:00:01Z") }));
afterEach(() => vi.useRealTimers());

/** Turns the minute, and checks `query` was asked again at the new one. */
function minuteTurns(query: typeof convex.card) {
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(new Set(query.mock.calls.map(([{ now }]) => now)).size).toBe(2);
}

test("a half-typed override stays on the player card", async () => {
  convex.card.mockImplementation(answeredAtFirstMinute({ ...AT_ONE, matches: [AT_W] }));
  const app = openApp(playerCardPath(league.leagueId, AT_ONE.code), managerIn(commissioned), { playerCard: { cards: [AT_ONE] } });
  app.playerCard.usePlayerCard.mockImplementation(livePlayerCard.usePlayerCard);
  await userEvent.click(await screen.findByRole("button", { name: OVERRIDE_TITLE }));
  await userEvent.type(screen.getByRole("textbox", { name: overrideLabels.reason }), "Half a reason");

  minuteTurns(convex.card);
  expect(screen.queryByRole("textbox", { name: overrideLabels.reason })).toHaveProperty("value", "Half a reason");
});

test("another player's card loads afresh, never showing the last one's answer", () => {
  const NO_ONE = 999;
  convex.card.mockImplementation(({ playerCode }) => (playerCode === NO_ONE ? null : undefined));
  const page = (playerCode: number) => <PlayerCardPage league={league} runs={false} playerCode={playerCode} seam={livePlayerCard} />;
  const { rerender } = render(page(NO_ONE));
  expect(screen.queryByText(noSuchPlayerWords)).toBeTruthy();

  rerender(page(AT_ONE.code));
  expect(screen.queryByText(noSuchPlayerWords)).toBeNull();
  expect(screen.queryByText(loadingWords)).toBeTruthy();
});

test("the patch banner stays up", async () => {
  const takesEffectAt = Date.parse("2026-11-21T15:00:00Z");
  convex.banner.mockImplementation(answeredAtFirstMinute({ versionId: "version-1" as Id<"siteScoring">, name: "26_27.1", takesEffectAt }));
  const live = renderHook(() => useLivePatches()).result.current;
  openApp(LEAGUES_PATH, manager).patches.useBanner.mockImplementation(live.useBanner);
  await userEvent.click(await screen.findByRole("button", { name: tagWords(takesEffectAt) }));
  await screen.findByText(bannerWords(takesEffectAt));

  minuteTurns(convex.banner);
  expect(screen.queryByText(bannerWords(takesEffectAt))).toBeTruthy();
});

test("the Feeds page stays up", async () => {
  convex.feeds.mockReturnValue({ feeds: [], corrections: [], moreCorrections: false, skippedLeagues: [] });
  convex.owed.mockImplementation(answeredAtFirstMinute({ behind: [], moreBehind: false }));
  const live = renderHook(() => useLiveAdmin()).result.current;
  openApp(ADMIN_FEEDS_PATH, admin).admin.useFeeds.mockImplementation(live.useFeeds);
  await screen.findByRole("region", { name: feedsTitle });

  minuteTurns(convex.owed);
  expect(screen.queryByRole("region", { name: feedsTitle })).toBeTruthy();
});

test("the ended invite's line stays on Your leagues", async () => {
  const ended = { leagueName: "The Lads", ended: "expired" as const, reason: null };
  convex.ended.mockImplementation(answeredAtFirstMinute(ended));
  const live = renderHook(() => useLiveJoining()).result.current;
  openApp(LEAGUES_PATH, newcomer).joining.useEndedInvite.mockImplementation(live.useEndedInvite);
  await screen.findByText(endedInviteWords(ended));

  minuteTurns(convex.ended);
  expect(screen.queryByText(endedInviteWords(ended))).toBeTruthy();
});
