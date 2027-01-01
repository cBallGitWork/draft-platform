import { GUIDE_PATH, type LinkEntry } from "../guide/paths";
import { MoreLink } from "../ui/MoreLink";
import { useReadOnly } from "../ui/readOnly";
import { useEntrySearch } from "../ui/useEntrySearch";

/** On the league's Rules alone, a setting's way to the Guide entry explaining what it governs
 *  (S03.19; the Guide does the explaining, S23.6). */
export function GuideLink(link: { entry: LinkEntry; children: string }) {
  return useReadOnly() ? <LinkToEntry {...link} /> : null;
}

function LinkToEntry({ entry, children }: { entry: LinkEntry; children: string }) {
  const search = useEntrySearch(entry);
  return (
    <MoreLink to={GUIDE_PATH} search={search} className="lg:min-h-0">
      {children}
    </MoreLink>
  );
}
