// Mail's letters with Convex's real hooks and provider, only the client faked, so a read that never
// settles (React's "too many re-renders", which closed the Mail page) would show. liveMail.test.tsx
// fakes the hooks themselves, which can't loop.

import { act, renderHook } from "@testing-library/react";
import { ConvexProviderWithAuth, type ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import type { ReactNode } from "react";
import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { LETTERS_SHOWN } from "../../../convex/mail/mailLimits";
import { useLiveMail } from "../../../src/mail/liveMail";
import { silenceConsoleError } from "../../support/console.setup";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";

const LETTERS_QUERY = getFunctionName(api.mail.mail.letters);
const ANOTHER_LEAGUE_ID = "league-2" as Id<"leagues">;

type LettersArgs = { leagueId?: string; before?: string };
type Letters = { letterId: string }[];
/** A page as the server answers it: its letters, or the error its read failed with. */
type Page = Letters | Error;

/** Letters by id, as the server sends them. */
const lettersNamed = (...ids: string[]): Letters => ids.map((letterId) => ({ letterId }));
/** A whole page of letters, numbered from `first`. */
const fullPage = (first: number) => lettersNamed(...Array.from({ length: LETTERS_SHOWN }, (_, at) => `letter-${first + at}`));

/** A Convex client whose letters are `pages`, by the letter each is read under, the newest page
 *  under "newest". `send` changes them as the server would, `watched` is the args of each
 *  letters query being watched now, and `log` each page watched and let go, in turn. */
function fakeClient(pages: Record<string, Page>) {
  const watched = new Map<() => void, LettersArgs>();
  const log: string[] = [];
  const client = {
    setAuth: (_fetchToken: unknown, onChange: (isAuthenticated: boolean) => void) => onChange(true),
    clearAuth: () => {},
    watchQuery: (query: FunctionReference<"query">, args: LettersArgs) => {
      const isLetters = getFunctionName(query) === LETTERS_QUERY;
      return {
        localQueryResult: () => {
          const page = isLetters ? pages[args.before ?? "newest"] : undefined;
          if (page instanceof Error) throw page;
          return page;
        },
        journal: () => undefined,
        onUpdate: (changed: () => void) => {
          const listener = () => changed();
          if (isLetters) watched.set(listener, args);
          if (isLetters) log.push(`watch ${args.before ?? "newest"}`);
          return () => {
            if (watched.delete(listener)) log.push(`let go ${args.before ?? "newest"}`);
          };
        },
      };
    },
    mutation: () => Promise.resolve(null),
  };
  return {
    client: client as unknown as ConvexReactClient,
    watched: () => [...watched.values()],
    log,
    send: (changes: Record<string, Page>) =>
      act(() => {
        Object.assign(pages, changes);
        for (const changed of [...watched.keys()]) changed();
      }),
  };
}

/** Mail's letters read through the seam under the real provider, signed in or out. */
function mailOf(pages: Record<string, Page>, { signedIn = true, leagueId = A_LEAGUE_ID as Id<"leagues"> | null } = {}) {
  const { client, ...server } = fakeClient(pages);
  const auth = { isLoading: false, isAuthenticated: signedIn, fetchAccessToken: () => Promise.resolve(null) };
  const useAuth = () => auth;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConvexProviderWithAuth client={client} useAuth={useAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
  const hook = renderHook((league: Id<"leagues"> | null) => useLiveMail(league).mail.useLetters(league), { wrapper, initialProps: leagueId });
  return { ...hook, ...server };
}

test.each([
  ["a league", A_LEAGUE_ID, { leagueId: A_LEAGUE_ID }],
  ["no league", null, {}],
])("signed in with %s, Mail's letters settle on the newest page", (_, leagueId, args) => {
  const newest = lettersNamed("letter-1");
  const { result, watched } = mailOf({ newest }, { leagueId });
  expect(result.current).toEqual({ letters: newest, older: null, waiting: [] });
  expect(watched()).toEqual([args]);
});

test.each([
  ["a league", A_LEAGUE_ID],
  ["no league", null],
])("signed out with %s, Mail settles asking for no letters", (_, leagueId) => {
  const { result, watched } = mailOf({ newest: lettersNamed("letter-1") }, { signedIn: false, leagueId });
  expect(result.current).toBeUndefined();
  expect(watched()).toEqual([]);
});

test("Mail settles while its letters load, and shows them once they are in", () => {
  const { result, send } = mailOf({});
  expect(result.current).toBeUndefined();
  send({ newest: lettersNamed("letter-1") });
  expect(result.current!.letters).toEqual(lettersNamed("letter-1"));
});

test.each([
  ["a league", A_LEAGUE_ID, { leagueId: A_LEAGUE_ID }],
  ["no league", null, {}],
])("S16.1: with %s, Older settles on both pages, and again when a new letter pushes them down", (_, leagueId, args) => {
  const { result, watched, send } = mailOf({ newest: fullPage(1), [`letter-${LETTERS_SHOWN}`]: lettersNamed("oldest") }, { leagueId });

  act(() => result.current!.older!());
  expect(result.current).toEqual({ letters: [...fullPage(1), ...lettersNamed("oldest")], older: null, waiting: [] });
  expect(watched()).toEqual([args, { ...args, before: `letter-${LETTERS_SHOWN}` }]);

  const pushedDown = lettersNamed(`letter-${LETTERS_SHOWN}`, "oldest");
  send({ newest: fullPage(0), [`letter-${LETTERS_SHOWN - 1}`]: pushedDown });
  expect(result.current).toEqual({ letters: [...fullPage(0), ...pushedDown], older: null, waiting: [] });
  expect(watched()).toEqual([args, { ...args, before: `letter-${LETTERS_SHOWN - 1}` }]);
});

test("another league picked after Older settles on that league's newest page alone", () => {
  const { result, rerender, watched } = mailOf({ newest: fullPage(0), [`letter-${LETTERS_SHOWN - 1}`]: lettersNamed("oldest") });
  act(() => result.current!.older!());

  rerender(ANOTHER_LEAGUE_ID);
  expect(result.current!.letters).toEqual(fullPage(0));
  expect(watched()).toEqual([{ leagueId: ANOTHER_LEAGUE_ID }]);
});

test("S16.1: an older page that fails keeps the letters above it, and Try again lets its read go and asks for it afresh", () => {
  const under = `letter-${LETTERS_SHOWN - 1}`;
  const pages: Record<string, Page> = { newest: fullPage(0), [under]: new Error("offline") };
  const { result, log } = mailOf(pages);
  const logged = silenceConsoleError();
  act(() => result.current!.older!());
  expect(result.current!.letters).toEqual(fullPage(0));
  expect(result.current!.older).toBeNull();
  expect(logged).toHaveBeenCalledWith("Reading older letters failed:", expect.any(Error));

  // The server would answer the page again only to a read asked afresh.
  pages[under] = lettersNamed("oldest");
  log.length = 0;
  act(() => result.current!.tryAgain!());
  expect(log).toEqual([`let go ${under}`, `watch ${under}`]);
  expect(result.current).toEqual({ letters: [...fullPage(0), ...lettersNamed("oldest")], older: null, waiting: [] });
});
