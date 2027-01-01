import { useId, type ReactNode, type Ref } from "react";
import type { Ink } from "../../convex/football/clubs/clubColours";
import type { TeamPaint } from "../../convex/shared/teamColours";
import { closeGlyph } from "../shared/controls/words";
import { PageNotice } from "./pageNotice";
import { usePageTabs, type TabCounts } from "./pageTabs";

// The pieces the screens' panels share (plate.md, Shape and Colour roles).

/** The title plates of a page and of a panel: the panel's sits closer in. */
const PAGE_PLATE_SHAPE = "px-4 shadow-bevel-plate";
const PAGE_PLATE = `flex min-h-tap flex-wrap items-center justify-between bg-plate lg:min-h-title-plate ${PAGE_PLATE_SHAPE}`;
const PANEL_PLATE = "flex items-center justify-between gap-2 bg-plate px-3 py-1 shadow-bevel-plate lg:min-h-subtab lg:py-0";

/** The id of a page's heading, which its section is labelled by. */
const PAGE_TITLE_ID = "page-title";

/** A page's section, labelled by its title plate. The plate holds, in order, its title; its tabs, the
 *  page's own (`tabs`) or its menu section's (pageTabs.tsx), `tabCounts` saying how many one holds; `beside`, what it says next to them;
 *  the scoring notice, if one shows (pageNotice.tsx), clear of the plate's bottom edge wherever it wraps to; and `aside`, such as the season, at its far
 *  end (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it"). `className` is the caller's own (a single panel passes `bg-panel`).
 *  `plate={false}` keeps the title for screen readers only, on a page whose approved picture
 *  draws no title plate (the matchup's: its score band sits straight under the top bar), and
 *  `titleShown={false}` on one whose plate opens with its tabs (Home's). `paint`
 *  puts a team's page in its colours (spec/12 S12.25): the plate in its first, over its stripe. `shortNotice`
 *  leaves the notice's day out, where the plate is full (the draft room's).
 *  `pinned` boxes the plate with `under` beneath it, as the draft room pins them (S04.47). */
export function PageSection({
  title,
  tabs,
  tabCounts = {},
  beside,
  aside,
  plate = true,
  titleShown = true,
  paint,
  shortNotice = false,
  className,
  pinned,
  children,
}: {
  title: ReactNode;
  tabs?: ReactNode;
  tabCounts?: TabCounts;
  beside?: ReactNode;
  aside?: ReactNode;
  plate?: boolean;
  titleShown?: boolean;
  paint?: TeamPaint;
  shortNotice?: boolean;
  className?: string;
  pinned?: { className: string; ref: Ref<HTMLDivElement>; under: ReactNode };
  children?: ReactNode;
}) {
  const section = usePageTabs();
  const afterTitle = (
    <>
      {section ? section(tabCounts) : tabs}
      {beside}
      <PageNotice short={shortNotice} className="ml-auto self-center not-last:mr-3 max-lg:mb-1 lg:my-1" />
      {aside}
    </>
  );
  const plateHead = (
    <>
      <PageTitle after={afterTitle} paint={paint} shown={titleShown}>
        {title}
      </PageTitle>
      {paint !== undefined && <TeamStripe colours={paint.stripe} />}
    </>
  );
  const head = !plate ? (
    <h1 id={PAGE_TITLE_ID} className="sr-only">
      {title}
    </h1>
  ) : pinned === undefined ? (
    plateHead
  ) : (
    <div ref={pinned.ref} className={pinned.className}>
      {plateHead}
      {pinned.under}
    </div>
  );
  return (
    <section aria-labelledby={PAGE_TITLE_ID} className={className}>
      {head}
      {children}
    </section>
  );
}

/** Text on a colour (a team's header, a club's scoreboard side): styles.css's two inks, as the
 *  shirts' numbers take them, whichever reads on it. */
export const TEXT_INKS: Record<Ink, string> = { dark: "text-ground", light: "text-fact" };

/** A page's title plate (plate.md, Shape), or a team's header in its first colour, whose ink the
 *  coloured words `after` it take where they would be faint on it (styles.css, `one-ink:`). */
function PageTitle({ children, after, paint, shown }: { children: ReactNode; after: ReactNode; paint?: TeamPaint; shown: boolean }) {
  // A team's band holds readings ruled off from each other, which fill its height, each padding
  // itself, so the rules run all the way down; its name sits in the middle (the approved Tactics
  // picture). Any other page's words sit in the middle of the plate, as its title does.
  const [plate, room] = paint === undefined ? [PAGE_PLATE, ""] : [`flex flex-wrap items-stretch justify-between lg:min-h-title-plate ${TEXT_INKS[paint.ink]} ${PAGE_PLATE_SHAPE}`, "self-center py-1 "];
  const style = paint === undefined ? undefined : { backgroundColor: paint.header };
  return (
    <div className={plate} style={style} data-ink={paint?.ink} data-one-ink={paint?.oneInk || undefined} data-untitled={!shown || undefined}>
      <h1 id={PAGE_TITLE_ID} className={shown ? `${room}text-title display-face` : "sr-only"}>
        {children}
      </h1>
      {after}
    </div>
  );
}

/** The stripe under a team's header: its second and third colours side by side, like a kit's trim. */
export function TeamStripe({ colours }: { colours: readonly string[] }) {
  return (
    <div aria-hidden="true" data-team-stripe className="flex h-2">
      {colours.map((colour, index) => (
        <span key={index} className="flex-1" style={{ backgroundColor: colour }} />
      ))}
    </div>
  );
}

/** Why the last change was refused, in the alert strip; nothing while there's no problem. `id`
 *  lets the control it is about point to it (aria-describedby), and `className` is its place in
 *  the caller's layout. */
export function Problem({ problem, id, className }: { problem: string | null; id?: string; className?: string }) {
  return problem ? (
    <p id={id} role="alert" className={className === undefined ? "alert-strip" : `alert-strip ${className}`}>
      {problem}
    </p>
  ) : null;
}

/** A standing warning or notice in the alert strip, such as invites waiting for tomorrow; Problem is
 *  for refusals. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="alert-strip">
      {children}
    </p>
  );
}

/** A line that comes and goes, such as what came of the last save, announced to screen readers; it
 *  shows nothing while `words` is null, and `className` is its look while there are some. Not a
 *  Notice: the live region stays in the page while empty, because one made along with its words
 *  may never be read out. */
export function Status({ words, className }: { words: string | null; className: string }) {
  return (
    <p role="status" className={words === null ? undefined : className}>
      {words}
    </p>
  );
}

/** A panel, labelled by its title plate; `beside`, such as a player's club, follows the title,
 *  `aside`, such as how many are starting, sits at the plate's far end, `className` is the caller's own, such as its share of a row, and `namesTeam` sets a
 *  title that is a team's name in the second face (plate.md, Type). `pageTitle` makes its title the
 *  page's heading, on a page whose approved picture draws its title in a panel's plate (Create a
 *  league's), and its plate then holds the scoring notice as a page's does. `level` keeps its plate at 36px on the desk whatever stands on it, so the plates of panels
 *  side by side line up (the matchup's approved picture). `titleShown={false}` keeps the title for
 *  screen readers alone, where the page's tab already says it, and draws no plate unless `beside` or
 *  `aside` gives it something to hold (Craig, 1 Jan 2027). */
export function Panel({
  title,
  beside,
  aside,
  className,
  children,
  namesTeam = false,
  pageTitle = false,
  level = false,
  titleShown = true,
}: {
  title: ReactNode;
  beside?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children?: ReactNode;
  namesTeam?: boolean;
  pageTitle?: boolean;
  level?: boolean;
  titleShown?: boolean;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={className ? `bg-panel ${className}` : "bg-panel"}>
      {titleShown || beside !== undefined || aside !== undefined ? (
        <PanelTitle id={titleId} beside={beside} aside={aside} titleClasses={namesTeam ? "display-face" : "font-bold"} pageTitle={pageTitle} level={level} shown={titleShown}>
          {title}
        </PanelTitle>
      ) : (
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** A panel's title plate (plate.md, Shape): the page's heading when `pageTitle`, else the panel's. */
function PanelTitle({
  id,
  beside,
  aside,
  titleClasses,
  pageTitle,
  level,
  shown,
  children,
}: {
  id: string;
  beside?: ReactNode;
  aside?: ReactNode;
  titleClasses: string;
  pageTitle: boolean;
  level: boolean;
  shown: boolean;
  children: ReactNode;
}) {
  const Heading = pageTitle ? "h1" : "h2";
  return (
    <div className={level ? `${PANEL_PLATE} lg:h-subtab` : PANEL_PLATE}>
      <Heading id={id} className={shown ? `min-w-0 text-lead ${titleClasses}${level ? " flex items-center self-stretch" : ""}` : "sr-only"}>
        {children}
      </Heading>
      {beside !== undefined && <span className="grow text-soft">{beside}</span>}
      {pageTitle && <PageNotice className="ml-auto" />}
      {aside}
    </div>
  );
}

/** The cross that closes a panel or drops a row, its full tap area and its label saying what it
 *  closes; `className` is the caller's own, such as its place on the plate or a smaller desktop size. */
export function CloseButton({ label, close, className, disabled }: { label: string; close: () => void; className?: string; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={close} className={className ? `min-h-tap min-w-tap ${className}` : "min-h-tap min-w-tap"}>
      <span aria-hidden="true">{closeGlyph}</span>
    </button>
  );
}

/** The cross ruled off in its own cell at a plate's far end (the approved Matchup and Scouting
 *  pictures). */
export const CLOSE_ON_PLATE = "-mr-3 self-stretch border-l border-plate-rule text-lead lg:min-h-0 lg:min-w-subtab";

/** The body under a panel's title plate, as a form or a block: its fields and lines stacked. */
export const PANEL_BODY = "flex flex-col gap-2 p-3";

/** One row of a list in a panel: its lines stacked, ruled off from the next (#292). */
export const PANEL_LIST_ROW = "flex flex-col gap-1 border-b border-panel-rule px-3 py-2";

/** One fact in a panel: a label and its value on one line, ruled off from the one above. */
export const PANEL_FACT_ROW = "flex items-baseline gap-3 border-t border-panel-rule px-3 py-1 first:border-t-0";

/** A player's actions in one wrapping row (the approved Scouting pictures), as tight as the desk's
 *  rows; and a line of its own under them all, such as why one was refused, which never widens the
 *  row it sits in. */
export const PANEL_ACTIONS = "flex flex-wrap items-center gap-2 px-3 py-2 desk-controls-row";
export const ACTION_LINE = "order-last w-0 min-w-full";

/** Up and Down on a panel's row: the secondary action, desk-sized, greyed where the row can't move
 *  that way (the approved pictures). */
export const MOVE_ACTION = "secondary-action lg:min-h-0 lg:py-1 disabled:border-muted disabled:text-muted";

/** A page's panels stacked across the page's full width, as the 1440 pictures fill it (#296; Craig,
 *  11 Nov 2026, #1499: "Fill 1440"), and two panels side by side from `lg` up. */
export const PAGE_STACK = "flex flex-col gap-2";
export const PANEL_COLUMNS = "grid items-start gap-2 lg:grid-cols-2";

/** Under the top bar, the page: 8px from it, and 16px from the desk's sides. */
export const PAGE_MAIN = "p-2 lg:px-4";

/** The top bar every frame opens with: its plate (plate.md, Shape) and the row its parts sit in,
 *  apart because the signed-in frame puts the row inside the bar. Its own layer, over anything the
 *  page pins (the draft room's title bar, z-20), so its league list opens on top (#4803). */
export const TOP_BAR = "relative z-30 bg-bar shadow-bevel-bar";
export const TOP_BAR_ROW = "flex flex-wrap items-stretch";
/** On the desk, a part whose words can run long (the league's name, the next job) gives way so the
 *  bar stays one row: as wide as its words where there's room, else cut, down to the basis its
 *  caller sets, before anything wraps. It takes the bar's spare room ahead of the gap in its middle. */
export const TOP_BAR_GIVES = "lg:max-w-max lg:min-w-0 lg:grow-99";
/** A plain link or button at the bar's right end: Guide, Feedback, Account and Sign out, smaller and
 *  closer on the desk, as the approved pictures draw them. */
export const TOP_BAR_LINK = "flex min-h-tap items-center whitespace-nowrap px-4 text-lead lg:px-1.5 lg:text-data lg:last:pr-4";

/** A muted line saying something is still loading or being searched for, announced to screen
 *  readers; `className` adds the caller's spacing. */
export function Loading({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <p role="status" className={className ? `text-muted ${className}` : "text-muted"}>
      {children}
    </p>
  );
}

/** What a page with no title plate says in place of its content, such as that it is loading, with the
 *  scoring notice its head would have held beside it. */
export function PlatelessNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
      <PageNotice />
    </div>
  );
}

/** The padding of a muted panel line, as Tailwind names its sides: `y` above and below, `b` below
 *  only (under something that pads itself), `t` above only. Whole strings, so Tailwind finds them. */
const PANEL_NOTE_EDGES = {
  y: "px-3 py-2",
  b: "px-3 pb-2",
  t: "px-3 pt-2",
} as const;

/** A muted line inside a panel, such as a hint or "none found"; `edge` says which sides it pads. */
export function PanelNote({ edge = "y", children }: { edge?: keyof typeof PANEL_NOTE_EDGES; children: ReactNode }) {
  return <p className={`${PANEL_NOTE_EDGES[edge]} text-muted`}>{children}</p>;
}
