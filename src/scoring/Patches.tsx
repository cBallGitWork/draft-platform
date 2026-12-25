import { useState } from "react";
import { PATCH_NOTES_PATH, versionAnchor } from "../patches/paths";
import { KIND_WORDS } from "../patches/words";
import { PickButton, PickRow } from "../ui/PickRow";
import { dayWords, gameweekShort } from "../shared/when/words";
import { useChange } from "../shared/useChange";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { ColumnHeads } from "../ui/ColumnHeads";
import { ConfirmButton } from "../ui/ConfirmButton";
import { Loading, Panel, PANEL_FACT_ROW, PanelNote, Problem, Status } from "../ui/Panel";
import type { LabReport } from "../../convex/balanceLab/labReportShape";
import { LabReportView } from "../patches/LabReport";
import { labTitle, PATCH_NOTES_TITLE } from "../patches/words";
import { MoreLink } from "../ui/MoreLink";
import { Changes, changesBetween } from "./Editor";
import type { ScoringSeam, PatchGameweek, ScoringVersion, ScoringView } from "./seam";
import {
  announceGameweekLabel,
  announceGameweekWords,
  announcedWords,
  announceWords,
  comingWords,
  effectWords,
  FIRST_SET_FROM,
  firstSetWords,
  noAnnounceGameweekWords,
  openVersionLabel,
  ranBeforeWords,
  ranWords,
  runLabWords,
  runningLabWords,
  saveDraftFirstWords,
  saveDraftToRunLabWords,
  takesEffectLabel,
  versionChangesLabel,
  versionColumns,
  versionsTitle,
  withdrawAsked,
  withdrawWords,
} from "./words";

// The admin's patches in the rules editor (spec/14, Changes and corrections; Craig, 6 Nov 2026, on
// #368): announcing the draft patch from a gameweek, and the versions list, where the coming patch
// can be withdrawn.

const ANNOUNCE_GAMEWEEK_ID = "patch-gameweek";

/** The draft patch's changes from the live set, a line each, the gameweek it takes effect from,
 *  among those the server offers, and Announce, for the draft saved at `saved`, null for none, once nothing is `edited` since.
 *  The patch it announced is named while the site's `versions` hold it, so not once withdrawn. */
export function AnnouncePanel({
  announce,
  saved,
  edited,
  changes,
  gameweeks,
  versions,
}: {
  announce: ScoringSeam["announce"];
  saved: number | null;
  edited: boolean;
  changes: readonly string[];
  gameweeks: readonly PatchGameweek[];
  versions: readonly ScoringVersion[];
}) {
  const savedAt = edited ? null : saved;
  const [gameweek, pick] = useChoiceAmong(gameweeks.map((each) => each.gameweek));
  const [announcedName, setAnnouncedName] = useState<string | null>(null);
  const announced = versions.find((version) => version.name === announcedName);
  const { busy, problem, run } = useChange();
  const chosen = gameweeks.find((each) => each.gameweek === gameweek);

  async function announceIt(draftSavedAt: number, takesEffectAt: number) {
    let made: string | null = null;
    await run(
      () => announce(draftSavedAt, takesEffectAt),
      (answer) => {
        made = answer.name;
      },
    );
    setAnnouncedName(made);
  }

  return (
    <Panel title={announceWords}>
      <Changes lines={changes} />
      {chosen === undefined ? (
        <PanelNote>{noAnnounceGameweekWords}</PanelNote>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
          <label htmlFor={ANNOUNCE_GAMEWEEK_ID} className="text-soft">
            {announceGameweekLabel}
          </label>
          <select id={ANNOUNCE_GAMEWEEK_ID} value={chosen.gameweek} onChange={(event) => pick(Number(event.target.value))} className="text-box min-w-0 grow">
            {gameweeks.map((each) => (
              <option key={each.gameweek} value={each.gameweek}>
                {announceGameweekWords(each.gameweek, each.takesEffectAt)}
              </option>
            ))}
          </select>
          <span className="flex grow justify-end">
            <button
              type="button"
              disabled={savedAt === null || busy}
              onClick={() => savedAt !== null && void announceIt(savedAt, chosen.takesEffectAt)}
              className={savedAt === null ? "action-idle" : "action"}
            >
              {announceWords}
            </button>
          </span>
        </div>
      )}
      {savedAt === null && (edited || announced === undefined) && <PanelNote edge="b">{saveDraftFirstWords}</PanelNote>}
      <Status words={announced === undefined ? null : announcedWords(announced.name, announced.fromGameweek)} className="px-3 pb-2" />
      <Problem problem={problem} />
    </Panel>
  );
}

/** Under the editor: the rule balance lab (spec/14; #843), run when the admin presses its button on
 *  the draft saved at `savedAt`, never on a save; null while there's none saved, or the draft is
 *  edited since. Its report stays, marked as run before the latest changes once there are some; it
 *  is saved nowhere. */
export function LabPanel({ runLab, savedAt }: { runLab: ScoringSeam["runLab"]; savedAt: number | null }) {
  const [ran, setRan] = useState<{ savedAt: number; at: number; report: LabReport } | null>(null);
  const { busy, problem, run } = useChange();

  function runIt(draftSavedAt: number) {
    void run(
      () => runLab(draftSavedAt),
      (report) => setRan({ savedAt: draftSavedAt, at: Date.now(), report }),
    );
  }
  const button = (
    <button type="button" disabled={savedAt === null || busy} onClick={() => savedAt !== null && runIt(savedAt)} className={savedAt === null ? "action-idle" : "secondary-action"}>
      {runLabWords}
    </button>
  );
  const upToDate = ran !== null && ran.savedAt === savedAt;

  return (
    <Panel title={labTitle} aside={ran && <span className={upToDate ? "text-soft" : "text-event"}>{upToDate ? ranWords(ran.at) : ranBeforeWords(ran.at)}</span>}>
      {ran && !busy ? (
        <LabReportView report={ran.report} action={button} />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2 p-3">
          {savedAt === null && <span className="grow text-muted">{saveDraftToRunLabWords}</span>}
          {busy && <Loading className="grow">{runningLabWords}</Loading>}
          {button}
        </div>
      )}
      <Problem problem={problem} />
    </Panel>
  );
}

const versionCell = "px-3 text-left";

/** Every version of the site's scoring, newest first, down to the set the season began on: its name,
 *  patch or fix, announced on, the gameweek it takes effect from, and the one still to come marked.
 *  The picked one opens in the panel under them, the coming one to begin with. */
export function VersionsPanel({ view, coming, withdraw }: { view: ScoringView; coming: ScoringVersion | undefined; withdraw: ScoringSeam["withdraw"] }) {
  const { versions } = view;
  const [picked, pick] = useState<ScoringVersion["id"] | null>(null);
  const open = versions.find(({ id }) => id === picked) ?? coming ?? versions.at(-1);
  return (
    <>
      <Panel title={versionsTitle}>
        <table aria-label={versionsTitle} className="w-full border-collapse">
          <ColumnHeads columns={versionColumns} classOf={() => versionCell} />
          <tbody>
            {versions.toReversed().map((version) => (
              <PickRow key={version.id} picked={version === open}>
                <th scope="row" className={`${versionCell} font-semibold`}>
                  <PickButton picked={version === open} label={openVersionLabel(version.name)} onPick={() => pick(version.id)}>
                    {version.name}
                  </PickButton>
                </th>
                <td className={`${versionCell} text-soft`}>{KIND_WORDS[version.kind]}</td>
                <td className={`${versionCell} text-soft`}>{dayWords(version.announcedAt)}</td>
                <td className={versionCell}>
                  {gameweekShort(version.fromGameweek)}
                  {version === coming && <span className="ml-2 bg-soft px-1 font-semibold text-ground">{comingWords}</span>}
                </td>
              </PickRow>
            ))}
            <tr className="h-row border-t border-panel-rule">
              <th scope="row" colSpan={3} className={`${versionCell} font-semibold`}>
                {firstSetWords}
              </th>
              <td className={versionCell}>{gameweekShort(FIRST_SET_FROM)}</td>
            </tr>
          </tbody>
        </table>
      </Panel>
      {open && <PickedVersion key={open.id} version={open} changes={open === coming ? changesBetween(view.inForce, view.part) : []} withdraw={open === coming ? withdraw : undefined} />}
    </>
  );
}

/** The picked version: when it takes effect, what it changes while it is still to come, its notes,
 *  and, until it lands, Withdraw, which asks first. */
function PickedVersion({ version, changes, withdraw }: { version: ScoringVersion; changes: readonly string[]; withdraw?: ScoringSeam["withdraw"] }) {
  const { busy, problem, run } = useChange();
  return (
    <Panel title={version.name}>
      <p className={PANEL_FACT_ROW}>
        <span className="grow text-soft">{withdraw === undefined ? versionColumns.fromGameweek.short : takesEffectLabel}</span> {effectWords(version.fromGameweek, version.takesEffectAt)}
      </p>
      {changes.length > 0 && (
        <div className={PANEL_FACT_ROW}>
          <span className="grow text-soft">{versionChangesLabel}</span>
          <ul className="text-right">
            {changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <MoreLink to={PATCH_NOTES_PATH} hash={versionAnchor(version.name)}>
          {PATCH_NOTES_TITLE}
        </MoreLink>
        {withdraw && <ConfirmButton label={withdrawWords} asked={withdrawAsked(version.name)} disabled={busy} onYes={() => void run(() => withdraw(version.id))} className="danger-action" />}
      </div>
      <Problem problem={problem} />
    </Panel>
  );
}
