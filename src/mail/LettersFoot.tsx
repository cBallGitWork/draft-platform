import type { MailSeam } from "./seam";
import { olderFailedWords, olderLettersWords, tryAgainWords } from "./words";

/** The foot of Mail's letters: Older while a page lies under them (S16.1), and, when the page
 *  Older opened couldn't be read, the letters shown stay and the alert strip offers Try again. */
export function LettersFoot({ pages }: { pages: NonNullable<ReturnType<MailSeam["useLetters"]>> }) {
  return (
    <>
      {pages.older !== null && (
        <div className="bg-panel px-3">
          <button type="button" onClick={pages.older} className="min-h-tap min-w-tap text-left font-semibold text-fact">
            {olderLettersWords}
          </button>
        </div>
      )}
      {pages.tryAgain && (
        <div role="alert" className="alert-strip flex flex-wrap items-center gap-x-2 py-0">
          <p className="grow py-2">{olderFailedWords}</p>
          <button type="button" onClick={pages.tryAgain} className="action">
            {tryAgainWords}
          </button>
        </div>
      )}
    </>
  );
}
