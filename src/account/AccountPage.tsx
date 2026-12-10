import { useState, type FormEvent } from "react";
import type { SwitchableEmail } from "../../convex/signIn/emailSwitches";
import { PANEL_BODY, PageSection, Problem, Status } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import { useChange } from "../shared/useChange";
import type { AuthActions } from "../signIn/seam";
import { DeleteAccount } from "./DeleteAccount";
import { ACCOUNT_TITLE, displayNameHint, displayNameLabel, emailSwitchWords, emailsTitle, nameSavedWords, saveNameWords } from "./words";

const NAME_ID = "account-display-name";
const HINT_ID = "account-display-name-hint";
/** The emails he can switch off, in the page's order. */
const SWITCHES = Object.keys(emailSwitchWords) as SwitchableEmail[];

/** A manager's own account (spec/25): his one display name across his leagues, which he changes
 *  here (S25.2); the server holds its length and that it is nobody else's in his leagues (S25.3).
 *  Below it, the two emails he can switch off (S25.4), then deleting his account (S25.8). */
export function AccountPage({
  displayName,
  emailsOff,
  changeDisplayName,
  switchEmail,
  deleteAccount,
  signOut,
}: {
  displayName: string;
  emailsOff: readonly SwitchableEmail[];
} & Pick<AuthActions, "changeDisplayName" | "switchEmail" | "deleteAccount" | "signOut">) {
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
      <EmailSwitches emailsOff={emailsOff} switchEmail={switchEmail} />
      <DeleteAccount deleteAccount={deleteAccount} signOut={signOut} />
    </PageSection>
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
