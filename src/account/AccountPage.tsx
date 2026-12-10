import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SwitchableEmail } from "../../convex/signIn/emailSwitches";
import { PANEL_BODY, PageSection, Problem, Status } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import { useChange } from "../shared/useChange";
import type { AuthActions } from "../signIn/seam";
import { DeleteAccount } from "./DeleteAccount";
import {
  ACCOUNT_TITLE,
  changeEmailHint,
  changeEmailWords,
  displayNameHint,
  displayNameLabel,
  emailChangedWords,
  emailLabel,
  emailSwitchWords,
  emailsTitle,
  linkSentWords,
  nameSavedWords,
  newEmailLabel,
  saveNameWords,
  sendLinkWords,
} from "./words";

const NAME_ID = "account-display-name";
const HINT_ID = "account-display-name-hint";
const NEW_EMAIL_ID = "account-new-email";
/** The emails he can switch off, in the page's order. */
const SWITCHES = Object.keys(emailSwitchWords) as SwitchableEmail[];

/** A manager's own account (spec/25): his one display name across his leagues, which he changes
 *  here (S25.2); the server holds its length and that it is nobody else's in his leagues (S25.3).
 *  Below it, his email, which he asks to change (S25.5), the two emails he can switch off (S25.4),
 *  then deleting his account (S25.8). */
export function AccountPage({
  displayName,
  email,
  emailsOff,
  changeDisplayName,
  changeEmail,
  switchEmail,
  deleteAccount,
  signOut,
  emailLink,
}: {
  displayName: string;
  email: string;
  emailsOff: readonly SwitchableEmail[];
  /** The change-email link the page was opened from, if it was. */
  emailLink?: EmailLink;
} & Pick<AuthActions, "changeDisplayName" | "changeEmail" | "switchEmail" | "deleteAccount" | "signOut">) {
  const [name, setName] = useState(displayName);
  const [saved, setSaved] = useState(false);
  const { busy, problem, run } = useChange();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    if (await run(() => changeDisplayName(name))) setSaved(true);
  }

  return (
    <PageSection title={ACCOUNT_TITLE} className="max-w-xl bg-panel">
      <Problem problem={problem} />
      <Status words={saved ? nameSavedWords : null} className="px-3 pt-2 text-derived" />
      <form onSubmit={submit} className={PANEL_BODY}>
        <label htmlFor={NAME_ID} className="font-semibold">
          {displayNameLabel}
        </label>
        <p id={HINT_ID} className="text-muted">
          {displayNameHint}
        </p>
        <input id={NAME_ID} required value={name} onChange={(event) => setName(event.target.value)} aria-describedby={HINT_ID} className="text-box" />
        <button type="submit" disabled={busy} className="action self-start">
          {saveNameWords}
        </button>
      </form>
      <EmailChange email={email} changeEmail={changeEmail} emailLink={emailLink} />
      <EmailSwitches emailsOff={emailsOff} switchEmail={switchEmail} />
      <DeleteAccount deleteAccount={deleteAccount} signOut={signOut} />
    </PageSection>
  );
}

/** A change-email link's token, how to open it, and what to do once it is (take it out of the address). */
export type EmailLink = { token: string; confirm: AuthActions["confirmEmailChange"]; done: () => void };

/** His email, and Change email opening a box for the new one: Send link emails a link there, and
 *  nothing changes until he opens it (S25.5, S25.6). The server refuses an address with an account.
 *  Opened from the link, the page opens it once, and says his new email or why the link didn't work. */
function EmailChange({ email, changeEmail, emailLink }: { email: string; changeEmail: AuthActions["changeEmail"]; emailLink?: EmailLink }) {
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const { busy, problem, run } = useChange();
  const opened = useRef<string | null>(null);

  useEffect(() => {
    // Once a token, though React runs a first effect twice in development: a link works only once.
    if (emailLink === undefined || opened.current === emailLink.token) return;
    opened.current = emailLink.token;
    void run(() => emailLink.confirm(emailLink.token)).then((made) => {
      setChanged(made);
      emailLink.done();
    });
  }, [emailLink, run]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSentTo(null);
    setChanged(false);
    if (!(await run(() => changeEmail(newEmail)))) return;
    setSentTo(newEmail.trim());
    setNewEmail("");
    setOpen(false);
  }

  return (
    <div className={PANEL_BODY}>
      <span className="font-semibold">{emailLabel}</span>
      <Problem problem={problem} />
      <Status words={changed ? emailChangedWords : sentTo === null ? null : linkSentWords(sentTo)} className="text-derived" />
      <p>{email}</p>
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor={NEW_EMAIL_ID}>{newEmailLabel}</label>
          <input id={NEW_EMAIL_ID} type="email" required value={newEmail} onChange={(event) => setNewEmail(event.target.value)} className="text-box" />
          <button type="submit" disabled={busy} className="action self-start">
            {sendLinkWords}
          </button>
        </form>
      ) : (
        <>
          <button type="button" onClick={() => setOpen(true)} className="secondary-action self-start">
            {changeEmailWords}
          </button>
          <p className="text-muted">{changeEmailHint}</p>
        </>
      )}
    </div>
  );
}

/** A tick each for "on the clock" and waiver results, ticked while the email goes (S25.4). */
function EmailSwitches({ emailsOff, switchEmail }: { emailsOff: readonly SwitchableEmail[]; switchEmail: AuthActions["switchEmail"] }) {
  const [off, setOff] = useState(() => new Set(emailsOff));
  const { busy, problem, run } = useChange();

  async function flip(kind: SwitchableEmail, on: boolean) {
    if (!(await run(() => switchEmail(kind, on)))) return;
    setOff((was) => {
      const next = new Set(was);
      if (on) next.delete(kind);
      else next.add(kind);
      return next;
    });
  }

  return (
    <fieldset disabled={busy} className={PANEL_BODY}>
      <legend className="font-semibold">{emailsTitle}</legend>
      <Problem problem={problem} />
      {SWITCHES.map((kind) => (
        <TickBox key={kind} checked={!off.has(kind)} disabled={busy} onChange={(on) => void flip(kind, on)}>
          {emailSwitchWords[kind]}
        </TickBox>
      ))}
    </fieldset>
  );
}
