// The dashboard's Dubious goals tab (spec/24 S24.19 to S24.29; #2814): the goals waiting, the open
// one's commentary, pick and reading list, and settling it, with the keyboard kept in place.

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ASSIST_REASON } from "../../../convex/football/sportmonks/sportmonksAssistRule";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { dubiousGoalRefusals } from "../../../convex/stats/dubiousGoalWords";
import { ADMIN_DUBIOUS_GOALS_PATH } from "../../../src/admin/paths";
import { DubiousGoalsTab } from "../../../src/admin/dubiousGoalsTab/DubiousGoalsTab";
import type { DubiousGoal } from "../../../src/admin/dubiousGoalsTab/seam";
import {
  anyHighlightsWords,
  countsUntilWords,
  goalTitle,
  goneWords,
  locksLong,
  locksShort,
  matchLong,
  matchShort,
  noAssistWords,
  noCommentaryWords,
  noneWaitingWords,
  openGoalLabel,
  readingListOf,
  reasonWords,
  refusedWords,
  rulesPickNote,
  settledWords,
  settleWords,
  waitingTitle,
  wentOffNote,
  whoMadeItLabel,
} from "../../../src/admin/dubiousGoalsTab/words";
import { PREMIER_LEAGUE_TITLE } from "../../../src/premierLeague/words";
import { adminTabsLabel, dubiousGoalsTabWords, feedsTabWords, loadingWords, matchesTabWords, moreAsksWords, scoringTabWords } from "../../../src/admin/words";
import { fakeAdmin } from "../../support/src/admin.harness";
import { serverStore } from "../../support/src/serverStore";
import { admin, openApp } from "../../support/src/shell.harness";
import { shownNotInName } from "../../support/src/labelInName";

const NOW = Date.parse("2026-12-26T16:40:00Z");
const BALEBA = { playerId: 17, name: "Carlos Baleba", number: 17, onPitch: true };
const MINTEH = { playerId: 11, name: "Yankuba Minteh", number: 11, onPitch: true };
const GROSS = { playerId: 13, name: "Pascal Groß", number: 13, onPitch: false };
const MITOMA: DubiousGoal = {
  fixtureCode: 1,
  eventId: 1,
  competition: PREMIER_LEAGUE_TITLE,
  competitionId: PREMIER_LEAGUE,
  home: { code: 36, name: "Brighton", shortName: "BHA", goals: 2 },
  away: { code: 54, name: "Fulham", shortName: "FUL", goals: 1 },
  minute: 34,
  extraMinute: null,
  scorer: { playerId: 22, name: "Kaoru Mitoma", number: 22 },
  ownGoal: false,
  club: "Brighton",
  pick: { assister: BALEBA, reason: "last touch before the goal" },
  men: [MINTEH, BALEBA, GROSS],
  said: [
    { minute: 33, extraMinute: null, text: "Corner, Brighton.", isGoal: false },
    { minute: 34, extraMinute: null, text: "Goal! Brighton 1, Fulham 0.", isGoal: true },
  ],
  fullTimeAt: NOW - HOUR_MS,
  closesAt: NOW + 2 * HOUR_MS,
};
const WISSA: DubiousGoal = { ...MITOMA, eventId: 2, minute: 61, scorer: { playerId: 9, name: "Yoane Wissa", number: 9 }, pick: { assister: null, reason: ASSIST_REASON.takerWonIt } };
const GORDON: DubiousGoal = { ...MITOMA, eventId: 3, minute: 70, scorer: { playerId: 10, name: "Anthony Gordon", number: 10 } };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

/** The tab over a list the test can change under it, as Convex's live query does. */
function openGoals(...goals: DubiousGoal[]) {
  const store = serverStore<readonly DubiousGoal[]>(goals);
  const seam = fakeAdmin({ useDubiousGoals: () => store.use((held) => held) });
  render(<DubiousGoalsTab seam={seam} />);
  return { seam, store, settle: seam.dubiousGoals.settle };
}
const goalPanel = (goal: DubiousGoal) => screen.getByRole("region", { name: goalTitle(goal) });
const row = (goal: DubiousGoal) => screen.getByRole("button", { name: openGoalLabel(goal) });
const choice = (name: RegExp | string) => screen.getByRole<HTMLInputElement>("radio", { name });
const settleButton = () => screen.getByRole("button", { name: settleWords });

describe("the Dubious goals tab", () => {
  it("S24.19 sits between Matches and Scoring or Feeds, with how many wait", async () => {
    openApp(ADMIN_DUBIOUS_GOALS_PATH, admin, { admin: { useDubiousGoals: () => [MITOMA, WISSA] } });
    const nav = await screen.findByRole("navigation", { name: adminTabsLabel });
    const names = within(nav).getAllByRole("link").map((link) => link.textContent ?? "");
    const at = (words: string) => names.findIndex((name) => name.startsWith(words));
    expect(names[at(dubiousGoalsTabWords)]).toContain("2");
    expect(at(dubiousGoalsTabWords)).toBe(at(matchesTabWords) + 1);
    expect(at(dubiousGoalsTabWords)).toBeLessThan(at(scoringTabWords));
    expect(at(dubiousGoalsTabWords)).toBeLessThan(at(feedsTabWords));
    expect(await screen.findByRole("region", { name: goalTitle(MITOMA) })).toBeTruthy();
  });

  it("S24.19 lists each goal with its match, the rules' pick and its lock, and opens the first", () => {
    openGoals(MITOMA, WISSA);
    const [, first, second] = within(screen.getByRole("table", { name: waitingTitle })).getAllByRole("row");
    for (const words of ["22", "Kaoru Mitoma", "34'", "Brighton", "BHA 2–1 FUL", "Carlos Baleba", "6.40pm"]) expect(first!.textContent).toContain(words);
    expect(second!.textContent).toContain(noAssistWords);
    expect(screen.getByText(countsUntilWords)).toBeTruthy();
    expect(row(MITOMA).getAttribute("aria-pressed")).toBe("true");
    expect(shownNotInName(row(MITOMA))).toBeNull();
    expect(goalPanel(MITOMA).textContent).toContain(matchLong(MITOMA));
  });

  it("S24.19 says so while none wait, and while they load", () => {
    openGoals();
    expect(screen.getByText(noneWaitingWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: settleWords })).toBeNull();
    render(<DubiousGoalsTab seam={fakeAdmin({ useDubiousGoals: () => undefined })} />);
    expect(screen.getByText(loadingWords)).toBeTruthy();
  });

  it("S24.19 says there are more than the list holds", () => {
    render(<DubiousGoalsTab seam={fakeAdmin({ useDubiousGoals: () => [MITOMA], moreDubiousGoals: true })} />);
    expect(screen.getByText(moreAsksWords)).toBeTruthy();
  });

  it("S24.19 shows the commentary with the goal's line lit, and why the rules picked him", () => {
    openGoals(MITOMA);
    const lines = within(goalPanel(MITOMA)).getAllByRole("listitem");
    expect(lines[0]!.textContent).toBe("33'Corner, Brighton.");
    expect(lines[0]!.className).not.toContain("bg-row-lit");
    expect(lines[1]!.className).toContain("bg-row-lit");
    expect(screen.getByText(reasonWords(MITOMA)).textContent).toBe("Last touch before the goal.");
  });

  it("S24.19 says when there's no commentary, and names what the feed hasn't", () => {
    const bare: DubiousGoal = { ...MITOMA, scorer: null, club: null, men: [], pick: { assister: null, reason: ASSIST_REASON.none }, said: [] };
    openGoals(bare);
    expect(goalPanel(bare)).toBeTruthy();
    expect(screen.getByText(noCommentaryWords)).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(1);
  });

  it("S24.19 names an own goal's club as the side it counts for", () => {
    expect(goalTitle({ ...MITOMA, ownGoal: true, club: "Fulham" })).toBe("22 Kaoru Mitoma 34' (og), for Fulham");
  });

  it("S24.29 lists where to check in order, ending in a YouTube search for the match's highlights", () => {
    openGoals(MITOMA);
    const link = screen.getByRole("link");
    const url = new URL(link.getAttribute("href")!);
    expect(url.host).toBe("www.youtube.com");
    expect(url.searchParams.get("search_query")).toBe("Brighton v Fulham highlights Sky Sports Football"); // one-home-ok: what the search asks for is the check
    expect(link.getAttribute("target")).toBe("_blank");
    const sources = within(link.closest("ol")!).getAllByRole("listitem").map((item) => item.textContent);
    expect(sources).toHaveLength(5);
    expect(sources[2]).toBe("3Brighton's match report");
    expect(sources[4]).toContain("25 minutes after full-time");
  });

  it("S24.19 has a reading list for each competition we take, and a plain search for any other", () => {
    for (const competition of [PREMIER_LEAGUE, 501, 82, 564, 384]) expect(readingListOf(competition)?.videos.length).toBeGreaterThan(0);
    openGoals({ ...MITOMA, competitionId: 999 });
    expect(screen.getByRole("link").textContent).toContain(anyHighlightsWords);
  });
});

describe("settling a goal", () => {
  it("S24.21 offers the rules' pick first and chosen, No assist last, and says who had gone off", () => {
    openGoals(MITOMA);
    const group = screen.getByRole("radiogroup", { name: whoMadeItLabel(MITOMA) });
    const names = within(group).getAllByRole("radio").map((each) => each.closest("label")!.textContent);
    expect(names).toEqual([`17Carlos Baleba${rulesPickNote}`, "11Yankuba Minteh", `13Pascal Groß${wentOffNote}`, noAssistWords]);
    expect(choice(/Carlos Baleba/).checked).toBe(true);
  });

  it("S24.21 marks No assist where that is the rules' pick", () => {
    openGoals(WISSA);
    expect(choice(new RegExp(noAssistWords)).checked).toBe(true);
    expect(choice(new RegExp(noAssistWords)).closest("label")!.textContent).toContain(rulesPickNote);
  });

  it.each([
    ["the rules' pick", null, BALEBA.playerId],
    ["another man", /Minteh/, MINTEH.playerId],
    ["no assist", new RegExp(noAssistWords), null],
  ])("S24.21 settles it for %s", async (_, pick, assisterId) => {
    const { settle } = openGoals(MITOMA);
    if (pick !== null) await userEvent.click(choice(pick));
    await userEvent.click(settleButton());
    expect(settle).toHaveBeenCalledExactlyOnceWith({ fixtureCode: 1, eventId: 1, assisterId });
  });

  it("S24.21 opens the next goal once one is settled, says what was settled, and puts the keyboard on it", async () => {
    const { settle, store } = openGoals(MITOMA, WISSA, GORDON);
    // Convex shows the list without it before the change resolves.
    settle.mockImplementation(async () => {
      store.set([MITOMA, GORDON]);
      return null;
    });
    await userEvent.click(row(WISSA));
    await userEvent.click(choice(/Minteh/));
    settleButton().focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByText(settledWords(WISSA, MINTEH.name))).toBeTruthy();
    expect(goalPanel(GORDON).contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.textContent).toBe(goalTitle(GORDON));
    expect(choice(/Carlos Baleba/).checked).toBe(true);
    expect(screen.queryByText(goneWords(WISSA))).toBeNull();
  });

  it("S24.21 puts the keyboard on None waiting after the last", async () => {
    const { settle, store } = openGoals(MITOMA);
    settle.mockImplementation(async () => {
      store.set([]);
      return null;
    });
    await userEvent.click(settleButton());
    expect(await screen.findByText(settledWords(MITOMA, BALEBA.name))).toBeTruthy();
    expect(document.activeElement?.textContent).toBe(noneWaitingWords);
  });

  it("S24.21 keeps the keyboard on Settle it while it settles, and takes one press", async () => {
    const { settle } = openGoals(MITOMA);
    let answer!: (refused: string | null) => void;
    settle.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await userEvent.click(settleButton());
    await userEvent.click(settleButton());
    expect(settle).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(settleButton());
    expect(settleButton().getAttribute("aria-disabled")).toBe("true");
    await act(async () => answer(null));
    expect(settleButton().getAttribute("aria-disabled")).toBe("false");
  });

  it("S24.21 says why the server refused, by the button, until he opens another", async () => {
    const { settle } = openGoals(MITOMA, WISSA);
    settle.mockResolvedValue(dubiousGoalRefusals.notHis);
    await userEvent.click(settleButton());
    expect(within(goalPanel(MITOMA)).getByRole("alert").textContent).toBe(dubiousGoalRefusals.notHis);
    await userEvent.click(row(WISSA));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("S24.20 names the goal when it locked while he settled it, and has left the list", async () => {
    const { settle, store } = openGoals(MITOMA, WISSA);
    settle.mockImplementation(async () => {
      store.set([WISSA]);
      return dubiousGoalRefusals.closed;
    });
    await userEvent.click(settleButton());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(refusedWords(MITOMA, dubiousGoalRefusals.closed)));
    expect(within(goalPanel(WISSA)).queryByRole("alert")).toBeNull();
  });

  it("S24.20 says when the open goal goes without him", () => {
    const { store } = openGoals(MITOMA, WISSA);
    store.set([WISSA]);
    expect(screen.getByText(goneWords(MITOMA))).toBeTruthy();
    expect(goalPanel(WISSA)).toBeTruthy();
  });

  it("S24.19 brings a goal picked from the list into sight, the open one too, and never moves the page by itself", async () => {
    const into = vi.spyOn(Element.prototype, "scrollIntoView");
    openGoals(MITOMA, WISSA);
    expect(into).not.toHaveBeenCalled();
    for (const goal of [WISSA, WISSA]) {
      into.mockClear();
      await userEvent.click(row(goal));
      expect(into.mock.contexts).toEqual([goalPanel(goal)]);
    }
    into.mockRestore();
  });

  it("S24.21 keeps the open goal, and his pick, as others come and go above it", async () => {
    const { store } = openGoals(MITOMA, WISSA);
    await userEvent.click(row(WISSA));
    await userEvent.click(choice(/Minteh/));
    store.set([GORDON, MITOMA, { ...WISSA }]);
    expect(goalPanel(WISSA)).toBeTruthy();
    expect(choice(/Minteh/).checked).toBe(true);
    store.set([{ ...WISSA }]);
    expect(choice(/Minteh/).checked).toBe(true);
  });
});

describe("the lock", () => {
  it("S24.20 says a goal still being played has no lock time yet, and still settles", async () => {
    const live = { ...MITOMA, fullTimeAt: null, closesAt: null };
    const { settle } = openGoals(live);
    expect(screen.getByText(locksShort(null, NOW))).toBeTruthy();
    expect(screen.getByText(locksLong(null, NOW))).toBeTruthy();
    await userEvent.click(settleButton());
    expect(settle).toHaveBeenCalledOnce();
  });

  it("S24.20 stops him settling once the time runs out with the panel open", async () => {
    vi.useFakeTimers({ now: NOW });
    const { settle } = openGoals({ ...MITOMA, closesAt: NOW + MINUTE_MS });
    expect(settleButton().getAttribute("aria-disabled")).toBe("false");
    act(() => vi.advanceTimersByTime(MINUTE_MS));
    expect(screen.getByText(locksLong(NOW, NOW))).toBeTruthy();
    expect(settleButton().getAttribute("aria-disabled")).toBe("true");
    act(() => settleButton().click());
    expect(settle).not.toHaveBeenCalled();
  });

  it("S24.20 gives the day of a lock more than a day off", () => {
    expect(locksShort(NOW + HOUR_MS, NOW)).toBe("5.40pm");
    expect(locksShort(NOW + 2 * DAY_MS, NOW)).toContain("Mon");
    expect(matchShort({ ...MITOMA, home: { ...MITOMA.home, goals: null } })).toBe("BHA v FUL");
  });
});
