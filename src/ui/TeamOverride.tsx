import { useState, type FormEvent, type ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { TEAM_OVERRIDE_POINTS_MOST } from "../../convex/table/overrideLimits";
import { OverrideFields } from "./OverrideFields";
import { PANEL_BODY, Problem, Status } from "./Panel";
import { useChange } from "../shared/useChange";
import type { Change } from "../shared/refusal";
import { cancelWords as cancelOverrideWords } from "../shared/controls/words";
import {
  OVERRIDE_TOTAL_TITLE,
  overriddenDoneWords,
  overrideHint,
  overrideTotalLabel,
  overrideTotalLabels,
  overrideWords,
  removeOverrideWords,
  removeTotalOverrideLabel,
  totalOverrideRemovedWords,
} from "../shared/match/words";

/** The form's boxes are `team-override-points` and `team-override-reason`. */
const ID_PREFIX = "team-override";
/** The hint, what an override does, describes the points box. */
const HINT_ID = `${ID_PREFIX}-hint`;

/** A team whose total in the gameweek may be overridden, and whether it is. */
export type OverridableTeam = { teamId: Id<"teams">; teamName: string; overridden: boolean };

/** A team's gameweek, whose total an override sets or removes (spec/14 S14.3; #903). */
type OverriddenTeam = { gameweek: number; teamId: Id<"teams"> };
/** A team's total in a gameweek, set by whoever runs the league, and why. */
type TeamOverride = OverriddenTeam & { points: number; reason: string };

/** What the override calls, which the matchup's seam and the Table's both hold (S14.6, S14.46). */
export type TeamOverrideSeam = {
  /** Setting a team's total for a gameweek (a hook; spec/14 S14.3). */
  useOverrideTeam(): (leagueId: Id<"leagues">, override: TeamOverride) => Change;
  /** Removing it, so the team scores its worked-out total again (a hook; S14.5). */
  useRemoveTeamOverride(): (leagueId: Id<"leagues">, overridden: OverriddenTeam) => Change;
};

/** Each side's control, under its name: slim on the desk (the approved 1440-states picture). */
const CONTROL = "secondary-action lg:mt-1 lg:min-h-filter lg:px-3 lg:text-data";

/** The team override (spec/14 S14.3 to S14.6, S14.46; #903), for whoever runs the league: for each team, "Override total" opens a form for its total in the gameweek and why; once its total is
 *  overridden, "Remove override" puts the scored total back. The league's average has none. Each
 *  change sends the league a letter (convex/table/teamOverrides.ts). `layout` places each team's
 *  control, under its name in the matchup's head or in its row on the Table; null is the league's
 *  average, which has none. The form opens under them. */
export function TeamOverrides({
  leagueId,
  gameweek,
  seam,
  layout,
}: {
  leagueId: Id<"leagues">;
  gameweek: number;
  seam: TeamOverrideSeam;
  layout: (controlOf: (team: OverridableTeam | null) => ReactNode) => ReactNode;
}) {
  const override = seam.useOverrideTeam();
  const removeOverride = seam.useRemoveTeamOverride();
  const change = useChange();
  const [open, setOpen] = useState<OverridableTeam | null>(null);
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const unfilled = points === "" || reason.trim() === "";

  /** Shuts the form, forgetting what was typed and said. */
  function shut() {
    setOpen(null);
    setPoints("");
    setReason("");
    change.clear();
  }

  function opening(side: OverridableTeam) {
    shut();
    setDone(null);
    setOpen(side);
  }

  async function save(event: FormEvent<HTMLFormElement>, side: OverridableTeam) {
    event.preventDefault();
    setDone(null);
    if (!(await change.run(() => override(leagueId, { gameweek, teamId: side.teamId, points: Number(points), reason })))) return;
    shut();
    setDone(overriddenDoneWords);
  }

  async function remove(side: OverridableTeam) {
    shut();
    setDone(null);
    if (await change.run(() => removeOverride(leagueId, { gameweek, teamId: side.teamId }))) setDone(totalOverrideRemovedWords);
  }

  const control = (side: OverridableTeam | null) => (
    <div>
      {side !== null &&
        (side.overridden ? (
          <button type="button" onClick={() => remove(side)} disabled={change.busy} aria-label={removeTotalOverrideLabel(side.teamName)} className={CONTROL}>
            {removeOverrideWords}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => opening(side)}
            aria-expanded={open?.teamId === side.teamId}
            aria-label={overrideTotalLabel(side.teamName)}
            className={CONTROL}
          >
            {OVERRIDE_TOTAL_TITLE}
          </button>
        ))}
    </div>
  );

  return (
    <div>
      {layout(control)}
      <Problem problem={change.problem} />
      <Status words={done} className="px-3 pt-2 text-center text-derived" />
      {open !== null && (
        <form onSubmit={(event) => save(event, open)} aria-label={overrideTotalLabel(open.teamName)} className={PANEL_BODY}>
          <p id={HINT_ID} className="text-muted">
            {overrideHint}
          </p>
          <OverrideFields
            idPrefix={ID_PREFIX}
            labels={overrideTotalLabels}
            most={TEAM_OVERRIDE_POINTS_MOST}
            points={points}
            onPoints={setPoints}
            reason={reason}
            onReason={setReason}
            describedBy={HINT_ID}
          />
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={unfilled || change.busy} className={unfilled ? "action-idle" : "action"}>
              {overrideWords}
            </button>
            <button type="button" onClick={shut} className="secondary-action">
              {cancelOverrideWords}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
