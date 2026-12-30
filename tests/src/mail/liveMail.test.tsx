// Mail's live wiring, with Convex's hooks faked by name: the top bar's count from the server's
// unread count (Continue from it: frame/topBar/liveTopBar.test.tsx), the letters asked for only by
// the hook Mail calls (#211), and what opening and sending resolve with when the server refuses or
// can't be reached.

import { act, renderHook } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { ConvexError } from "convex/values";
import { beforeEach, expect, test, vi } from "vitest";
import { silenceConsoleError } from "../../support/console.setup";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useLiveMail } from "../../../src/mail/liveMail";
import { LETTERS_SHOWN } from "../../../convex/mail/mailLimits";
import { sendFailedWords } from "../../../src/mail/words";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";

const convex = vi.hoisted(() => ({
  signedIn: true,
  unread: 0 as number | undefined,
  /** The letters' pages, by the letter each is read under, the newest page under "newest". */
  pages: {} as Record<string, unknown[] | Error>,
  /** Home's read of the league's mail, of which Mail reads only the letters waiting on them. */
  latest: undefined as { needsYou: unknown[] } | undefined,
  /** Each query asked for, by name, and "skip" when it was skipped. */
  queried: [] as string[],
  open: vi.fn(),
  write: vi.fn(),
  vote: vi.fn(),
}));
vi.mock("convex/react", async () => {
  /** A query's fake that notes it was asked for, and gives what `answer` reads unless skipped. */
  const noted = (name: string, answer: (args: { before?: string }) => unknown) => (args: "skip" | { before?: string }) => {
    convex.queried.push(args === "skip" ? "skip" : name);
    return args === "skip" ? undefined : answer(args);
  };
  return {
    ...(await import("../../support/src/convexReact.harness")).fakeConvexReact({
      queries: {
        "mail/mail:letters": noted("mail/mail:letters", ({ before }) => convex.pages[before ?? "newest"]),
        "mail/mail:unreadCount": noted("mail/mail:unreadCount", () => convex.unread),
        "mail/mail:latest": noted("mail/mail:latest", () => convex.latest),
      },
      mutations: { "mail/mail:open": convex.open, "mail/mail:writeToLeague": convex.write, "leagues/commissionerAsks:ask": vi.fn(), "leagues/commissionerAsks:vote": convex.vote },
    }),
    useConvexAuth: () => ({ isAuthenticated: convex.signedIn }),
  };
});

beforeEach(() => {
  convex.signedIn = true;
  convex.unread = 0;
  convex.pages = {};
  convex.latest = undefined;
  convex.queried = [];
});

const LETTERS_QUERY = getFunctionName(api.mail.mail.letters);
const UNREAD_QUERY = getFunctionName(api.mail.mail.unreadCount);
const live = () => renderHook(useLiveMail).result.current;
/** Mail's letters in the league, read through the seam's hook, which a test can render again. */
const mailHook = () => {
  const { mail } = live();
  return renderHook(() => mail.useLetters(A_LEAGUE_ID));
};
const lettersOnMail = () => mailHook().result.current;
/** Letters by id, as the server sends them. */
const lettersNamed = (...ids: string[]) => ids.map((letterId) => ({ letterId }));
/** A whole page of letters, numbered from `first`. */
const fullPage = (first: number) => lettersNamed(...Array.from({ length: LETTERS_SHOWN }, (_, at) => `letter-${first + at}`));
const letter = { leagueId: A_LEAGUE_ID, subject: "Hi", body: "Hello" };

test("the unread count is the server's, and none while it loads", () => {
  convex.unread = 3;
  expect(live().unreadMail).toBe(3);
  convex.unread = undefined;
  expect(live().unreadMail).toBe(0);
});

test("the shell asks only for the unread count, never the letters", () => {
  live();
  expect(convex.queried).toEqual([UNREAD_QUERY]);
});

test("Mail's hook asks for the letters, and gives them back, with no Older under a page that isn't full", () => {
  convex.pages.newest = lettersNamed("letter-1");
  expect(lettersOnMail()).toEqual({ letters: convex.pages.newest, older: null, waiting: [] });
  expect(convex.queried).toContain(LETTERS_QUERY);
});

test("S16.25: Mail's hook gives back every letter the server says still waits on them, however old, as Home reads them", () => {
  convex.pages.newest = lettersNamed("letter-1");
  convex.latest = { needsYou: lettersNamed("letter-1", "old-offer") };
  expect(lettersOnMail()!.waiting).toEqual(lettersNamed("letter-1", "old-offer"));
  expect(convex.queried).toContain(getFunctionName(api.mail.mail.latest));
});

test("signed out, Mail isn't asked for", () => {
  convex.signedIn = false;
  expect(lettersOnMail()).toBeUndefined();
  expect(convex.queried).toEqual(["skip", "skip"]);
});

test("S16.1: Older reads the page under the last letter shown and lists it under them", () => {
  convex.pages.newest = fullPage(0);
  convex.pages[`letter-${LETTERS_SHOWN - 1}`] = lettersNamed("oldest");
  const { result } = mailHook();

  act(() => result.current!.older!());
  expect(result.current!.letters).toEqual([...fullPage(0), ...lettersNamed("oldest")]);
  expect(result.current!.older).toBeNull();
});

test("S16.1: a new letter pushing the newest page down reads the page under its new last letter, so none shows twice or goes missing", () => {
  convex.pages.newest = fullPage(1);
  convex.pages[`letter-${LETTERS_SHOWN}`] = lettersNamed("oldest");
  const { result, rerender } = mailHook();
  act(() => result.current!.older!());

  convex.pages.newest = fullPage(0);
  convex.pages[`letter-${LETTERS_SHOWN - 1}`] = lettersNamed(`letter-${LETTERS_SHOWN}`, "oldest");
  rerender();
  expect(result.current!.letters).toEqual([...fullPage(0), ...lettersNamed(`letter-${LETTERS_SHOWN}`, "oldest")]);
});

test("S12.33 S16.1: a letter the newest page carries past its own is listed last, Older reads under the page's own last, and once Older reaches it it shows once, in its place", () => {
  convex.pages.newest = [...fullPage(0), ...lettersNamed("colours")];
  convex.pages[`letter-${LETTERS_SHOWN - 1}`] = lettersNamed("older", "colours", "oldest");
  const { result } = mailHook();
  expect(result.current!.letters).toEqual([...fullPage(0), ...lettersNamed("colours")]);

  act(() => result.current!.older!());
  expect(result.current!.letters).toEqual([...fullPage(0), ...lettersNamed("older", "colours", "oldest")]);
});

test("S16.1: the newest page failing fails Mail, so its error screen offers Retry", () => {
  convex.pages.newest = new Error("offline");
  silenceConsoleError();
  expect(() => lettersOnMail()).toThrow("offline");
});

test("a letter the server sends resolves with no problem", async () => {
  convex.write.mockResolvedValue(null);
  expect(await live().mail.writeToLeague(letter)).toBeNull();
  expect(convex.write).toHaveBeenCalledWith(letter);
});

test("a letter the server refuses resolves with the server's own words", async () => {
  convex.write.mockRejectedValue(new ConvexError("Give the letter a subject."));
  expect(await live().mail.writeToLeague(letter)).toBe("Give the letter a subject.");
});

test("any other failure to send is logged and said plainly", async () => {
  const failure = new Error("offline");
  convex.write.mockRejectedValue(failure);
  const logged = silenceConsoleError();

  expect(await live().mail.writeToLeague(letter)).toBe(sendFailedWords);
  expect(logged).toHaveBeenCalledWith("Sending a letter to the league failed:", failure);
});

test("S01.8 a vote on an ask to be commissioner goes to the server, and a refusal comes back in its own words", async () => {
  convex.vote.mockResolvedValue(null);
  expect(await live().mail.voteOnAsk(A_LEAGUE_ID, "for")).toBeNull();
  expect(convex.vote).toHaveBeenCalledWith({ leagueId: A_LEAGUE_ID, choice: "for" });
  convex.vote.mockRejectedValue(new ConvexError("There's no commissioner vote on."));
  expect(await live().mail.voteOnAsk(A_LEAGUE_ID, "against")).toBe("There's no commissioner vote on.");
});

test("a letter that can't be marked read is logged, and opening it doesn't reject", async () => {
  const failure = new Error("offline");
  convex.open.mockRejectedValue(failure);
  const logged = silenceConsoleError();

  await live().mail.open("letter-1" as Id<"letters">);
  expect(convex.open).toHaveBeenCalledWith({ letterId: "letter-1" });
  expect(logged).toHaveBeenCalledWith("Marking a letter read failed:", failure);
});
