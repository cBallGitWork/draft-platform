import { useConvexAuth, useMutation, useQueries, useQuery } from "convex/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { LetterSummary } from "../../convex/mail/mail";
import { LETTERS_SHOWN } from "../../convex/mail/mailLimits";
import { refusalOf } from "../shared/refusal";
import type { MailSeam } from "./seam";
import { changeFailedWords } from "../shared/words";
import { sendFailedWords } from "./words";

/** No page opened by Older: one array for good, so the queries built from it stay the same object. */
const NONE_OPENED: Id<"letters">[] = [];
/** Nothing waiting yet, or no league to wait in. */
const NONE_WAITING: LetterSummary[] = [];

/** Mail's letters a page at a time: the newest page, and under it each page Older opened, each read
 *  under the last letter of the page above as that page stands now, so a new letter pushing the
 *  pages down leaves none out and none twice. A page holds LETTERS_SHOWN; past them the newest may
 *  carry a letter from further down, which no page is read under. A page whose letter to read
 *  under has moved waits, unshown, until it is read under the new one. The newest page failing fails Mail; an older one
 *  failing keeps the letters above it and offers `tryAgain`, which drops that page and, once its
 *  query is let go, asks for it afresh (Convex keeps a failed read's error while it is watched). */
const useLetters: MailSeam["useLetters"] = (leagueId) => {
  const { isAuthenticated } = useConvexAuth();
  const [opened, open] = useState<{ leagueId: Id<"leagues"> | null; under: Id<"letters">[]; again?: Id<"letters"> }>({ leagueId, under: NONE_OPENED });
  const under = opened.leagueId === leagueId ? opened.under : NONE_OPENED;
  // Runs after useQueries has let the failed page go, so asking for it again is a fresh read.
  useEffect(() => {
    if (opened.again !== undefined) open({ leagueId: opened.leagueId, under: [...opened.under, opened.again] });
  }, [opened]);
  // Kept between renders: useQueries sets state while rendering whenever it is given a new object,
  // so one built on every render never settles and React stops the page.
  const queries = useMemo(() => {
    const argsOf = (before: Id<"letters"> | undefined) => {
      const args: Record<string, string> = {};
      if (leagueId !== null) args.leagueId = leagueId;
      if (before !== undefined) args.before = before;
      return args;
    };
    const asked = isAuthenticated ? [undefined, ...under].map((before) => ({ query: api.mail.mail.letters, args: argsOf(before) })) : [];
    return Object.fromEntries(asked.entries());
  }, [isAuthenticated, leagueId, under]);
  const pages = useQueries(queries) as Record<number, LetterSummary[] | Error | undefined>;
  // Home's own read, which the top bar holds open too, so Needs you misses no letter past the pages (S16.25).
  const waiting = useQuery(api.mail.mail.latest, isAuthenticated && leagueId !== null ? { leagueId } : "skip")?.needsYou ?? NONE_WAITING;

  const letters: LetterSummary[] = [];
  let ready = true;
  let failed: number | undefined;
  for (const [page, before] of [undefined, ...under].entries()) {
    const read = pages[page];
    if (read instanceof Error && page === 0) throw read;
    if (read instanceof Error) failed = page;
    if (!Array.isArray(read) || before !== letters.at(-1)?.letterId) {
      ready = false;
      break;
    }
    letters.push(...read.slice(0, LETTERS_SHOWN));
  }
  const lastOf = (page: number) => {
    const read = pages[page];
    return Array.isArray(read) ? read.slice(0, LETTERS_SHOWN).at(-1)?.letterId : undefined;
  };
  // A page whose letter above has moved is asked again under the one there now (React's state
  // set while rendering, which renders again before the screen draws).
  const moved = under.map((before, page) => lastOf(page) ?? before);
  if (moved.some((before, page) => before !== under[page])) open({ leagueId, under: moved });
  const failure = failed === undefined ? undefined : pages[failed];
  useEffect(() => {
    if (failure !== undefined) console.error("Reading older letters failed:", failure);
  }, [failure]);

  if (pages[0] === undefined) return undefined;
  const last = pages[under.length];
  const more = ready && Array.isArray(last) && last.length >= LETTERS_SHOWN;
  const lastListed = letters.at(-1)?.letterId;
  const older = more && lastListed !== undefined ? () => open({ leagueId, under: [...under, lastListed] }) : null;
  // The newest page's letter from beyond it (the waiting colours letter, convex/mail/mail.ts) is
  // listed last until Older reaches its own page, and then only there.
  const beyond = (pages[0] as LetterSummary[]).slice(LETTERS_SHOWN);
  letters.push(...beyond.filter((carried) => !letters.some((letter) => letter.letterId === carried.letterId)));
  if (failed === undefined) return { letters, older, waiting };
  const page = failed;
  return { letters, older, waiting, tryAgain: () => open({ leagueId, under: under.slice(0, page - 1), again: under[page - 1] }) };
};

const useOffer: MailSeam["useOffer"] = (letterId) => {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.trades.letterOffer.offer, isAuthenticated ? { letterId } : "skip");
};

/** The Mail seam filled in by Convex, and the top bar's unread count from it in `leagueId`, the
 *  picked league (every league's with none), which Continue goes to Mail by first
 *  (frame/topBar/liveTopBar.tsx). A refusal comes back as the server's own words
 *  (convex/mail/mail.ts); any other failure is logged and said plainly. */
export function useLiveMail(leagueId: Id<"leagues"> | null): { mail: MailSeam; unreadMail: number } {
  const { isAuthenticated } = useConvexAuth();
  const unreadMail = useQuery(api.mail.mail.unreadCount, isAuthenticated ? (leagueId === null ? {} : { leagueId }) : "skip") ?? 0;
  const open = useMutation(api.mail.mail.open);
  const write = useMutation(api.mail.mail.writeToLeague);
  const askToBeCommissioner = useAskToRun();
  const vote = useMutation(api.leagues.commissionerAsks.vote);

  const mail = useMemo<MailSeam>(
    () => ({
      useLetters,
      useOffer,
      open: async (letterId) => {
        try {
          await open({ letterId });
        } catch (error) {
          console.error("Marking a letter read failed:", error);
        }
      },
      writeToLeague: (letter) => refusalOf(() => write(letter), "Sending a letter to the league", sendFailedWords),
      askToBeCommissioner,
      voteOnAsk: (leagueId, choice) => refusalOf(() => vote({ leagueId, choice }), "Voting on an ask to be commissioner", changeFailedWords),
    }),
    [open, write, askToBeCommissioner, vote],
  );
  return { mail, unreadMail };
}

/** Asking to be commissioner, by Convex: Mail's, and Home's Run the league's (liveHome.ts). */
export function useAskToRun(): MailSeam["askToBeCommissioner"] {
  const ask = useMutation(api.leagues.commissionerAsks.ask);
  return useCallback((leagueId) => refusalOf(() => ask({ leagueId }), "Asking to be commissioner", changeFailedWords), [ask]);
}
