import { useState, type MouseEvent, type ReactNode } from "react";
import type { AuthActions } from "../signIn/seam";
import { useChange } from "../shared/useChange";
import { useEscapeCloses } from "../shared/useEscapeCloses";
import { Confirm } from "../ui/Confirm";
import { Panel, Problem } from "../ui/Panel";
import { CONFIRM_STRIP, GREYED_ACTION, SMALL_ACTION } from "./controls";
import { deleteAccountWords } from "./words";

const WHY_NOT_ID = "account-cannot-delete";
const DELETE_BODY = "flex flex-col gap-3 p-3";

/** Moves the focus to a question as it is asked, so a screen reader reads it out. */
const focusOn = (asked: HTMLElement | null) => asked?.focus();

/** Drops the second click of a double-click: Delete it is drawn where Yes was, so double-clicking
 *  Yes would answer both questions at once. */
function dropDoubleClick(event: MouseEvent) {
  if (event.detail > 1) event.stopPropagation();
}

/** One "are you sure" in its orange-edged strip (docs/design/approved/account/1440-confirm.png).
 *  Escape is its No. */
function AreYouSure({ question, onNo, children }: { question: string; onNo: () => void; children: ReactNode }) {
  useEscapeCloses(onNo);
  return (
    <div ref={focusOn} role="alertdialog" aria-label={question} tabIndex={-1} onClickCapture={dropDoubleClick} className={CONFIRM_STRIP}>
      {children}
    </div>
  );
}

/** Deleting his account (S25.8): two "are you sure"s, then the server deletes it and he is signed
 *  out at once. While he runs a league the button is greyed and `cannotDelete` says why in place of
 *  what deleting does (S25.10); a refusal the page couldn't foresee shows as the server words it. */
export function DeleteAccount({ cannotDelete, deleteAccount, signOut }: { cannotDelete: string | null } & Pick<AuthActions, "deleteAccount" | "signOut">) {
  /** How many "are you sure"s he has been asked so far. */
  const [asked, setAsked] = useState<0 | 1 | 2>(0);
  /** Whether he said no, so the button he came from takes the focus back. */
  const [backed, setBacked] = useState(false);
  const { busy, problem, run } = useChange();

  /** No, or Escape. Once the delete is running it can't be called off, so the question stays up. */
  function cancel() {
    if (busy) return;
    setBacked(true);
    setAsked(0);
  }

  async function deleteIt() {
    if (await run(deleteAccount)) await signOut();
    else cancel();
  }

  if (cannotDelete !== null) {
    return (
      <Panel title={deleteAccountWords.title}>
        <div className={DELETE_BODY}>
          <p id={WHY_NOT_ID}>{cannotDelete}</p>
          {/* Not `disabled`, which would take it out of the Tab order and its reason with it. */}
          <button type="button" aria-disabled="true" aria-describedby={WHY_NOT_ID} className={`${GREYED_ACTION} self-start`}>
            {deleteAccountWords.open}
          </button>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title={deleteAccountWords.title}>
      <div className={DELETE_BODY}>
        <p>{deleteAccountWords.what}</p>
        <Problem problem={problem} />
        {asked === 0 && (
          <button type="button" autoFocus={backed} onClick={() => setAsked(1)} className={`${SMALL_ACTION} self-start`}>
            {deleteAccountWords.open}
          </button>
        )}
        {asked === 1 && (
          <AreYouSure question={deleteAccountWords.first.question} onNo={cancel}>
            <Confirm {...deleteAccountWords.first} busy={busy} onYes={() => setAsked(2)} onNo={cancel} />
          </AreYouSure>
        )}
        {asked === 2 && (
          <AreYouSure question={deleteAccountWords.second.question} onNo={cancel}>
            <Confirm {...deleteAccountWords.second} busy={busy} onYes={() => void deleteIt()} onNo={cancel} />
          </AreYouSure>
        )}
      </div>
    </Panel>
  );
}
