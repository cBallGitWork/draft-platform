import { Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PANEL_BODY, PageSection, Problem, Status } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import type { AuthActions } from "../signIn/seam";
import { ACCOUNT_PATH } from "./paths";
import { ACCOUNT_TITLE, accountLinkWords, displayNameHint, displayNameLabel, nameSavedWords, saveNameWords } from "./words";

const NAME_ID = "account-display-name";
const HINT_ID = "account-display-name-hint";

/** The top bar's Account link, beside Sign out, on either signed-in frame (spec/25 S25.1). */
export function AccountLink() {
  return (
    <Link to={ACCOUNT_PATH} className="flex min-h-tap items-center px-4 text-lead">
      {accountLinkWords}
    </Link>
  );
}

/** A manager's own account (spec/25): his one display name across his leagues, which he changes
 *  here (S25.2); the server holds its length and that it is nobody else's in his leagues (S25.3). */
export function AccountPage({ displayName, changeDisplayName }: { displayName: string; changeDisplayName: AuthActions["changeDisplayName"] }) {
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
    </PageSection>
  );
}
