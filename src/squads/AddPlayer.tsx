import { Link } from "@tanstack/react-router";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { playerCardPath } from "../playerCard/paths";
import { useChange } from "../shared/useChange";
import { Loading, PANEL_BODY, Panel, PanelNote, Problem } from "../ui/Panel";
import type { FoundPlayer, SquadsSeam, SquadWithWarnings } from "./seam";
import { addPlayerWords, doneWords, foundListLabel, freeAgentWords, noneFoundWords, onTeamWords, playerCardWords, releasedWords, searchingWords } from "./words";

/** Finds a free agent, or one up for bids, by name and adds him to the picked team, `say`ing so. A
 *  player found on a team opens there instead, where he can be moved or released. */
export function AddPlayer({
  leagueId,
  seam,
  squad,
  squads,
  open,
  say,
}: {
  leagueId: Id<"leagues">;
  seam: SquadsSeam;
  squad: SquadWithWarnings;
  squads: readonly SquadWithWarnings[];
  open: (team: Id<"teams">, code: number) => void;
  /** What was just done, or null to clear it. */
  say: (words: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [picked, pick] = useState<number | null>(null);
  const { busy, problem, run } = useChange();
  const found = seam.useFoundPlayers(leagueId, text);
  const free = found?.find(({ playerId, teamName }) => playerId === picked && teamName === null);
  const boxId = useId();
  const box = useRef<HTMLInputElement>(null);

  function press(player: FoundPlayer) {
    const team = squads.find(({ teamName }) => teamName === player.teamName);
    say(null);
    if (team === undefined) pick(player.playerId);
    else open(team.teamId, player.playerId);
  }
  /** With nobody picked there is no one to add, so the press goes to the box to find him. */
  async function add(event: FormEvent) {
    event.preventDefault();
    if (free === undefined) return box.current?.focus();
    say(null);
    if (!(await run(() => seam.assign(leagueId, free.playerId, squad.teamId)))) return;
    say(doneWords.added(free.name, squad.teamName));
    setText("");
    pick(null);
  }

  return (
    <Panel title={addPlayerWords.title}>
      <Problem problem={problem} />
      <form onSubmit={(event) => void add(event)} className={PANEL_BODY}>
        <label htmlFor={boxId} className="text-soft">
          {freeAgentWords}
        </label>
        <span className="flex flex-wrap items-center gap-3">
          <input
            ref={box}
            id={boxId}
            type="search"
            value={text}
            placeholder={addPlayerWords.box}
            onChange={(event) => setText(event.target.value)}
            className="text-box w-75 max-w-full lg:min-h-8"
          />
          <button type="submit" disabled={busy} className="action lg:min-h-8">
            {addPlayerWords.add(squad.teamName)}
          </button>
        </span>
      </form>
      {text.trim() !== "" &&
        (found === undefined ? (
          <Loading className="px-3 pb-2">{searchingWords}</Loading>
        ) : found.length === 0 ? (
          <PanelNote edge="b">{noneFoundWords}</PanelNote>
        ) : (
          <ul aria-label={foundListLabel} className="border-t border-panel-rule">
            {found.map((player) => (
              <FoundRow key={player.playerId} leagueId={leagueId} player={player} picked={player.playerId === free?.playerId} onPress={() => press(player)} />
            ))}
          </ul>
        ))}
    </Panel>
  );
}

/** One player found: his team, or that he's up for bids or free, and his card. */
function FoundRow({ leagueId, player, picked, onPress }: { leagueId: Id<"leagues">; player: FoundPlayer; picked: boolean; onPress: () => void }) {
  const free = player.teamName === null;
  return (
    <li className={`relative flex min-h-row items-center gap-3 border-b border-panel-rule px-3${picked ? " bg-row-picked shadow-current-edge" : ""}`}>
      <button type="button" aria-pressed={free ? picked : undefined} onClick={onPress} className="min-h-tap text-left font-semibold after:absolute after:inset-0 lg:min-h-0">
        {player.name} <span className="ml-1 font-normal text-soft">{free ? (player.released ? releasedWords : freeAgentWords) : onTeamWords(player.teamName!)}</span>
      </button>
      <Link to={playerCardPath(leagueId, player.playerId)} aria-label={`${playerCardWords}, ${player.name}`} className="relative ml-auto flex min-h-tap items-center lg:min-h-0">
        {playerCardWords}
      </Link>
    </li>
  );
}
