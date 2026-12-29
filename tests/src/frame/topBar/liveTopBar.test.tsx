// The top bar's live wiring (#526), with Convex faked by name: the next job walks Mail's Needs you
// first (S12.21), a lineup the server says is due, then the newest letter waiting on him, then an
// unread letter, else nowhere; and the minute it is
// asked at held by its watch alone, so the shell doesn't re-render each minute.

import { act, render } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { LetterSummary } from "../../../../convex/mail/mail";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { DRAFT_PATH, MAIL_PATH, MY_TEAM_PATH, TRADES_PATH } from "../../../../src/frame/menu";
import { useLiveTopBar } from "../../../../src/frame/topBar/liveTopBar";
import type { TopBarState } from "../../../../src/frame/topBar/topBarState";
import { menuWords } from "../../../../src/shared/words";
import { unreadCount } from "../../../../src/mail/words";
import { answerOfferJob, makePickJob, setLineupJob } from "../../../../src/frame/words";
import { A_LEAGUE_ID } from "../../../support/src/convexReact.harness";

const convex = vi.hoisted(() => ({ isDue: vi.fn(), countMine: vi.fn(), latest: vi.fn(), clockOf: vi.fn(), flaggedStarters: vi.fn(), yourPickNow: vi.fn() }));
vi.mock("convex/react", async () =>
  (await import("../../../support/src/convexReact.harness")).fakeConvexReact({
    queries: {
      "lineup/lineupDue:isDue": convex.isDue,
      "waivers/waiverClaims:countMine": convex.countMine,
      "mail/mail:latest": convex.latest,
      "home/homeClock:clockOf": convex.clockOf,
      "home/leagueHome:flaggedStarters": convex.flaggedStarters,
      "draft/draftBoard:yourPickNow": convex.yourPickNow,
    },
  }),
);

beforeEach(() => {
  convex.isDue.mockReturnValue(null);
  convex.countMine.mockReturnValue(0);
  convex.latest.mockReturnValue(null);
  convex.clockOf.mockReturnValue({ gameweeks: [{ gameweek: 1, deadline: Date.now() + DAY_MS }], margins: { beforeMs: 0, afterMs: 0 }, matches: [] });
  convex.flaggedStarters.mockReturnValue([]);
  convex.yourPickNow.mockReturnValue(false);
});

/** A manager of a team whose lineup isn't due: its one deadline is days off. */
const notDue = () => ({ deadlines: [{ gameweek: 1, deadline: Date.now() + 3 * DAY_MS }], lastGameweek: 1, openedIn: null });
const doubt = (playerCode: number, name: string) => ({ playerCode, name, availability: "doubtful" as const, kickoff: null });

/** The times `isDue` sends for a lineup due now: the one gameweek's deadline an hour away, not
 *  opened in Tactics. */
const dueNow = () => ({ deadlines: [{ gameweek: 1, deadline: Date.now() + HOUR_MS }], lastGameweek: 1, openedIn: null });

const UNREAD = 3;
const TO_MAIL = { path: MAIL_PATH, job: unreadCount(UNREAD), place: menuWords.mail };
const TO_TACTICS = { path: MY_TEAM_PATH, job: setLineupJob, place: menuWords.tactics };

/** Mail's latest in the league, with these letters waiting on him, newest first. */
const needsYou = (...letters: Pick<LetterSummary, "letterId" | "subject" | "link">[]) => ({ letters: [], unread: 0, unreadLetters: [], needsYou: letters });
const OFFER_ID = "offer-1" as Id<"tradeOffers">;
const AN_OFFER = { letterId: "letter-1" as Id<"letters">, subject: "Ann offers you a trade", link: { offer: OFFER_ID } };
const A_REVIEW = { letterId: "letter-2" as Id<"letters">, subject: "A trade to review", link: { offer: "offer-2" as Id<"tradeOffers"> } };
const TO_OFFER = { path: TRADES_PATH, search: { offer: OFFER_ID }, job: answerOfferJob, place: menuWords.offers };

/** The hook in a shell of its own, rendering its watch as liveApp.tsx does: the latest top bar,
 *  and how many times the shell rendered. */
function liveShell(unreadMail: number, leagueId: Id<"leagues"> | null = A_LEAGUE_ID) {
  const seen = { topBar: null as TopBarState | null, renders: 0 };
  function Shell() {
    const { topBar, watch } = useLiveTopBar(unreadMail, leagueId);
    seen.topBar = topBar;
    seen.renders += 1;
    return <>{watch}</>;
  }
  render(<Shell />);
  return seen;
}
const live = (unreadMail: number, leagueId?: Id<"leagues"> | null) => liveShell(unreadMail, leagueId).topBar;

/** A shell whose league can be switched, and the Continue it last showed. */
function switchingShell(first: Id<"leagues">) {
  const seen = { next: null as TopBarState["next"] };
  function Shell({ leagueId }: { leagueId: Id<"leagues"> }) {
    const { topBar, watch } = useLiveTopBar(0, leagueId);
    seen.next = topBar.next;
    return <>{watch}</>;
  }
  const { rerender } = render(<Shell leagueId={first} />);
  return { seen, switchTo: (leagueId: Id<"leagues">) => rerender(<Shell leagueId={leagueId} />) };
}
const OTHER_LEAGUE_ID = "league-2" as Id<"leagues">;

test("unread letters are the top bar's count, and Continue goes to Mail", () => {
  expect(live(UNREAD)).toEqual({ unreadMail: UNREAD, next: TO_MAIL, pendingClaims: 0 });
});

test("with nothing unread, or the count still loading, there is no count and nothing to continue to", () => {
  // useLiveMail gives a count still loading as none.
  expect(live(0)).toEqual({ unreadMail: 0, next: null, pendingClaims: 0 });
  convex.isDue.mockReturnValue(undefined);
  expect(live(0)).toEqual({ unreadMail: 0, next: null, pendingClaims: 0 });
});

test("a lineup the server says is due, with nothing unread, is Continue's: his Tactics tab", () => {
  convex.isDue.mockReturnValue(dueNow());
  expect(live(0)).toEqual({ unreadMail: 0, next: TO_TACTICS, pendingClaims: 0 });
});

test("S12.21 a lineup that is due, being Needs you's, comes before an unread letter", () => {
  convex.isDue.mockReturnValue(dueNow());
  expect(live(UNREAD)?.next).toEqual(TO_TACTICS);
});

test("it asks lineup/lineupDue:isDue for the league the app is in, with no minute, and not at all with none", () => {
  live(0);
  expect(convex.isDue).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
  convex.isDue.mockClear();
  convex.isDue.mockReturnValue(dueNow());
  expect(live(0, null)).toEqual({ unreadMail: 0, next: null, pendingClaims: 0 });
  expect(convex.isDue).not.toHaveBeenCalled();
});

// The read it removes (#2005): a new minute asks the server nothing new, as isDue's arguments stay
// as they were, and the times it sent are judged again at the new minute.
test("a minute passing asks with the same arguments, and judges the times again, without re-rendering the shell", () => {
  vi.useFakeTimers();
  // Two minutes on from the start of this one: due at the next minute, not at the one after.
  const deadline = Date.now() - (Date.now() % MINUTE_MS) + 2 * MINUTE_MS;
  convex.isDue.mockReturnValue({ deadlines: [{ gameweek: 1, deadline }], lastGameweek: 1, openedIn: null });
  const shell = liveShell(0);
  expect(shell.topBar?.next).toEqual(TO_TACTICS);
  const rendersBefore = shell.renders;
  convex.isDue.mockClear();
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(convex.isDue.mock.calls).toEqual([[{ leagueId: A_LEAGUE_ID }]]);
  expect(shell.renders).toBe(rendersBefore);
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(shell.topBar?.next).toBeNull();
});

test("switching league, Continue doesn't carry the last league's lineup over before the new one answers", () => {
  convex.isDue.mockReturnValue(dueNow());
  const { seen, switchTo } = switchingShell(A_LEAGUE_ID);
  expect(seen.next).toEqual(TO_TACTICS);
  convex.isDue.mockReturnValue(undefined);
  switchTo(OTHER_LEAGUE_ID);
  expect(seen.next).toBeNull();
});

test("while new times load, Continue stays where the last answer sent it", () => {
  vi.useFakeTimers();
  convex.isDue.mockReturnValue(dueNow());
  const shell = liveShell(0);
  const rendersBefore = shell.renders;
  convex.isDue.mockReturnValueOnce(undefined);
  act(() => vi.advanceTimersByTime(MINUTE_MS));
  expect(shell.topBar).toEqual({ unreadMail: 0, next: TO_TACTICS, pendingClaims: 0 });
  expect(shell.renders).toBe(rendersBefore);
});

test("the manager's pending claims in the league the app is in are the Transactions tab's count (#1200), none while it loads", () => {
  convex.countMine.mockReturnValue(3);
  expect(live(0)?.pendingClaims).toBe(3);
  expect(convex.countMine).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
  convex.countMine.mockReturnValue(undefined);
  expect(live(0)?.pendingClaims).toBe(0);
});

test("S12.21 Continue walks Needs you, then unread letters: a lineup that is due, the newest letter waiting on him by its link, then Mail", () => {
  convex.latest.mockReturnValue(needsYou(AN_OFFER, A_REVIEW));
  convex.isDue.mockReturnValue(dueNow());
  expect(live(UNREAD)?.next).toEqual(TO_TACTICS);
  convex.isDue.mockReturnValue(null);
  expect(live(UNREAD)?.next).toEqual(TO_OFFER);
  expect(convex.latest).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
  // The offer answered, it leaves Needs you, and the trade to review is next.
  convex.latest.mockReturnValue(needsYou(A_REVIEW));
  expect(live(UNREAD)?.next).toEqual({ path: TRADES_PATH, search: { offer: A_REVIEW.link.offer }, job: answerOfferJob, place: menuWords.offers });
  convex.latest.mockReturnValue(needsYou());
  expect(live(UNREAD)?.next).toEqual(TO_MAIL);
  expect(live(0)?.next).toBeNull();
});

test("S12.21 a waiting letter with no link opens in Mail, and none waits while Mail's latest loads", () => {
  const letterId = "letter-3" as Id<"letters">;
  convex.latest.mockReturnValue(needsYou({ letterId, subject: "Saka is doubtful and starts", link: null }));
  expect(live(0)?.next).toEqual({ path: MAIL_PATH, search: { letter: letterId }, job: "Saka is doubtful and starts", place: menuWords.mail });
  convex.latest.mockReturnValue(undefined);
  expect(live(0)?.next).toBeNull();
});

test("S12.21 switching league, Continue doesn't carry the last league's waiting letter over before the new one answers", () => {
  convex.latest.mockReturnValue(needsYou(AN_OFFER));
  const { seen, switchTo } = switchingShell(A_LEAGUE_ID);
  expect(seen.next).toEqual(TO_OFFER);
  convex.latest.mockReturnValue(undefined);
  switchTo(OTHER_LEAGUE_ID);
  expect(seen.next).toBeNull();
});

test("S12.21 a doubtful starter in Needs you is Continue's days before the deadline: the first of them, to his Tactics tab, before an unread letter", () => {
  convex.isDue.mockReturnValue(notDue());
  convex.flaggedStarters.mockReturnValue([doubt(1, "Saka"), doubt(2, "Palmer")]);
  const toSaka = { path: MY_TEAM_PATH, job: "Saka doubtful", place: menuWords.tactics };
  expect(live(UNREAD)?.next).toEqual(toSaka);
  expect(convex.flaggedStarters).toHaveBeenLastCalledWith({ leagueId: A_LEAGUE_ID, gameweek: 1 });
  // An offer comes first: he may mean to start Saka, and that must not hide it.
  convex.latest.mockReturnValue(needsYou(AN_OFFER));
  expect(live(UNREAD)?.next).toEqual(TO_OFFER);
  convex.latest.mockReturnValue(needsYou());
  convex.flaggedStarters.mockReturnValue([]);
  expect(live(UNREAD)?.next).toEqual(TO_MAIL);
});

test("S12.21 his starters are never asked for where he runs no team, as the read would refuse him", () => {
  convex.clockOf.mockClear();
  convex.flaggedStarters.mockClear();
  live(UNREAD);
  expect(convex.clockOf).not.toHaveBeenCalled();
  expect(convex.flaggedStarters).not.toHaveBeenCalled();
});

test("S12.21 switching league, Continue doesn't carry the last league's doubtful starter over before the new one answers", () => {
  convex.isDue.mockReturnValue(notDue());
  convex.flaggedStarters.mockReturnValue([doubt(1, "Saka")]);
  const { seen, switchTo } = switchingShell(A_LEAGUE_ID);
  expect(seen.next?.job).toBe("Saka doubtful");
  convex.flaggedStarters.mockReturnValue(undefined);
  switchTo(OTHER_LEAGUE_ID);
  expect(seen.next).toBeNull();
});

const TO_DRAFT = { path: DRAFT_PATH, job: makePickJob, place: menuWords.draft };

test("S12.67 his pick on the clock is Continue's, to the draft room, ahead of a lineup due, an offer, a doubtful starter and an unread letter", () => {
  convex.yourPickNow.mockReturnValue(true);
  expect(live(UNREAD)?.next).toEqual(TO_DRAFT);
  expect(convex.yourPickNow).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID });
  convex.isDue.mockReturnValue(dueNow());
  expect(live(UNREAD)?.next).toEqual(TO_DRAFT);
  convex.isDue.mockReturnValue(notDue());
  convex.flaggedStarters.mockReturnValue([doubt(1, "Saka")]);
  convex.latest.mockReturnValue(needsYou(AN_OFFER));
  expect(live(UNREAD)?.next).toEqual(TO_DRAFT);
  convex.latest.mockReturnValue(needsYou());
  expect(live(UNREAD)?.next).toEqual(TO_DRAFT);
});

test("S12.67 once he has picked, Continue goes back to what it said before", () => {
  convex.latest.mockReturnValue(needsYou(AN_OFFER));
  convex.yourPickNow.mockReturnValue(true);
  const { seen, switchTo } = switchingShell(A_LEAGUE_ID);
  expect(seen.next).toEqual(TO_DRAFT);
  convex.yourPickNow.mockReturnValue(false);
  switchTo(A_LEAGUE_ID);
  expect(seen.next).toEqual(TO_OFFER);
});

test("S12.67 switching league, Continue doesn't carry the last league's pick over before the new one answers", () => {
  convex.yourPickNow.mockReturnValue(true);
  const { seen, switchTo } = switchingShell(A_LEAGUE_ID);
  expect(seen.next).toEqual(TO_DRAFT);
  convex.yourPickNow.mockReturnValue(undefined);
  switchTo(OTHER_LEAGUE_ID);
  expect(seen.next).toBeNull();
});
