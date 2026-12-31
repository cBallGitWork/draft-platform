import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { holdsAtWordStart } from "../../convex/guide/formationEntries";
import { SLOT_POSITIONS } from "../../convex/lineup/pitch";
import { DEFAULT_ROLES, needsBackThree } from "../../convex/lineup/roles";
import { LEAGUE_DESK, LEAGUE_DESK_MAIN } from "../leagues/LeagueLinks";
import { foldedGlyph, openGlyph } from "../shared/controls/words";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { emptyGuideWords, loadingGuideWords } from "../shared/guideWords";
import { POSITION_NAMES, roleStatsWords } from "../shared/words";
import { Loading, PageSection, Panel, PanelNote } from "../ui/Panel";
import { entryOf, GUIDE_PATH, guideSearchFor, keyOf, LEAGUE_PAGE_LINKS, rowsOf, sameEntry, TERM_ENTRIES, type Block, type GuideSearch } from "./paths";
import type { EntryKey, GuideSection, GuideSeam } from "./seam";
import {
  backThreeOnlyWords,
  classicsFoldWords,
  GUIDE_TITLE,
  goneWords,
  hitsWords,
  noHitsWords,
  pathGlyph,
  presetsFoldWords,
  searchingWords,
  searchPlaceholder,
  sectionsTitle,
} from "./words";

// The Guide (spec/23; docs/design/approved/guide): sections down the left under a search box, the
// open entry on the right, each entry at an address of its own (S23.10).

/** On a laptop the entry column stays in view beside the list as the reader scrolls it, scrolling
 *  by itself when the entry is taller than the window (S23.22). */
const PINNED_ENTRY = "lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto";

type Entry = GuideSection["entries"][number];
/** An entry and the section it is in. */
type Place = { section: GuideSection; entry: Entry };

const placesIn = (sections: readonly GuideSection[]): Place[] => sections.flatMap((section) => section.entries.map((entry) => ({ section, entry })));
const placeOf = (sections: readonly GuideSection[], key: EntryKey) => placesIn(sections).find((place) => sameEntry(keyOf(place.entry), key));

/** Whether the entry is the one on roles, which lists them all under its text (approved/guide). */
const listsRoles = (entry: Entry) => "term" in entry && entry.term === TERM_ENTRIES.roles;

const ROW = "flex min-h-tap w-full items-center gap-2 border-b border-panel-rule px-3 text-align-inherit lg:min-h-row";
/** A section's own row, lit so it stands apart from its entries' (approved/guide). */
const SECTION_BAND = "bg-row-lit font-semibold";
const ENTRY_ROW = `${ROW} aria-[current=page]:shadow-current-edge`;

/** The Guide, the entry the address names open, else the first; its league links go to `leagueId`'s
 *  pages, the reader's current league, none when they are in no league (S23.18). */
export function GuidePage({ seam, search, leagueId }: { seam: GuideSeam; search: GuideSearch; leagueId: string | null }) {
  const sections = seam.useSections();
  const [term, setTerm] = useState("");
  // On a phone the open entry is under the section list, so one tapped there is scrolled to, as is
  // one the address names as the page opens, a term's hover link (#4837).
  const [entryColumn, reveal] = useRevealOnPhone<HTMLDivElement>({ ready: sections !== undefined, atOpen: entryOf(search) !== null });
  if (sections === undefined) return <Loading className="p-2">{loadingGuideWords}</Loading>;
  const first = placesIn(sections)[0];
  const opened = entryOf(search) ?? (first === undefined ? null : keyOf(first.entry));
  return (
    <PageSection title={GUIDE_TITLE}>
      <div className={`mt-2 ${LEAGUE_DESK}`}>
        <Panel title={sectionsTitle}>
          <div className="p-3">
            <input
              type="search"
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              className="text-box w-full lg:min-h-9"
            />
          </div>
          {term.trim() === "" ? (
            <SectionTree sections={sections} opened={opened} reveal={reveal} />
          ) : (
            <SearchHits seam={seam} sections={sections} term={term.trim()} opened={opened} reveal={reveal} />
          )}
        </Panel>
        <div ref={entryColumn} className={`min-w-0 ${LEAGUE_DESK_MAIN} ${PINNED_ENTRY}`}>
          {opened === null ? (
            <Panel title={GUIDE_TITLE}>
              <PanelNote>{emptyGuideWords}</PanelNote>
            </Panel>
          ) : (
            <OpenEntry key={JSON.stringify(opened)} seam={seam} place={placeOf(sections, opened)} entry={opened} leagueId={leagueId} />
          )}
        </div>
      </div>
    </PageSection>
  );
}

/** A link opening `entry`, marked while it is open; `reveal` scrolls to the entry on a phone, and
 *  beside the list the page stays where it is, keeping the reader's place in the list, the pinned
 *  entry column in view beside it (S23.22). */
function EntryLink({ entry, opened, indent, reveal, children }: { entry: EntryKey; opened: EntryKey | null; indent: string; reveal: () => void; children: ReactNode }) {
  const current = opened !== null && sameEntry(entry, opened);
  return (
    <Link to={GUIDE_PATH} search={guideSearchFor(entry)} resetScroll={false} onClick={reveal} aria-current={current ? "page" : undefined} className={`${ENTRY_ROW} ${indent} ${current ? "font-semibold" : ""}`}>
      {children}
    </Link>
  );
}

/** A row that opens or folds what is under it, ▾ open and ▸ folded; `look` is its indent or band. */
function Fold({ open, toggle, look, children }: { open: boolean; toggle: () => void; look: string; children: ReactNode }) {
  return (
    <button type="button" aria-expanded={open} onClick={toggle} className={`${ROW} ${look} text-soft`}>
      <span aria-hidden="true" className="w-2.5">{open ? openGlyph : foldedGlyph}</span>
      {children}
    </button>
  );
}

/** The sections, the open entry's unfolded; Tactics' formation entries in two folds of their own
 *  (S23.7), each where the admin put it among Tactics' entries (S23.21). */
function SectionTree({ sections, opened, reveal }: { sections: readonly GuideSection[]; opened: EntryKey | null; reveal: () => void }) {
  const openPlace = opened === null ? undefined : placeOf(sections, opened);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => {
    const open = new Set<string>();
    if (openPlace !== undefined) open.add(openPlace.section.sectionId);
    if (openPlace !== undefined && "formation" in openPlace.entry) open.add(openPlace.entry.formation.kind);
    return open;
  });
  const toggle = (fold: string) => () =>
    setUnfolded((was) => {
      const next = new Set(was);
      if (!next.delete(fold)) next.add(fold);
      return next;
    });
  const entryLink = (entry: Entry, indent: string) => (
    <EntryLink key={JSON.stringify(keyOf(entry))} entry={keyOf(entry)} opened={opened} indent={indent} reveal={reveal}>
      {entry.title}
    </EntryLink>
  );
  const formationFold = ({ kind, entries }: Block) => (
    <div key={kind}>
      <Fold open={unfolded.has(kind)} toggle={toggle(kind)} look="pl-8">
        {(kind === "preset" ? presetsFoldWords : classicsFoldWords)(entries.length)}
      </Fold>
      {unfolded.has(kind) && entries.map((entry) => entryLink(entry, "pl-16"))}
    </div>
  );
  return (
    <div>
      {sections.map((section) => (
        <div key={section.sectionId}>
          <Fold open={unfolded.has(section.sectionId)} toggle={toggle(section.sectionId)} look={SECTION_BAND}>
            {section.title}
          </Fold>
          {unfolded.has(section.sectionId) && (
            <>{rowsOf(section.entries).map((row) => ("kind" in row ? formationFold(row) : entryLink(row.entry, "pl-12")))}</>
          )}
        </div>
      ))}
    </div>
  );
}

/** The entries a search found, in place of the sections, each under its section's name: those whose
 *  title holds it at the start of a word first, then those whose text does (S23.10, S23.20); a
 *  role's name finds the entry that lists the roles. The first opens by itself, once a term, so one he picks
 *  after stays open. */
function SearchHits({ seam, sections, term, opened, reveal }: { seam: GuideSeam; sections: readonly GuideSection[]; term: string; opened: EntryKey | null; reveal: () => void }) {
  const textHits = seam.useTextHits(term);
  const byTitle = placesIn(sections).filter((place) => holdsAtWordStart(place.entry.title, term));
  const namesRole = SLOT_POSITIONS.some((position) => DEFAULT_ROLES[position].some(({ name }) => holdsAtWordStart(name, term)));
  const byRole = namesRole ? placesIn(sections).filter((place) => listsRoles(place.entry)) : [];
  const byText = (textHits?.entries ?? []).flatMap((key) => placeOf(sections, key) ?? []);
  const hits = [...new Map([...byTitle, ...byRole, ...byText].map((place) => [place.entry, place])).values()];
  const navigate = useNavigate();
  const openedFor = useRef<string | null>(null);
  const first = hits[0]?.entry;
  useEffect(() => {
    if (first === undefined || openedFor.current === term) return;
    openedFor.current = term;
    // In place of the entry before, so Back leaves the Guide's search rather than walking its letters.
    void navigate({ to: GUIDE_PATH, search: guideSearchFor(keyOf(first)), replace: true, resetScroll: false });
  }, [first, term, navigate]);
  return (
    <div>
      <p role="status" className="px-3 pb-1 text-muted">
        {textHits === undefined ? searchingWords : hits.length === 0 ? noHitsWords : hitsWords(hits.length, textHits.more)}
      </p>
      {hits.map(({ section, entry }) => {
        const key = keyOf(entry);
        return (
          <EntryLink key={JSON.stringify(key)} entry={key} opened={opened} indent="py-1 pl-8" reveal={reveal}>
            <span>
              <span className="block text-muted">{section.title}</span>
              {entry.title}
            </span>
          </EntryLink>
        );
      })}
    </div>
  );
}

/** The open entry: its section and title on the plate, then its plain text, a paragraph to each
 *  blank line (S23.9), and the roles under the entry on them. An address naming no entry in the list says it has gone. */
function OpenEntry({ seam, place, entry, leagueId }: { seam: GuideSeam; place: Place | undefined; entry: EntryKey; leagueId: string | null }) {
  const text = seam.useEntryText(entry);
  const paragraphs = text?.split(/\n\s*\n/) ?? [];
  // A closing line that points to a league page ends the roles entry, under its list (approved/guide).
  const above = LEAGUE_PAGE_NAMED.test(paragraphs.at(-1) ?? "") ? paragraphs.slice(0, -1) : paragraphs;
  const title =
    place === undefined ? (
      GUIDE_TITLE
    ) : (
      <>
        <span className="font-normal text-soft">{place.section.title}</span> <span aria-hidden="true">{pathGlyph}</span> {place.entry.title}
      </>
    );
  return (
    <Panel title={title}>
      {place === undefined || text === null ? (
        <PanelNote>{goneWords}</PanelNote>
      ) : text === undefined ? (
        <Loading className="p-3">{loadingGuideWords}</Loading>
      ) : (
        <div className="flex max-w-3xl flex-col gap-3 p-3">
          <Paragraphs paragraphs={listsRoles(place.entry) ? above : paragraphs} leagueId={leagueId} />
          {listsRoles(place.entry) && (
            <>
              <RoleList />
              <Paragraphs paragraphs={paragraphs.slice(above.length)} leagueId={leagueId} />
            </>
          )}
        </div>
      )}
    </Panel>
  );
}

/** An entry's paragraphs, their named league pages linked. */
function Paragraphs({ paragraphs, leagueId }: { paragraphs: readonly string[]; leagueId: string | null }) {
  return paragraphs.map((paragraph, index) => (
    <p key={index} className="whitespace-pre-line">
      <LinkedText text={paragraph} leagueId={leagueId} />
    </p>
  ));
}

/** Every role by the position it's played in: what he does in it, and what it rewards and costs
 *  (approved/guide; S23.5), from the held roles, so the list never falls behind them. */
function RoleList() {
  return SLOT_POSITIONS.map((position) => (
    <section key={position}>
      <h3 className="font-semibold">{POSITION_NAMES[position]}</h3>
      <dl>
        {DEFAULT_ROLES[position].map((role) => (
          <div key={role.key} className="border-b border-panel-rule py-1 lg:flex">
            <dt className="shrink-0 font-semibold lg:w-1/4">{role.name}</dt>
            <dd>
              {role.description} {roleStatsWords(role)}. {needsBackThree(role.key) && backThreeOnlyWords}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  ));
}

/** A page named in square brackets, "[Rules]". */
const LEAGUE_PAGE_NAMED = /\[([^\]\n]+)\]/;

/** An entry's text with each league page it names in square brackets, "[Rules]", a link to that page
 *  of `leagueId`, or the bare name when there is no league; a name that isn't a league page stays as
 *  written (S23.18). */
function LinkedText({ text, leagueId }: { text: string; leagueId: string | null }) {
  return text.split(LEAGUE_PAGE_NAMED).map((part, index) => {
    if (index % 2 === 0) return part;
    const pathOf = LEAGUE_PAGE_LINKS[part];
    if (pathOf === undefined) return `[${part}]`;
    if (leagueId === null) return part;
    return (
      <Link key={index} {...pathOf(leagueId)}>
        {part}
      </Link>
    );
  });
}
