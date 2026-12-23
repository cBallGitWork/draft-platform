import type { AuthActions } from "../../signIn/seam";
import { signOutWords } from "../words";

/** The top bar's Sign out (spec/02), plain text there by its `className`, as the approved pictures
 *  draw it; the secondary action where an error page offers it instead. Signing out never rejects
 *  (signIn/seam.ts), and the signed-out session then sends the visitor to the sign-in page. */
export function SignOut({ onSignOut, className = "secondary-action" }: { onSignOut: AuthActions["signOut"]; className?: string }) {
  return (
    <button type="button" onClick={() => void onSignOut()} className={className}>
      {signOutWords}
    </button>
  );
}
