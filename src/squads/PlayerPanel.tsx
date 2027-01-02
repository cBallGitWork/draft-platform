import { Link } from "@tanstack/react-router";
import { useId } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { playerCardPath } from "../playerCard/paths";
import { useChange } from "../shared/useChange";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { noPointsWords } from "../shared/words";
import { ClubShort } from "../ui/ClubName";
import { ConfirmButton } from "../ui/ConfirmButton";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import { PointsFigure } from "../ui/PointsFigure";
import { PositionCodes } from "../ui/PositionCodes";
import type { SquadsSeam, SquadWithWarnings, TeamPlayer } from "./seam";
import { doneWords, goneWords, moveToLabel, moveWords, noOtherTeamWords, playerFactLabels, releaseWords } from "./words";

/** The picked player: his facts, a team to move him to, and releasing him, after a confirm. His name
 *  opens his card. `onGone` with what was done, once he is off the team. */
export function PlayerPanel({
  leagueId,
  seam,
  player,
  squad,
  squads,
  onGone,
}: {
  leagueId: Id<"leagues">;
  seam: SquadsSeam;
  player: TeamPlayer;
  squad: SquadWithWarnings;
  squads: readonly SquadWithWarnings[];
  onGone: (done: string) => void;
}) {
  const { busy, problem, run } = useChange();
  const others = squads.filter(({ teamId }) => teamId !== squad.teamId);
  const [teamId, choose] = useChoiceAmong(others.map((other) => other.teamId));
  const selectId = useId();
  async function leave(change: () => ReturnType<SquadsSeam["release"]>, done: string) {
    if (await run(change)) onGone(done);
  }
  const moveTo = others.find((other) => other.teamId === teamId);
  return (
    <Panel
      title={
        <Link to={playerCardPath(leagueId, player.playerId)} className="inline-flex min-h-tap min-w-tap items-center lg:min-h-0">
          {player.name}
        </Link>
      }
      aside={player.gone && <span className="text-event">{goneWords}</span>}
    >
      <PanelFacts
        facts={[
          [playerFactLabels.club, <ClubShort club={player.club} />],
          [playerFactLabels.position, <PositionCodes positions={player.positions} />],
          [playerFactLabels.points, <PointsFigure points={player.seasonPoints} why={noPointsWords} />],
        ]}
      />
      <Problem problem={problem} />
      <div className={PANEL_BODY}>
        {moveTo === undefined ? (
          <p className="text-muted">{noOtherTeamWords}</p>
        ) : (
          <>
            <label htmlFor={selectId} className="text-soft">
              {moveToLabel}
            </label>
            <span className="flex flex-wrap items-center gap-2">
              <select id={selectId} value={moveTo.teamId} onChange={(event) => choose(event.target.value as Id<"teams">)} className="text-box w-55 lg:min-h-8">
                {others.map((other) => (
                  <option key={other.teamId} value={other.teamId}>
                    {other.teamName}
                  </option>
                ))}
              </select>
              <button type="button" disabled={busy} onClick={() => void leave(() => seam.move(leagueId, player.playerId, moveTo.teamId), doneWords.moved(player.name, squad.teamName, moveTo.teamName))} className="secondary-action lg:min-h-row lg:px-3">
                {moveWords}
              </button>
            </span>
          </>
        )}
        <ConfirmButton
          label={releaseWords.button}
          asked={{ question: releaseWords.confirm(player.name, squad.teamName), yes: releaseWords.yes, no: releaseWords.no }}
          disabled={busy}
          onYes={() => void leave(() => seam.release(leagueId, player.playerId), doneWords.released(player.name, squad.teamName))}
          className="danger-action lg:min-h-row lg:px-3"
          around={(button) => (
            <span className="mt-1 flex items-center gap-2">
              {button}
              {/* One who has left the league goes to nobody. */}
              {!player.gone && <span className="text-soft">{releaseWords.then}</span>}
            </span>
          )}
        />
      </div>
    </Panel>
  );
}
