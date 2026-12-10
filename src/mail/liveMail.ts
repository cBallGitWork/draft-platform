import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { refusalOf } from "../shared/refusal";
import type { MailSeam } from "./seam";
import { changeFailedWords } from "../shared/words";
import { sendFailedWords } from "./words";

const useLetters: MailSeam["useLetters"] = (leagueId) => {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.mail.mail.letters, isAuthenticated ? (leagueId === null ? {} : { leagueId }) : "skip");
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
