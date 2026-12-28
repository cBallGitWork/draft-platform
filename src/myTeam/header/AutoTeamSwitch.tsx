import { useId, useState } from "react";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import { useChange } from "../../shared/useChange";
import { useChoiceAmong } from "../../shared/useChoiceAmong";
import { menuGlyph } from "../../shared/controls/words";
import { Panel, PANEL_BODY, Problem } from "../../ui/Panel";
import type { MyAutoTeam, MyTeamSeam } from "../seam";
import {
  autoTeamHead,
  autoTeamStateWords,
  autoTeamWhatWords,
  awayModeHoverWords,
  cancelWords,
  endGameweekLabel,
  gameweekShort,
  switchOffWords,
  switchOnWords,
  untilEndOfWords,
  untilSwitchedOffWords,
} from "./words";

// The Auto team reading on My team's header band (spec/09, The auto team; the approved auto-team
// picture): Off, or On and until when, opening the Auto team panel under it. Off, the panel offers
// until the end of a gameweek, from the next not begun, or until the manager switches it off
// ("like CM's holiday"); on, it switches it off.

/** The reading's value: a button opening the panel, which hangs from the reading's own cell in the
 *  band (TeamHeader.tsx's Meter) to the page's edge, as the picture draws it; narrower than the desk,
 *  from the band's left edge and no wider than it, so none of it is off the screen. Its drop-down lists the gameweeks the league
 *  plays, from the next not begun to its last (`endGameweeks`), so a league that ends early offers
 *  none after it (spec/13, Gameweeks); with none left, no end can be named. */
export function AutoTeamSwitch({ league, seam }: { league: LeagueSummary; seam: MyTeamSeam }) {
  const autoTeam = seam.useMyAutoTeam(league.leagueId);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (autoTeam === undefined) return null;
  return (
    <>
      <button type="button" title={awayModeHoverWords} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className="inline-flex min-h-tap min-w-tap items-center gap-1 lg:min-h-0 lg:min-w-0">
        {autoTeamStateWords(autoTeam)} <span aria-hidden="true">{menuGlyph}</span>
      </button>
      {open && (
        <div id={panelId} data-ink="light" className="absolute top-full left-0 z-10 w-auto-team-panel max-w-full lg:right-0 lg:left-auto lg:max-w-screen bg-panel-solid font-normal text-fact shadow-bevel-panel">
          <AutoTeamPanel league={league} seam={seam} autoTeam={autoTeam} close={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}

/** Until when, as the panel's choice holds it: the end of a gameweek, or until switched off. */
type Until = "gameweek" | "off";

function AutoTeamPanel({ league, seam, autoTeam, close }: { league: LeagueSummary; seam: MyTeamSeam; autoTeam: MyAutoTeam; close: () => void }) {
  const changes = seam.useAutoTeamChanges();
  const { endGameweeks } = autoTeam;
  // A deadline passing with the panel open takes its gameweek off the list, so what is sent is
  // always what the panel shows.
  const [endsAfter, setEndsAfter] = useChoiceAmong(endGameweeks);
  const [chosen, setUntil] = useState<Until>("gameweek");
  const until = endsAfter === undefined ? "off" : chosen;
  const change = useChange();
  const name = useId();

  const commit = async () => {
    if (await change.run(() => changes.set(league.leagueId, autoTeam.teamId, !autoTeam.on, !autoTeam.on && until === "gameweek" ? endsAfter : undefined))) close();
  };

  return (
    <Panel title={autoTeamHead}>
      <div className={PANEL_BODY}>
        <p>{autoTeamWhatWords}</p>
        {!autoTeam.on && (
          <div role="radiogroup" aria-label={autoTeamHead} className="flex flex-col gap-1">
            {endsAfter !== undefined && (
              <span className="flex min-h-tap items-center gap-3">
                <label className="flex cursor-pointer items-center gap-3">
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
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="secondary-action">
            {cancelWords}
          </button>
          <button type="button" disabled={change.busy} onClick={() => void commit()} className="action">
            {autoTeam.on ? switchOffWords : switchOnWords}
          </button>
        </div>
      </div>
    </Panel>
  );
}
