import { Link, useRouteContext } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { GUIDE_PATH, guideSearchFor, keyOf, type TermEntry } from "../guide/paths";
import type { EntryKey, GuideSeam } from "../guide/seam";

// Hover help on one of our own terms (spec/23 S23.11): its hover shows the term's Guide entry's
// held text, and following it opens that entry. The entry is found by its title in the Guide's
// list; while that loads, or once the admin has renamed or removed it, the term keeps its own hover
// words, `fallback`, and opens nothing. Never on the basics (S23.6; TERM_ENTRIES).

type Term = { className?: string; fallback?: string; children: ReactNode };

/** The term, its hover help its Guide entry's. */
export function GuideTerm({ entry, ...term }: Term & { entry: TermEntry }) {
  const guide = useRouteContext({ from: "__root__", select: (context) => context.guide });
  const found = guide.useSections()?.flatMap((section) => section.entries).find((each) => each.title === entry);
  if (found === undefined) {
    return (
      <span title={term.fallback} className={term.className}>
        {term.children}
      </span>
    );
  }
  return <EntryLink guide={guide} entry={keyOf(found)} {...term} />;
}

function EntryLink({ guide, entry, className, fallback, children }: Term & { guide: GuideSeam; entry: EntryKey }) {
  const text = guide.useEntryText(entry);
  return (
    <Link
      to={GUIDE_PATH}
      search={guideSearchFor(entry)}
      title={text ?? fallback}
      className={`inline-flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0${className === undefined ? "" : ` ${className}`}`}
    >
      {children}
    </Link>
  );
}
