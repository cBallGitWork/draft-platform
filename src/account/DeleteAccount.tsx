import { useState } from "react";
import type { AuthActions } from "../signIn/seam";
import { useChange } from "../shared/useChange";
import { Confirm } from "../ui/Confirm";
import { PANEL_BODY, Problem } from "../ui/Panel";
import { deleteAccountWords } from "./words";

const TITLE_ID = "account-delete-title";

/** Deleting his account (S25.8): two "are you sure"s, then the server deletes it and he is signed
 *  out at once. A refusal, such as the leagues he still runs (S25.10), shows as the server words it. */
export function DeleteAccount({ deleteAccount, signOut }: Pick<AuthActions, "deleteAccount" | "signOut">) {
  /** How many "are you sure"s he has been asked so far. */
  const [asked, setAsked] = useState<0 | 1 | 2>(0);
  const { busy, problem, run } = useChange();
  const cancel = () => setAsked(0);

  async function deleteIt() {
    if (await run(deleteAccount)) await signOut();
    else cancel();
  }

  return (
    <section aria-labelledby={TITLE_ID} className={PANEL_BODY}>
      <h2 id={TITLE_ID} className="font-semibold">
        {deleteAccountWords.title}
      </h2>
      <p>{deleteAccountWords.what}</p>
      <Problem problem={problem} />
      {asked === 0 && (
        <button type="button" onClick={() => setAsked(1)} className="secondary-action self-start">
          {deleteAccountWords.open}
        </button>
      )}
      {asked === 1 && <Confirm {...deleteAccountWords.first} busy={busy} onYes={() => setAsked(2)} onNo={cancel} />}
      {asked === 2 && <Confirm {...deleteAccountWords.second} busy={busy} onYes={() => void deleteIt()} onNo={cancel} />}
    </section>
  );
}
