import { useMemo, useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { categoryName } from "../../convex/scoring/categories";
import type { Priced } from "../../convex/scoring/priced";
import type { OwnStat } from "../../convex/scoring/scoringSet";
import { STAT_CATALOGUE } from "../../convex/scoring/statCatalogueList";
import { Loading, PAGE_STACK, PageSection, Panel, PanelNote } from "../ui/Panel";
import { LeagueHeading } from "../leagues/LeagueLinks";
import { PatchNotesLink } from "../patches/PatchBanner";
import { sectionTabClasses } from "../ui/SectionTabs";
import { useRulesEdits, type RulesView } from "../rules/rulesEdits";
import { SaveBar } from "../rules/SaveBar";
import { BoxRefusalContext } from "../rules/blank";
import { TickBox } from "../ui/TickBox";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { CategoryEditor } from "./CategoryEditor";
import { firstBlankRule, newRule, rulePricing, valueAt, withOwnStat, type OwnStatMade, type PerCount, type Rule, type Scoring } from "./editing";
import { OwnStatMaker } from "./OwnStatMaker";
import { AnnounceBar, LabPanel, VersionsPanel } from "./Patches";
import type { ScoringSeam, ScoringView } from "./seam";
import {
  addCategoryLabel,
  addCategoryWords,
  addWords,
  allScoredWords,
  bandsWords,
  blankBoxWords,
  categoriesLabel,
  draftSavedWords,
  draftTabWords,
  editorTabsLabel,
  liveTabWords,
  saveDraftWords,
  fractionsReadWords,
  loadingWords,
  perCountSummary,
  pointsWords,
  pricingWords,
  readOnlyWords,
  savedWords,
  SCORING_TITLE,
  wholePointsReadWords,
  wholePointsWords,
} from "./words";

const ADD_CATEGORY_ID = "category-to-add";

/** Player scoring (spec/14, Who owns it; #30, #354): the site's scoring categories in full names,
 *  each opened beside the list, read only by everyone in the league, the admin too: he edits them on
 *  his dashboard's Scoring tab (`S14.35`). It shows the set in force, never a waiting patch's (`S14.28`). */
export function ScoringPage({ league, seam }: { league: LeagueSummary; seam: ScoringSeam }) {
  const view = seam.useScoring();
  return (
    <div className={PAGE_STACK}>
      <PageSection title={SCORING_TITLE} aside={<PatchNotesLink />} className="bg-panel">
        <LeagueHeading name={league.name} />
      </PageSection>
      {view === undefined ? <Loading>{loadingWords}</Loading> : <Editor view={{ ...view, part: view.inForce }} save={seam.save} readOnly />}
    </div>
  );
}

/** The admin dashboard's Scoring tab (spec/14 The rules editor, `S14.35`;
 *  docs/design/approved/admin-scoring): the rules editor, saved together for every league from the
 *  gameweek the server gives, under the dashboard's `header`. */
export function ScoringTab({ seam, header }: { seam: ScoringSeam; header: ReactNode }) {
  const view = seam.useScoring();
  return (
    <div className={PAGE_STACK}>
      {header}
      {view === undefined ? <Loading>{loadingWords}</Loading> : view.canEdit ? <AdminsEditor seam={seam} view={view} /> : <Editor view={view} save={seam.save} readOnly />}
    </div>
  );
}

type EditorTab = "live" | "draft";
const EDITOR_TABS: readonly EditorTab[] = ["live", "draft"];
const TAB_WORDS: Record<EditorTab, string> = { live: liveTabWords, draft: draftTabWords };

/** The admin's editor (Craig, 6 Nov 2026, on #368): two tabs, Live, saved as a fix at once, and
 *  Draft patch, the same table saved as a draft and announced from a gameweek; then every version. */
function AdminsEditor({ seam, view }: { seam: ScoringSeam; view: ScoringView }) {
  const [tab, setTab] = useState<EditorTab>("live");
  return (
    <>
      <div role="group" aria-label={editorTabsLabel} className="flex flex-wrap bg-panel shadow-panel-top">
        {EDITOR_TABS.map((each) => (
          <button key={each} type="button" aria-pressed={tab === each} data-status={tab === each ? "active" : undefined} onClick={() => setTab(each)} className={sectionTabClasses}>
            {TAB_WORDS[each]}
          </button>
        ))}
      </div>
      {tab === "live" ? <Editor key="live" view={view} save={seam.save} removes={false} /> : <DraftEditor key="draft" seam={seam} view={view} />}
      <VersionsPanel versions={view.versions} withdraw={seam.withdraw} />
    </>
  );
}

/** The draft patch's editor: the saved draft, or the live set while there's none, saved over the
 *  draft it was opened on; then announcing what was saved. */
function DraftEditor({ seam, view }: { seam: ScoringSeam; view: ScoringView }) {
  const savedAt = view.draft?.savedAt ?? null;
  // Kept while neither changes, as rulesEdits.ts tells a draft overtaken by its revision changing.
  const revision = useMemo(() => ({ site: view.revision, savedAt }), [view.revision, savedAt]);
  const draftView = { part: view.draft?.part ?? view.part, revision, changesFrom: view.changesFrom };
  return (
    <Editor
      view={draftView}
      save={(part, from) => seam.saveDraft(part, from.site, from.savedAt)}
      // Said only while the draft it saved is the one held, so not once that is announced.
      bar={{ savedWords: (saved) => (saved === savedAt ? draftSavedWords : null), saveLabel: saveDraftWords, appliesFrom: false }}
      after={(edited) => (
        <>
          <AnnounceBar announce={seam.announce} saved={savedAt} edited={edited} gameweeks={view.patchGameweeks} versions={view.versions} />
          <LabPanel runLab={seam.runLab} savedAt={edited ? null : savedAt} />
        </>
      )}
    />
  );
}

/** The two panes: the categories, and the one chosen; and, unless `readOnly`, the bar that saves
 *  them with `save` (rulesEdits.ts says how the draft follows the latest set, and what a save over
 *  someone else's does), `removes` whether a category can be removed, never by a fix (spec/14
 *  `S14.34`: a category goes only by a patch), `bar` its words, and `after` what follows it, told whether the set is
 *  edited since it was read. Read only, the same panes, and a line saying who sets them. A save
 *  refused for a box left without a number opens the category it names, and says so beside the
 *  box, the cursor in it. */
function Editor<Rev>({
  view,
  save,
  readOnly = false,
  removes = true,
  bar = { savedWords },
  after,
}: {
  view: RulesView<Scoring, Rev>;
  save: (part: Scoring, revision: Rev) => Promise<number | string>;
  readOnly?: boolean;
  removes?: boolean;
  bar?: { savedWords: (saved: number) => string | null; saveLabel?: string; appliesFrom?: boolean };
  after?: (edited: boolean) => ReactNode;
}) {
  const [picked, choose] = useState(0);
  const rulesEdits = useRulesEdits(view, save, blankBoxRefusal, (refusedSet) => choose(firstBlankRule(refusedSet)));
  const { draft, edit } = rulesEdits;
  const nameOf = (stat: string) => categoryName(stat, draft.ownStats);
  // The last, once removing or discarding leaves fewer than the one picked.
  const chosen = Math.max(0, Math.min(picked, draft.rules.length - 1));
  const rule = draft.rules[chosen] as Rule | undefined;

  const setRule = (index: number, changed: Rule) => edit({ ...draft, rules: draft.rules.map((each, at) => (at === index ? changed : each)) });
  function remove(index: number) {
    edit({ ...draft, rules: draft.rules.filter((_, at) => at !== index) });
  }
  function add(stat: string) {
    edit({ ...draft, rules: [...draft.rules, newRule(stat)] });
    choose(draft.rules.length);
  }
  function make(made: OwnStatMade) {
    edit(withOwnStat(draft, made));
    choose(draft.rules.length);
  }

  return (
    <div ref={rulesEdits.area} className="flex flex-col gap-2 lg:flex-row lg:items-start">
      <Panel title={categoriesLabel} className="lg:shrink-0 lg:basis-categories">
        <ul aria-label={categoriesLabel}>
          {draft.rules.map((each, index) => (
            <li key={index} className="border-b border-panel-rule">
              <button
                type="button"
                aria-current={index === chosen || undefined}
                onClick={() => choose(index)}
                className="flex min-h-tap w-full items-center justify-between gap-2 px-3 text-left text-lead hover:bg-stepper aria-current:bg-stepper aria-current:font-semibold aria-current:shadow-current-edge"
              >
                <span>{nameOf(each.stat)}</span>
                <Summary rule={each} />
              </button>
            </li>
          ))}
        </ul>
        {!readOnly && (
          <>
            <AddCategory ruled={draft.rules.map((each) => each.stat)} ownStats={draft.ownStats ?? []} onAdd={add} />
            <OwnStatMaker onMake={make} />
          </>
        )}
      </Panel>
      <div className="flex min-w-0 grow flex-col gap-2">
        {rule && (
          <BoxRefusalContext value={rulesEdits.boxRefusal}>
            <CategoryEditor key={chosen} name={nameOf(rule.stat)} rule={rule} readOnly={readOnly} onChange={(changed) => setRule(chosen, changed)} onRemove={removes ? () => remove(chosen) : undefined} />
          </BoxRefusalContext>
        )}
        {readOnly ? (
          <div className="bg-panel px-3 py-2">
            <p>{draft.wholePointsOnly ? wholePointsReadWords : fractionsReadWords}</p>
            <p className="text-muted">{readOnlyWords}</p>
          </div>
        ) : (
          <>
            <SaveBar draft={rulesEdits} {...bar}>
              <TickBox checked={draft.wholePointsOnly} onChange={(on) => edit({ ...draft, wholePointsOnly: on })}>
                {wholePointsWords}
              </TickBox>
            </SaveBar>
            {after?.(!rulesEdits.unchanged)}
          </>
        )}
      </div>
    </div>
  );
}

/** Why a set holding a box left without a number isn't sent: the server would refuse it as data
 *  of the wrong shape, never with a reason the commissioner can act on. */
function blankBoxRefusal(scoring: Scoring): string | null {
  const blank = firstBlankRule(scoring);
  return blank === -1 ? null : blankBoxWords(categoryName(scoring.rules[blank].stat, scoring.ownStats));
}

/** A category's values beside its name: the number when there's one for all, else how it's set. */
function Summary({ rule }: { rule: Rule }) {
  const pricing = rulePricing(rule);
  if (pricing !== "all") return <span className="text-derived">{pricingWords[pricing]}</span>;
  if (rule.shape === "bands") return <span className="text-derived">{bandsWords}</span>;
  const value = valueAt(rule.values as Priced<unknown>, "all");
  const words = rule.shape === "perAction" ? pointsWords(value as number) : perCountSummary(value as PerCount);
  return <span className="text-figure">{words}</span>;
}

/** "Add a category": any catalogue stat, or own stat, the set doesn't score yet, by name. An own
 *  stat whose category was removed stays in the set, so it is offered here again. */
function AddCategory({ ruled, ownStats, onAdd }: { ruled: readonly string[]; ownStats: readonly OwnStat[]; onAdd: (stat: string) => void }) {
  const [open, setOpen] = useState(false);
  const choices = [...STAT_CATALOGUE, ...ownStats].filter((entry) => !ruled.includes(entry.stat)).toSorted((one, other) => one.name.localeCompare(other.name));
  const [stat, pick] = useChoiceAmong(choices.map((entry) => entry.stat));
  if (!open) {
    return (
      <div className="p-3">
        <button type="button" onClick={() => setOpen(true)} className="secondary-action w-full justify-center">
          {addCategoryWords}
        </button>
      </div>
    );
  }
  if (stat === undefined) return <PanelNote>{allScoredWords}</PanelNote>;
  return (
    <div className="flex flex-wrap items-center gap-2 p-3">
      <label htmlFor={ADD_CATEGORY_ID} className="sr-only">
        {addCategoryLabel}
      </label>
      <select id={ADD_CATEGORY_ID} value={stat} onChange={(event) => pick(event.target.value)} className="text-box min-w-0 grow">
        {choices.map((entry) => (
          <option key={entry.stat} value={entry.stat}>
            {entry.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => {
          onAdd(stat);
          setOpen(false);
        }}
        className="secondary-action"
      >
        {addWords}
      </button>
    </div>
  );
}
