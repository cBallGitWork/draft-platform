// The seam for sign-in (#20): what the screens know of it. Convex Auth's emailed links fill it in
// live (app/liveApp.tsx); the preview (app/preview.ts) and the tests hand the screens their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { SwitchableEmail } from "../../convex/signIn/emailSwitches";
import type { Change } from "../shared/refusal";

/** Who is at the screen, their leagues, and the one the app is in (convex/signIn/account.ts): in a league
 *  is having a part in one, as a commissioner, co-commissioner or manager. */
export type Session =
  | { signedIn: false }
  | {
      signedIn: true;
      email: string;
      /** Their one display name across their leagues (spec/25 S25.2). */
      displayName: string;
      /** The emails they switched off on the Account page (spec/25 S25.4). */
      emailsOff: readonly SwitchableEmail[];
      isAdmin: boolean;
      inLeague: boolean;
      leagues: readonly LeagueSummary[];
      /** Only when `leagues` stops short: more exist than it holds. */
      leaguesCut?: true;
      /** Of `leagues`, those the league switcher offers, judged on the server alone (#207). */
      switchableLeagueIds: readonly Id<"leagues">[];
      currentLeagueId: Id<"leagues"> | null;
    };

export type AuthActions = {
  /** Asks for a sign-in link for this email, leading back to `next` when given (an address in the
   * app), and resolves with what to tell the visitor. It never rejects: a failure resolves too, as
   * the words that say what went wrong. */
  requestSignInLink(email: string, next?: string): Promise<string>;
  /** Ends this device's session. It never rejects. */
  signOut(): Promise<void>;
  /** Changes the signed-in person's display name in all their leagues (spec/25 S25.2, S25.3). */
  changeDisplayName(name: string): Change;
  /** Switches the signed-in person's `kind` email on or off (spec/25 S25.4). */
  switchEmail(kind: SwitchableEmail, on: boolean): Change;
  /** Deletes the signed-in person's account, unless they still run a league (spec/25 S25.8-S25.10). */
  deleteAccount(): Change;
  /** Asks to move the signed-in person to `email`: a link goes there, and nothing changes until it
   *  is opened (spec/25 S25.5, S25.6). */
  changeEmail(email: string): Change;
  /** Opens the change-email link holding `token`: the signed-in person moves to its new address
   *  (spec/25 S25.6, S25.7). */
  confirmEmailChange(token: string): Change;
};
