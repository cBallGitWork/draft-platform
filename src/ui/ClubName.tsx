import { nextFixtureShort } from "../shared/match/words";
import { useClubColours } from "./clubColours";
import { ShortFor } from "./ShortFor";

/** Where a club's full name takes over from its three letters: `sm` for a row's size, `lg` for the
 *  scoreboard's, where "Wolverhampton" alone is wider than a side below lg (#3942). */
const FULL_FROM = { sm: { full: "hidden sm:inline", short: "sm:hidden" }, lg: { full: "hidden lg:inline", short: "lg:hidden" } } as const;

/** A club's name on the desk, its three letters on a phone, which has no room for "Nottingham
 *  Forest". The caller's element places and weights it: a fixture's span, the table's row head. */
export function ClubName({ club, fullFrom = "sm" }: { club: { name: string; shortName: string }; fullFrom?: keyof typeof FULL_FROM }) {
  const { full, short } = FULL_FROM[fullFrom];
  return (
    <>
      <span className={full}>{club.name}</span>
      <ClubShort club={club} className={short} />
    </>
  );
}

/** A club's three letters, its full name on hover, on a tap and for a screen reader (ShortFor.tsx):
 *  how a player's club or a match's sides are written everywhere (`S12.113`). Given `atHome`, it is a
 *  club he meets, and where: "CHE (H)". */
export function ClubShort({ club, atHome, className }: { club: { name: string; shortName: string }; atHome?: boolean; className?: string }) {
  return <ShortFor short={atHome === undefined ? club.shortName : nextFixtureShort(club.shortName, atHome)} long={club.name} className={className} />;
}

/** The mark's sizes: a row's, a club page's next match's, and beside a club's name as a heading. */
const MARK_SIZES = { row: "size-club-mark", panel: "size-club-mark-panel", heading: "size-club-mark-heading" } as const;

/** The mark before a club's id or name where it stands alone (spec/12, Club colours): a small
 *  square, the club's first colour on the left and its second on the right, never a crest image
 *  until we hold a crest licence (S12.36). A 1px rim in the plate's rule colour keeps a white mark's
 *  edge on a white plate or row. Its code or name beside it says which club, so screen readers skip
 *  the mark. */
export function ClubMark({ clubId, size = "row" }: { clubId: number; size?: keyof typeof MARK_SIZES }) {
  const { primary, secondary } = useClubColours()(clubId);
  return (
    <span aria-hidden="true" data-club-mark="drawn" className={`mr-1 inline-flex ${MARK_SIZES[size]} shrink-0 align-middle shadow-bevel-panel outline outline-plate-rule -outline-offset-1`}>
      <span className="h-full w-1/2" style={{ backgroundColor: primary }} />
      <span className="h-full w-1/2" style={{ backgroundColor: secondary }} />
    </span>
  );
}

/** A player's club beside his name in a row: its mark, then its three letters. `className` is the
 *  caller's own ink and layout. */
export function ClubTag({ club, className }: { club: { clubId: number; name: string; shortName: string }; className: string }) {
  return (
    <span className={className}>
      <ClubMark clubId={club.clubId} />
      <ClubShort club={club} />
    </span>
  );
}
