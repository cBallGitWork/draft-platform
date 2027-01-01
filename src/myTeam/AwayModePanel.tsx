import { useId, useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { useChange } from "../shared/useChange";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { Panel, PANEL_BODY, Problem, Status } from "../ui/Panel";
import type { MyAutoTeam, MyTeamSeam } from "./seam";
import {
  autoTeamHead,
  autoTeamStateWords,
  autoTeamWhatWords,
  endGameweekLabel,
  gameweekShort,
  switchOffWords,
  switchOnWords,
  untilEndOfWords,
  untilSwitchedOffWords,
} from "./header/words";

/** My team's Away mode switch (spec/09, The auto team), on its Settings tab since 1 Jan 2027: Off, or
 *  On and until when, on its plate. Off, it offers until the end of a gameweek, from the next not
 *  begun, or until the manager switches it off ("like CM's holiday"); on, it switches it off. Its
 *  drop-down lists the gameweeks the league plays, from the next not begun to its last
 *  (`endGameweeks`), so a league that ends early offers none after it (spec/13, Gameweeks); with
 *  none left, no end can be named. */
export function AwayModePanel({ league, seam }: { league: LeagueSummary; seam: MyTeamSeam }) {
  const autoTeam = seam.useMyAutoTeam(league.leagueId);
  if (autoTeam === undefined) return null;
  return (
    <Panel title={autoTeamHead} aside={<Status words={autoTeamStateWords(autoTeam)} className={autoTeam.on ? "font-bold text-event" : "text-soft"} />}>
      <AwayModeForm league={league} seam={seam} autoTeam={autoTeam} />
    </Panel>
  );
}

/** Until when, as the panel's choice holds it: the end of a gameweek, or until switched off. */
type Until = "gameweek" | "off";

function AwayModeForm({ league, seam, autoTeam }: { league: LeagueSummary; seam: MyTeamSeam; autoTeam: MyAutoTeam }) {
  const changes = seam.useAutoTeamChanges();
  const { endGameweeks } = autoTeam;
  // A deadline passing with the page open takes its gameweek off the list, so what is sent is
  // always what the panel shows.
  const [endsAfter, setEndsAfter] = useChoiceAmong(endGameweeks);
  const [chosen, setUntil] = useState<Until>("gameweek");
  const until = endsAfter === undefined ? "off" : chosen;
  const change = useChange();
  const name = useId();

  const commit = () => change.run(() => changes.set(league.leagueId, autoTeam.teamId, !autoTeam.on, !autoTeam.on && until === "gameweek" ? endsAfter : undefined));

  return (
    <div className={PANEL_BODY}>
      <p>{autoTeamWhatWords}</p>
      {!autoTeam.on && (
        <div role="radiogroup" aria-label={autoTeamHead} className="flex flex-col gap-1">
          {endsAfter !== undefined && (
            <span className="flex min-h-tap items-center gap-3">
              <label className="flex min-h-tap cursor-pointer items-center gap-3">
                <input type="radio" name={name} className="radio-well" checked={until === "gameweek"} onChange={() => setUntil("gameweek")} />
                {untilEndOfWords}
              </label>
              <select
                aria-label={endGameweekLabel}
                value={endsAfter}
                onChange={(event) => {
                  setEndsAfter(Number(event.target.value));
                  setUntil("gameweek");
                }}
                className="text-box"
              >
                {endGameweeks.map((gameweek) => (
                  <option key={gameweek} value={gameweek}>
                    {gameweekShort(gameweek)}
                  </option>
                ))}
              </select>
            </span>
          )}
          <label className="flex min-h-tap cursor-pointer items-center gap-3">
            <input type="radio" name={name} className="radio-well" checked={until === "off"} onChange={() => setUntil("off")} />
            {untilSwitchedOffWords}
          </label>
        </div>
      )}
      <Problem problem={change.problem} />
      <div>
        <button type="button" disabled={change.busy} onClick={() => void commit()} className="action">
          {autoTeam.on ? switchOffWords : switchOnWords}
        </button>
      </div>
    </div>
  );
}
