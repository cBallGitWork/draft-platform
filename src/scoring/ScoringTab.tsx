import { useMemo, useState } from "react";
import { useMinute } from "../shared/useMinute";
import { Loading, PAGE_STACK, Panel, PANEL_FACT_ROW } from "../ui/Panel";
import { SectionTabButtons } from "../ui/SectionTabs";
import { TickBox } from "../ui/TickBox";
import { changesBetween, Editor } from "./Editor";
import { AnnouncePanel, LabPanel, VersionsPanel } from "./Patches";
import type { ScoringSeam, ScoringVersion, ScoringView } from "./seam";
import {
  columnWords,
  draftSavedWords,
  draftTabWords,
  editorTabsLabel,
  FIRST_SET_FROM,
  firstSetWords,
  inForceLabel,
  inForceWords,
  liveTabWords,
  loadingWords,
  lockedWords,
  savedAtWords,
  savedWords,
  saveDraftWords,
  saveFixWords,
  saveLiveAsked,
  wholePointsWords,
  yesNoWords,
  THIS_SET_TITLE,
} from "./words";

/** The admin dashboard's Scoring tab (spec/14 The rules editor, `S14.35`;
 *  docs/design/approved/admin-scoring): the rules editor, saved together for every league from the
 *  gameweek the server gives. Only the admin reaches it. */
export function ScoringTab({ seam }: { seam: ScoringSeam }) {
  const view = seam.useScoring();
  return <div className={PAGE_STACK}>{view === undefined ? <Loading>{loadingWords}</Loading> : <AdminsEditor seam={seam} view={view} />}</div>;
}

type EditorTab = "live" | "draft";
const EDITOR_TABS: readonly EditorTab[] = ["live", "draft"];
const TAB_WORDS: Record<EditorTab, string> = { live: liveTabWords, draft: draftTabWords };

/** The admin's editor (Craig, 6 Nov 2026, on #368): Live, its values saved as a fix at once, and the
 *  changes not announced yet, the whole set saved as a draft and announced from a gameweek. */
function AdminsEditor({ seam, view }: { seam: ScoringSeam; view: ScoringView }) {
  const [tab, setTab] = useState<EditorTab>("live");
  const now = useMinute();
  // Versions take effect in order, so only the latest can be waiting (a patch announced).
  const inForce = view.versions.findLast((version) => version.takesEffectAt <= now);
  const latest = view.versions.at(-1);
  const coming = latest !== undefined && latest.takesEffectAt > now ? latest : undefined;
  return (
    <>
      <SectionTabButtons
        label={editorTabsLabel}
        tabs={EDITOR_TABS}
        words={TAB_WORDS}
        asides={{ live: inForce?.name, draft: view.draft === null ? undefined : savedAtWords(view.draft.savedAt) }}
        chosen={tab}
        choose={setTab}
      />
      {tab === "live" ? <LiveEditor key={coming?.id} seam={seam} view={view} inForce={inForce} coming={coming} /> : <DraftEditor seam={seam} view={view} coming={coming} />}
    </>
  );
}

type Versions = { inForce: ScoringVersion | undefined; coming: ScoringVersion | undefined };

/** The set in force, its values changed by a fix; read only while a patch waits, as no fix is taken
 *  until it lands (convex/scoring/siteScoring.ts, `fixWhileWaiting`). */
function LiveEditor({ seam, view, inForce, coming }: { seam: ScoringSeam; view: ScoringView } & Versions) {
  const live = coming === undefined ? view : { ...view, part: view.inForce };
  const facts = [
    [inForceLabel, inForceWords(inForce?.name ?? firstSetWords, inForce?.fromGameweek ?? FIRST_SET_FROM)],
    [wholePointsWords, yesNoWords(live.part.wholePointsOnly)],
  ];
  return (
    <Editor
      view={live}
      save={seam.save}
      valuesOnly
      readOnly={coming && <p className="px-3 py-2">{lockedWords(coming.name, coming.fromGameweek)}</p>}
      compared={coming === undefined ? { set: live.part, head: columnWords.was, marked: false } : undefined}
      bar={{ savedWords, saveLabel: saveFixWords, asked: saveLiveAsked }}
      aside={() => (
        <>
          <Panel title={THIS_SET_TITLE}>
            <dl>
              {facts.map(([label, value]) => (
                <div key={label} className={PANEL_FACT_ROW}>
                  <dt className="grow text-soft">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <VersionsPanel view={view} coming={coming} withdraw={seam.withdraw} />
        </>
      )}
    />
  );
}

/** The changes not announced yet: the saved draft, or the latest set while there's none, saved over
 *  the draft it was opened on; then announcing what was saved, and testing it on past seasons. */
function DraftEditor({ seam, view, coming }: { seam: ScoringSeam; view: ScoringView; coming: ScoringVersion | undefined }) {
  const savedAt = view.draft?.savedAt ?? null;
  // Kept while neither changes, as rulesEdits.ts tells a draft overtaken by its revision changing.
  const revision = useMemo(() => ({ site: view.revision, savedAt }), [view.revision, savedAt]);
  const draftView = { part: view.draft?.part ?? view.part, revision, changesFrom: view.changesFrom };
  return (
    <Editor
      view={draftView}
      save={(part, from) => seam.saveDraft(part, from.site, from.savedAt)}
      compared={{ set: view.part, head: columnWords.live, marked: true }}
      // Said only while the draft it saved is the one held, so not once that is announced.
      bar={{ savedWords: (saved) => (saved === savedAt ? draftSavedWords : null), saveLabel: saveDraftWords, appliesFrom: false }}
      aside={({ draft, edited, edit }) => (
        <>
          <AnnouncePanel announce={seam.announce} saved={savedAt} edited={edited} changes={changesBetween(view.part, draft)} gameweeks={view.patchGameweeks} versions={view.versions} />
          <Panel title={THIS_SET_TITLE}>
            <div className="px-3">
              <TickBox checked={draft.wholePointsOnly} onChange={(on) => edit({ ...draft, wholePointsOnly: on })}>
                {wholePointsWords}
              </TickBox>
            </div>
          </Panel>
          <VersionsPanel view={view} coming={coming} withdraw={seam.withdraw} />
        </>
      )}
      below={({ edited }) => <LabPanel runLab={seam.runLab} savedAt={edited ? null : savedAt} />}
    />
  );
}
