import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { DESK_ACTION, DESK_ACTION_IDLE } from "./deskAction";
import { chooseTeamWords, putOnAutoPickWords } from "./words";

/** The commissioner panel's team box, opening on "Choose a team", and "Put on auto-pick" beside it,
 *  greyed until a team is chosen; the box goes back to "Choose a team" after a press (S04.45;
 *  docs/design/approved/draft-room/, #4786). */
export function AutoPickBox({
  teams,
  busy,
  putOnAutoPick,
}: {
  /** The teams it offers, in the draft's order. */
  teams: { teamId: Id<"teams">; name: string }[];
  busy: boolean;
  putOnAutoPick: (teamId: Id<"teams">) => void;
}) {
  const [chosen, setChosen] = useState("");
  // A team chosen that is no longer offered, put on auto-pick meanwhile, counts as none.
  const team = teams.find(({ teamId }) => teamId === chosen);
  const idle = busy || team === undefined;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={chooseTeamWords} value={team?.teamId ?? ""} onChange={(event) => setChosen(event.target.value)} className="text-box w-55 lg:min-h-8">
        <option value="">{chooseTeamWords}</option>
        {teams.map(({ teamId, name }) => (
          <option key={teamId} value={teamId}>
            {name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={idle}
        onClick={() => {
          if (team === undefined) return;
          setChosen("");
          putOnAutoPick(team.teamId);
        }}
        // Greyed until a team is chosen, as the panel's other actions are with nothing to do.
        className={idle ? DESK_ACTION_IDLE : DESK_ACTION}
      >
        {putOnAutoPickWords}
      </button>
    </div>
  );
}
