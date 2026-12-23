import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { SwitchableEmail } from "../../convex/signIn/emailSwitches";
import { PageSection, Panel, PanelNote, Problem, Status } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import { useChange } from "../shared/useChange";
import type { AuthActions } from "../signIn/seam";
import { NAME_ACTION, ROW_BOX, SMALL_ACTION } from "./controls";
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
  otherEmailsWords,
  saveNameWords,
  sendLinkWords,
  youTitle,
} from "./words";

const NAME_ID = "account-display-name";
const NAME_NOTE_ID = "account-display-name-note";
const NEW_EMAIL_ID = "account-new-email";
const NEW_EMAIL_NOTE_ID = "account-new-email-note";
/** The emails he can switch off, in the page's order. */
const SWITCHES = Object.keys(emailSwitchWords) as SwitchableEmail[];

/** A row of the You panel, one line on the desk: its label, the box or value with its button, and
 *  a note. */
const ROW = "grid gap-x-4 gap-y-2 border-b border-panel-rule px-3 py-2.5 lg:grid-cols-account-row lg:items-center";
const ROW_MIDDLE = "flex flex-wrap items-center gap-2 lg:flex-nowrap";

/** A manager's own account (spec/25), built to its approved pictures (docs/design/approved/account):
 *  his one display name across his leagues (S25.2) and his email (S25.5) in a panel, the two emails
 *  he can switch off (S25.4) in another, and beside them deleting his account (S25.8). The server
 *  holds a name's length and that it is nobody else's in his leagues (S25.3). */
export function AccountPage({
  displayName,
  email,
  emailsOff,
  cannotDelete,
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
  /** Why he can't delete his account now, or null when he can (cannotDelete.ts). */
  cannotDelete: string | null;
  /** The change-email link the page was opened from, if it was. */
  emailLink?: EmailLink;
} & Pick<AuthActions, "changeDisplayName" | "changeEmail" | "switchEmail" | "deleteAccount" | "signOut">) {
  return (
    <PageSection title={ACCOUNT_TITLE}>
      <div className="mt-2 grid items-start gap-2 lg:grid-cols-account">
        <div className="flex flex-col gap-2">
          <Panel title={youTitle}>
            <NameRow displayName={displayName} changeDisplayName={changeDisplayName} />
            <EmailRows email={email} changeEmail={changeEmail} emailLink={emailLink} />
          </Panel>
          <EmailSwitches emailsOff={emailsOff} switchEmail={switchEmail} />
        </div>
        <DeleteAccount cannotDelete={cannotDelete} deleteAccount={deleteAccount} signOut={signOut} />
      </div>
    </PageSection>
  );
}

/** The end of a row: why its last change was refused, or what came of it, else its hint. */
function RowNote({ id, problem, said, children }: { id?: string; problem: string | null; said: string | null; children?: ReactNode }) {
  return (
    <div id={id} className="text-muted">
      {problem === null && said === null && children}
      <Status words={problem === null ? said : null} className="text-derived" />
      <Problem problem={problem} />
    </div>
  );
}

/** His display name in a box, saved by Save name (S25.13). */
function NameRow({ displayName, changeDisplayName }: { displayName: string } & Pick<AuthActions, "changeDisplayName">) {
  const [name, setName] = useState(displayName);
  const [saved, setSaved] = useState(false);
  const { busy, problem, run } = useChange();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    if (await run(() => changeDisplayName(name))) setSaved(true);
  }

  return (
    <form onSubmit={submit} className={ROW}>
      <label htmlFor={NAME_ID} className="text-soft">
        {displayNameLabel}
      </label>
      <div className={ROW_MIDDLE}>
        <input id={NAME_ID} required value={name} onChange={(event) => setName(event.target.value)} aria-describedby={NAME_NOTE_ID} className={ROW_BOX} />
        <button type="submit" disabled={busy} className={NAME_ACTION}>
          {saveNameWords}
        </button>
      </div>
      <RowNote id={NAME_NOTE_ID} problem={problem} said={saved ? nameSavedWords : null}>
        {displayNameHint}
      </RowNote>
    </form>
  );
}

/** A change-email link's token, how to open it, and what to do once it is (take it out of the address). */
export type EmailLink = { token: string; confirm: AuthActions["confirmEmailChange"]; done: () => void };

/** His email, and Change email opening a row under it for the new one: Send link emails a link
 *  there, and nothing changes until he opens it (S25.5, S25.6). The server refuses an address with
 *  an account. Opened from the link, the page opens it once, and says his new email or why the link
 *  didn't work. */
function EmailRows({ email, changeEmail, emailLink }: { email: string; changeEmail: AuthActions["changeEmail"]; emailLink?: EmailLink }) {
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const { busy, problem, run, clear } = useChange();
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

  function toggle() {
    clear();
    setOpen(!open);
  }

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
    <>
      <div className={ROW}>
        <span className="text-soft">{emailLabel}</span>
        <div className={ROW_MIDDLE}>
          <span className="w-full text-lead wrap-anywhere lg:w-75">{email}</span>
          <button type="button" aria-expanded={open} onClick={toggle} className={SMALL_ACTION}>
            {changeEmailWords}
          </button>
        </div>
        <RowNote problem={open ? null : problem} said={changed ? emailChangedWords : sentTo === null ? null : linkSentWords(sentTo)}>
          {changeEmailHint}
        </RowNote>
      </div>
      {open && (
        <form onSubmit={submit} className={ROW}>
          <label htmlFor={NEW_EMAIL_ID} className="text-soft">
            {newEmailLabel}
          </label>
          <div className={ROW_MIDDLE}>
            <input
              id={NEW_EMAIL_ID}
              type="email"
              required
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              aria-describedby={NEW_EMAIL_NOTE_ID}
              className={ROW_BOX}
            />
            <button type="submit" disabled={busy} className={NAME_ACTION}>
              {sendLinkWords}
            </button>
          </div>
          <RowNote id={NEW_EMAIL_NOTE_ID} problem={problem} said={null} />
        </form>
      )}
    </>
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
    <Panel title={emailsTitle}>
      <Problem problem={problem} />
      {SWITCHES.map((kind) => (
        <div key={kind} className="border-b border-panel-rule px-3">
          <TickBox checked={!off.has(kind)} disabled={busy} onChange={(on) => void flip(kind, on)}>
            <span className="flex flex-wrap gap-x-2.5">
              <span className="font-semibold">{emailSwitchWords[kind].name}</span> <span className="text-muted">{emailSwitchWords[kind].what}</span>
            </span>
          </TickBox>
        </div>
      ))}
      <PanelNote>{otherEmailsWords}</PanelNote>
    </Panel>
  );
}
