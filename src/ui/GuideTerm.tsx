import { Link, useRouteContext } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { GUIDE_PATH, guideSearchFor, keyOf, termEntryIn, type TermEntry } from "../guide/paths";

// Hover help on one of our own terms (spec/23 S23.11): its hover shows the term's Guide entry's
// held text, and following it opens that entry. The entry is the one tied to the term, whatever the
// admin titles it (#3204); while the Guide loads, or once the admin has removed the entry, the term
// keeps its own hover words, `fallback`, and opens nothing. A term that is already a button or a
// switch, where a link can't sit, takes the text alone as its hover (useTermHover) and opens
// nothing (Craig, 24 Dec 2026, on #3196: "Hover text only"). Never on the basics (S23.6).

// On the phone the link is a whole tap (plate.md, The phone: "every target 44px"), as ClubLink's is.
const PHONE_TAP = "inline-flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0";

type Term ={ className?: string; fallback?: string; children: ReactNode };

/** The Guide entry tied to `term`, null while the Guide loads or once the entry has gone, and its
 *  held text, undefined until it is there. */
function useTermEntry(term: TermEntry) {
  const guide = useRouteContext({ from: "__root__", select: (context) => context.guide });
  const found = termEntryIn(guide.useSections() ?? [], term);
  const entry = found === undefined ? null : keyOf(found);
  return { entry, text: guide.useEntryText(entry) ?? undefined };
}

/** A button's or a switch's hover: the term's Guide entry's held text, else `fallback`. */
export function useTermHover(term: TermEntry, fallback?: string) {
  return useTermEntry(term).text ?? fallback;
}

/** The term, its hover help its Guide entry's. */
export function GuideTerm({ entry: term, className, fallback, children }: Term & { entry: TermEntry }) {
  const { entry, text } = useTermEntry(term);
  if (entry === null) {
    return (
      <span title={fallback} className={className}>
        {children}
      </span>
    );
  }
  return (
    <Link to={GUIDE_PATH} search={guideSearchFor(entry)} title={text ?? fallback} className={`${PHONE_TAP}${className === undefined ? "" : ` ${className}`}`}>
      {children}
    </Link>
  );
}
