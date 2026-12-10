import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { LEAGUE_DESK, LEAGUE_DESK_MAIN } from "../leagues/LeagueLinks";
import { foldedGlyph, openGlyph } from "../shared/controls/words";
import { Loading, PageSection, Panel, PanelNote } from "../ui/Panel";
import { entryOf, GUIDE_PATH, guideSearchFor, keyOf, LEAGUE_PAGE_LINKS, type GuideSearch } from "./paths";
import type { EntryKey, GuideSection, GuideSeam } from "./seam";
import {
  classicsFoldWords,
  emptyGuideWords,
  GUIDE_TITLE,
  goneWords,
  hitsWords,
  loadingWords,
  noHitsWords,
  pathGlyph,
  presetsFoldWords,
  searchingWords,
  searchPlaceholder,
  sectionsTitle,
} from "./words";

// The Guide (spec/23; docs/design/approved/guide): sections down the left under a search box, the
// open entry on the right, each entry at an address of its own (S23.10).

type Entry = GuideSection["entries"][number];
/** An entry and the section it is in. */
type Place = { section: GuideSection; entry: Entry };

const sameEntry = (a: EntryKey, b: EntryKey) =>
  "entryId" in a ? "entryId" in b && a.entryId === b.entryId : "formation" in b && a.formation.kind === b.formation.kind && a.formation.name === b.formation.name;
const placesIn = (sections: readonly GuideSection[]): Place[] => sections.flatMap((section) => section.entries.map((entry) => ({ section, entry })));
const placeOf = (sections: readonly GuideSection[], key: EntryKey) => placesIn(sections).find((place) => sameEntry(keyOf(place.entry), key));

const ROW = "flex min-h-tap w-full items-center gap-2 border-b border-panel-rule px-3 text-align-inherit lg:min-h-row";
const ENTRY_ROW = `${ROW} aria-[current=page]:shadow-current-edge`;

/** The Guide, the entry the address names open, else the first; its league links go to `leagueId`'s
 *  pages, the reader's current league, none when they are in no league (S23.18). */
export function GuidePage({ seam, search, leagueId }: { seam: GuideSeam; search: GuideSearch; leagueId: string | null }) {
  const sections = seam.useSections();
  const [term, setTerm] = useState("");
  if (sections === undefined) return <Loading className="p-2">{loadingWords}</Loading>;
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
              className="text-box w-full"
            />
          </div>
          {term.trim() === "" ? (
            <SectionTree sections={sections} opened={opened} />
          ) : (
            <SearchHits seam={seam} sections={sections} term={term.trim()} opened={opened} />
          )}
        </Panel>
        {opened === null ? (
          <Panel title={GUIDE_TITLE} className={LEAGUE_DESK_MAIN}>
            <PanelNote>{emptyGuideWords}</PanelNote>
          </Panel>
        ) : (
          <OpenEntry key={JSON.stringify(opened)} seam={seam} place={placeOf(sections, opened)} entry={opened} leagueId={leagueId} />
        )}
      </div>
    </PageSection>
  );
}

/** A link opening `entry`, marked while it is open. */
function EntryLink({ entry, opened, indent, children }: { entry: EntryKey; opened: EntryKey | null; indent: string; children: ReactNode }) {
  const current = opened !== null && sameEntry(entry, opened);
  return (
    <Link to={GUIDE_PATH} search={guideSearchFor(entry)} aria-current={current ? "page" : undefined} className={`${ENTRY_ROW} ${indent} ${current ? "font-semibold" : ""}`}>
      {children}
    </Link>
  );
}

/** A row that opens or folds what is under it, ▾ open and ▸ folded. */
function Fold({ open, toggle, indent, children }: { open: boolean; toggle: () => void; indent: string; children: ReactNode }) {
  return (
    <button type="button" aria-expanded={open} onClick={toggle} className={`${ROW} ${indent} font-semibold`}>
      <span aria-hidden="true">{open ? openGlyph : foldedGlyph}</span>
      {children}
    </button>
  );
}

/** The sections, the open entry's unfolded; Tactics' formation entries in two folds of their own (S23.7). */
function SectionTree({ sections, opened }: { sections: readonly GuideSection[]; opened: EntryKey | null }) {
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
    <EntryLink key={JSON.stringify(keyOf(entry))} entry={keyOf(entry)} opened={opened} indent={indent}>
      {entry.title}
    </EntryLink>
  );
  const formationFold = (section: GuideSection, kind: "preset" | "classic", words: (count: number) => string) => {
    const entries = section.entries.filter((entry) => "formation" in entry && entry.formation.kind === kind);
    if (entries.length === 0) return null;
    return (
      <div key={kind}>
        <Fold open={unfolded.has(kind)} toggle={toggle(kind)} indent="pl-8">
          {words(entries.length)}
        </Fold>
        {unfolded.has(kind) && entries.map((entry) => entryLink(entry, "pl-14"))}
      </div>
    );
  };
  return (
    <div>
      {sections.map((section) => (
        <div key={section.sectionId}>
          <Fold open={unfolded.has(section.sectionId)} toggle={toggle(section.sectionId)} indent="">
            {section.title}
          </Fold>
          {unfolded.has(section.sectionId) && (
            <>
              {section.entries.filter((entry) => "entryId" in entry).map((entry) => entryLink(entry, "pl-8"))}
              {formationFold(section, "preset", presetsFoldWords)}
              {formationFold(section, "classic", classicsFoldWords)}
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/** The entries a search found, in place of the sections, each under its section's name: those whose
 *  title holds it first, then those whose text does (S23.10). */
function SearchHits({ seam, sections, term, opened }: { seam: GuideSeam; sections: readonly GuideSection[]; term: string; opened: EntryKey | null }) {
  const textHits = seam.useTextHits(term);
  const byTitle = placesIn(sections).filter((place) => place.entry.title.toLowerCase().includes(term.toLowerCase()));
  const byText = (textHits?.entries ?? []).flatMap((key) => placeOf(sections, key) ?? []);
  const hits = [...byTitle, ...byText.filter((place) => !byTitle.some((each) => each.entry === place.entry))];
  return (
    <div>
      <p role="status" className="px-3 pb-1 text-muted">
        {textHits === undefined ? searchingWords : hits.length === 0 ? noHitsWords : hitsWords(hits.length, textHits.more)}
      </p>
      {hits.map(({ section, entry }) => {
        const key = keyOf(entry);
        return (
          <EntryLink key={JSON.stringify(key)} entry={key} opened={opened} indent="flex-col items-start py-1 pl-8">
            <span className="text-muted">{section.title}</span>
            <span>{entry.title}</span>
          </EntryLink>
        );
      })}
    </div>
  );
}

/** The open entry: its section and title on the plate, then its plain text, a paragraph to each
 *  blank line (S23.9). An address naming no entry in the list says it has gone. */
function OpenEntry({ seam, place, entry, leagueId }: { seam: GuideSeam; place: Place | undefined; entry: EntryKey; leagueId: string | null }) {
  const text = seam.useEntryText(entry);
  const title =
    place === undefined ? (
      GUIDE_TITLE
    ) : (
      <>
        <span className="font-normal text-soft">{place.section.title}</span> <span aria-hidden="true">{pathGlyph}</span> {place.entry.title}
      </>
    );
  return (
    <Panel title={title} className={LEAGUE_DESK_MAIN}>
      {place === undefined || text === null ? (
        <PanelNote>{goneWords}</PanelNote>
      ) : text === undefined ? (
        <Loading className="p-3">{loadingWords}</Loading>
      ) : (
        <div className="flex max-w-3xl flex-col gap-3 p-3">
          {text.split(/\n\s*\n/).map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              <LinkedText text={paragraph} leagueId={leagueId} />
            </p>
          ))}
        </div>
      )}
    </Panel>
  );
}

/** An entry's text with each league page it names in square brackets, "[Rules]", a link to that page
 *  of `leagueId`, or the bare name when there is no league; a name that isn't a league page stays as
 *  written (S23.18). */
function LinkedText({ text, leagueId }: { text: string; leagueId: string | null }) {
  return text.split(/\[([^\]\n]+)\]/).map((part, index) => {
    if (index % 2 === 0) return part;
    const pathOf = LEAGUE_PAGE_LINKS[part];
    if (pathOf === undefined) return `[${part}]`;
    if (leagueId === null) return part;
    return (
      <Link key={index} to={pathOf(leagueId)}>
        {part}
      </Link>
    );
  });
}
