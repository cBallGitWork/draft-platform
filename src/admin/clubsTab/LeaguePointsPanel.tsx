import { useState, type FormEvent } from "react";
import { useChange } from "../../shared/useChange";
import { PANEL_BODY, Panel, Problem } from "../../ui/Panel";
import { FieldRow } from "../fields";
import type { AdminSeam, ClubPoints } from "../seam";
import { goBackWords, leaguePointsTitle, saveWords, setToLabel, sportmonksHasLabel, staysWords } from "./words";

// The picked club's league points on the Clubs tab (spec/18 S18.12, #3991;
// docs/design/approved/admin/1440-clubs-points.png): Sportmonks' total, and the total he sets over
// it, which stays until he changes it, whatever the club's results.

/** The total a club shows: his where set, else Sportmonks'. */
export const shownPoints = ({ sportmonks, setTo }: ClubPoints) => setTo ?? sportmonks;

/** Keyed on the club by its caller, so picking another starts from its total. */
export function LeaguePointsPanel({ points, seam }: { points: ClubPoints; seam: AdminSeam }) {
  const change = useChange();
  const [typed, setTyped] = useState(String(shownPoints(points)));
  const total = Number(typed);
  const savable = typed.trim() !== "" && Number.isInteger(total) && total !== shownPoints(points);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change.run(() => seam.setClubPoints(points.clubCode, total));
  }
  function goBack() {
    void change.run(() => seam.setClubPoints(points.clubCode, null)).then((made) => {
      if (made) setTyped(String(points.sportmonks));
    });
  }
  return (
    <Panel title={leaguePointsTitle}>
      <form onSubmit={save} className={PANEL_BODY}>
        <FieldRow label={sportmonksHasLabel}>
          <span className="text-figure">{points.sportmonks}</span>
        </FieldRow>
        <FieldRow label={setToLabel} htmlFor="league-points">
          <input
            id="league-points"
            type="number"
            step={1}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className={`number-box text-right ${points.setTo === null ? "" : "text-overridden"}`}
          />
        </FieldRow>
        {points.setTo !== null && <p>{staysWords(points.setTo)}</p>}
        <span className="flex items-center justify-end gap-2">
          {points.setTo !== null && (
            <button type="button" disabled={change.busy} onClick={goBack} className="secondary-action">
              {goBackWords(points.sportmonks)}
            </button>
          )}
          <button type="submit" disabled={change.busy || !savable} className={savable ? "action" : "action-idle"}>
            {saveWords}
          </button>
        </span>
        <Problem problem={change.problem} />
      </form>
    </Panel>
  );
}
