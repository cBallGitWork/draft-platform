// Mail's live wiring, with Convex's hooks faked by name: the top bar's count from the server's
// unread count (Continue from it: frame/topBar/liveTopBar.test.tsx), the letters asked for only by
// the hook Mail calls (#211), and what opening and sending resolve with when the server refuses or
// can't be reached.

import { renderHook } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { ConvexError } from "convex/values";
import { beforeEach, expect, test, vi } from "vitest";
import { silenceConsoleError } from "../../support/console.setup";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useLiveMail } from "../../../src/mail/liveMail";
import { sendFailedWords } from "../../../src/mail/words";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";

const convex = vi.hoisted(() => ({
  signedIn: true,
  unread: 0 as number | undefined,
  letters: [] as unknown[],
  /** Each query asked for, by name, and "skip" when it was skipped. */
  queried: [] as string[],
  open: vi.fn(),
  write: vi.fn(),
  vote: vi.fn(),
}));
vi.mock("convex/react", async () => {
  /** A query's fake that notes it was asked for, and gives what `answer` reads unless skipped. */
  const noted = (name: string, answer: () => unknown) => (args: unknown) => {
    convex.queried.push(args === "skip" ? "skip" : name);
    return args === "skip" ? undefined : answer();
  };
  return {
    ...(await import("../../support/src/convexReact.harness")).fakeConvexReact({
      queries: {
        "mail/mail:letters": noted("mail/mail:letters", () => convex.letters),
        "mail/mail:unreadCount": noted("mail/mail:unreadCount", () => convex.unread),
      },
      mutations: { "mail/mail:open": convex.open, "mail/mail:writeToLeague": convex.write, "leagues/commissionerAsks:ask": vi.fn(), "leagues/commissionerAsks:vote": convex.vote },
    }),
    useConvexAuth: () => ({ isAuthenticated: convex.signedIn }),
  };
});

beforeEach(() => {
  convex.signedIn = true;
  convex.unread = 0;
  convex.letters = [];
  convex.queried = [];
});

const LETTERS_QUERY = getFunctionName(api.mail.mail.letters);
const UNREAD_QUERY = getFunctionName(api.mail.mail.unreadCount);
const live = () => renderHook(useLiveMail).result.current;
/** The letters as Mail reads them, through the seam's hook. */
const lettersOnMail = () => renderHook(live().mail.useLetters).result.current;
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

test("Mail's hook asks for the letters, and gives them back", () => {
  convex.letters = [{ subject: "Hi" }];
  expect(lettersOnMail()).toBe(convex.letters);
  expect(convex.queried).toContain(LETTERS_QUERY);
});

test("signed out, Mail isn't asked for", () => {
  convex.signedIn = false;
  expect(lettersOnMail()).toBeUndefined();
  expect(convex.queried).toEqual(["skip", "skip"]);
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
