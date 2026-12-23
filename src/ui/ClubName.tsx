import { useClubColours } from "../shared/clubColours";

/** A club's name on the desk, its three letters on a phone, which has no room for "Nottingham
 *  Forest". The caller's element places and weights it: a fixture's span, the table's row head. */
export function ClubName({ club }: { club: { name: string; shortName: string } }) {
  return (
    <>
      <span className="hidden sm:inline">{club.name}</span>
      <span className="sm:hidden" title={club.name}>
        {club.shortName}
      </span>
    </>
  );
}

/** A club's three letters, its full name on hover: how a player's club or a match's sides are
 *  written in a row. `className` comes before the abbr's own no-underline. */
export function ClubShort({ club, className }: { club: { name: string; shortName: string }; className?: string }) {
  return (
    <abbr title={club.name} className={className === undefined ? "no-underline" : `${className} no-underline`}>
      {club.shortName}
    </abbr>
  );
}

/** The mark's sizes: a row's, a club page's next match's, and beside a club's name as a heading. */
const MARK_SIZES = { row: "size-club-mark", panel: "size-club-mark-panel", heading: "size-club-mark-heading" } as const;

/** The mark before a club's code or name where it stands alone (spec/12, Club colours): a small
 *  square, the club's first colour on the left and its second on the right, never a crest image
 *  until we hold a crest licence (S12.36). A 1px rim in the plate's rule colour keeps a white mark's
 *  edge on a white plate or row. Its code or name beside it says which club, so screen readers skip
 *  the mark. */
export function ClubMark({ code, size = "row" }: { code: number; size?: keyof typeof MARK_SIZES }) {
  const { primary, secondary } = useClubColours()(code);
  return (
    <span aria-hidden="true" data-club-mark="drawn" className={`mr-1 inline-flex ${MARK_SIZES[size]} shrink-0 align-middle shadow-bevel-panel outline outline-plate-rule -outline-offset-1`}>
      <span className="h-full w-1/2" style={{ backgroundColor: primary }} />
      <span className="h-full w-1/2" style={{ backgroundColor: secondary }} />
    </span>
  );
}

/** A player's club beside his name in a row: its mark, then its three letters. `className` is the
 *  caller's own ink and layout. */
export function ClubTag({ club, className }: { club: { code: number; name: string; shortName: string }; className: string }) {
  return (
    <span className={className}>
      <ClubMark code={club.code} />
      <ClubShort club={club} />
    </span>
  );
}
