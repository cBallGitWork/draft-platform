import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { Confirm } from "../ui/Confirm";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import type { LeaguesSeam } from "./seam";
import { deletes } from "./access";
import { LEAGUES_PATH } from "./paths";
import { beingDeleted, confirmDelete, confirmDeleteWords, deleteLeagueHint, deleteLeagueWords, undoWords } from "./words";

/** Moves the keyboard to what has just replaced the button that was pressed. */
const focusOn = (shown: HTMLElement | null) => shown?.focus();

/** Delete league at the foot of Commissioner > Settings (S12.18, spec/13, Deleting;
 *  docs/design/approved/settings/1440-commissioner.png), for its commissioner and the admin; the
 *  co-commissioner has no panel. A plain confirm first; once deleted, Your leagues opens, where
 *  Undo is. */
export function DeleteLeaguePanel({ league, deleteLeague }: { league: LeagueSummary } & Pick<LeaguesSeam, "deleteLeague">) {
  const [confirming, setConfirming] = useState(false);
  const [keptIt, setKeptIt] = useState(false);
  const { busy, problem, run } = useChange();
  const navigate = useNavigate();
  if (!deletes(league)) return null;

  async function deleteIt() {
    if (await run(() => deleteLeague(league.leagueId))) await navigate({ to: LEAGUES_PATH });
  }

  return (
    <Panel title={deleteLeagueWords}>
      <div className={PANEL_BODY}>
        {confirming ? (
          <div ref={focusOn} role="alertdialog" aria-label={confirmDelete(league.name)} tabIndex={-1} className="flex flex-col gap-2">
            <Confirm
              question={confirmDelete(league.name)}
              yes={confirmDeleteWords.yes}
              no={confirmDeleteWords.no}
              busy={busy}
              onYes={() => void deleteIt()}
              onNo={() => {
                setKeptIt(true);
                setConfirming(false);
              }}
            />
          </div>
        ) : (
          <>
            <p>{deleteLeagueHint}</p>
            <button ref={keptIt ? focusOn : undefined} type="button" onClick={() => setConfirming(true)} className="secondary-action self-start">
              {deleteLeagueWords}
            </button>
          </>
        )}
        <Problem problem={problem} />
      </div>
    </Panel>
  );
}

/** A league being deleted, as a strip under "Your leagues", as its approved picture draws it: its
 *  name, when it goes, and Undo at the far end, which only its commissioner and the admin see. */
export function DeletedLeagueStrip({
  league,
  deletesAt,
  actions,
}: {
  league: LeagueSummary;
  deletesAt: number;
  actions: Pick<LeaguesSeam, "undoDeletion">;
}) {
  const { busy, problem, run } = useChange();
  return (
    <div className="rule-controls alert-strip flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <strong>{league.name}</strong> <span>{beingDeleted(deletesAt)}</span>
        </p>
        <button type="button" disabled={busy} onClick={() => void run(() => actions.undoDeletion(league.leagueId))} className="secondary-action">
          {undoWords}
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
