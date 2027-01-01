import { useRouteContext } from "@tanstack/react-router";
import { guideSearchFor, keyOf, termEntryIn, type LinkEntry } from "../guide/paths";

/** The search opening the Guide entry a screen's link is for, found by its key whatever the admin
 *  titles it; none while the Guide loads or where the site has no such entry, so the Guide opens as
 *  it does from its own link (spec/12 S12.80, spec/03 S03.19). */
export function useEntrySearch(entry: LinkEntry) {
  const guide = useRouteContext({ from: "__root__", select: (context) => context.guide });
  const found = termEntryIn(guide.useSections() ?? [], entry);
  return found === undefined ? undefined : guideSearchFor(keyOf(found));
}
