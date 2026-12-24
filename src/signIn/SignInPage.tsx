import { Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PANEL_BODY, Panel, Problem, Status, TOP_BAR, TOP_BAR_ROW } from "../ui/Panel";
import { PRODUCT_NAME } from "../../convex/shared/product";
import { FEEDBACK_PATH } from "../feedback/paths";
import { linkProblemWords, privacyWords, signInWords, type LinkProblem } from "./words";

const EMAIL_ID = "sign-in-email";
const EMAIL_HINT_ID = "sign-in-email-hint";

/** All a logged-out visitor sees (spec/12): the name, "Invite only", and an email box for the link.
 *  Opened from a link that didn't sign them in, it says so first (spec/02); `intro` says why
 *  they're here, as from a league's invite link (#73). */
export function SignInPage({
  requestSignInLink,
  linkProblem,
  intro,
}: {
  requestSignInLink: (email: string) => Promise<string>;
  linkProblem?: LinkProblem;
  intro?: string;
}) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setOutcome(await requestSignInLink(email));
    setSending(false);
  }

  return (
    <>
      <header className={`${TOP_BAR_ROW} ${TOP_BAR}`}>
        <h1 className="px-4 py-1 text-title display-face">{PRODUCT_NAME}</h1>
        <p className="flex items-center border-l border-bar-rule px-4 text-lead font-semibold">{signInWords.inviteOnly}</p>
      </header>
      <main className="grid items-start gap-2 p-4 lg:grid-cols-sign-in">
        <Panel title={signInWords.title}>
          <Problem problem={linkProblem && !outcome ? linkProblemWords[linkProblem] : null} />
          {intro && <p className="px-3 pt-2">{intro}</p>}
          <form onSubmit={sendLink} className={PANEL_BODY}>
            <label htmlFor={EMAIL_ID} className="font-semibold">
              {signInWords.emailLabel}
            </label>
            <input
              id={EMAIL_ID}
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-describedby={EMAIL_HINT_ID}
              className="text-box"
            />
            <p id={EMAIL_HINT_ID} className="text-muted">
              {signInWords.hint}
            </p>
            <button type="submit" disabled={sending} className="action self-start">
              {signInWords.send}
            </button>
          </form>
          <Status words={outcome} className="alert-strip" />
        </Panel>
        <Panel title={signInWords.inviteOnly}>
          <div className={PANEL_BODY}>
            <p className="font-semibold">{signInWords.inviteOnlyWhy}</p>
            <p>{signInWords.noInvite}</p>
            <p className="text-muted">
              {privacyWords.note} <Link to={FEEDBACK_PATH}>{privacyWords.askUs}</Link>
              {privacyWords.askUsEnd}
            </p>
            <p className="text-muted">{privacyWords.photoCredit}</p>
          </div>
        </Panel>
      </main>
    </>
  );
}
